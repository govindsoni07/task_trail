from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.utils import timezone
from rest_framework import serializers

from accounts.audit import record
from accounts.models import Profile
from accounts.scoping import visible_profiles
from accounts.serializers import TeamSummarySerializer

from .filters import NOT_HANDED_IN
from .models import ChecklistItem, Task
from .scoping import visible_tasks
from .services import add_dependency, remove_dependency

Status = Task.Status


class PersonSerializer(serializers.ModelSerializer):
    class Meta:
        model = Profile
        fields = ["id", "full_name"]


class TaskLinkSerializer(serializers.ModelSerializer):
    """A related task, just enough to show and link to it."""

    class Meta:
        model = Task
        fields = ["id", "title", "status"]


class ChecklistItemSerializer(serializers.ModelSerializer):
    done_by = PersonSerializer(read_only=True)

    class Meta:
        model = ChecklistItem
        fields = ["id", "text", "order", "is_done", "done_at", "done_by"]
        read_only_fields = ["id", "text", "order", "done_at"]


class ChecklistTickSerializer(serializers.Serializer):
    is_done = serializers.BooleanField()


class TaskListSerializer(serializers.ModelSerializer):
    team = TeamSummarySerializer(read_only=True)
    assigned_to = PersonSerializer(read_only=True)
    prerequisites = TaskLinkSerializer(many=True, read_only=True)
    is_overdue = serializers.SerializerMethodField()
    checklist_total = serializers.SerializerMethodField()
    checklist_done = serializers.SerializerMethodField()
    # The view adds these two. They are null until the worker sends proof.
    attempt_no = serializers.IntegerField(read_only=True, allow_null=True)
    submitted_at = serializers.DateTimeField(read_only=True, allow_null=True)

    class Meta:
        model = Task
        fields = [
            "id",
            "title",
            "status",
            "priority",
            "deadline",
            "is_overdue",
            "team",
            "assigned_to",
            "prerequisites",
            "checklist_total",
            "checklist_done",
            "attempt_no",
            "submitted_at",
        ]

    def get_is_overdue(self, task) -> bool:
        return bool(task.deadline and task.deadline < timezone.now() and task.status in NOT_HANDED_IN)

    # len() and sum() use the prefetched checklist, so a page of tasks doesn't run a query per task.
    def get_checklist_total(self, task) -> int:
        return len(task.checklist.all())

    def get_checklist_done(self, task) -> int:
        return sum(item.is_done for item in task.checklist.all())


class TaskDetailSerializer(TaskListSerializer):
    reviewer = PersonSerializer(read_only=True)
    created_by = PersonSerializer(read_only=True)
    checklist = ChecklistItemSerializer(many=True, read_only=True)

    class Meta(TaskListSerializer.Meta):
        fields = TaskListSerializer.Meta.fields + [
            "description",
            "reviewer",
            "created_by",
            "checklist",
            "max_attempts",
            "created_at",
            "updated_at",
            "approved_at",
        ]


class ChecklistWriteSerializer(serializers.Serializer):
    id = serializers.IntegerField(required=False, help_text="Send it to keep an existing item and its tick.")
    text = serializers.CharField(max_length=300)


class TaskWriteSerializer(serializers.ModelSerializer):
    """Create and edit. The status is never set here: services.py works it out."""

    assigned_to = serializers.PrimaryKeyRelatedField(queryset=Profile.objects.none())
    depends_on = serializers.PrimaryKeyRelatedField(
        queryset=Task.objects.none(),
        many=True,
        required=False,
        write_only=True,
        help_text="Ids of tasks that must be approved first.",
    )
    checklist = ChecklistWriteSerializer(many=True, required=False, write_only=True)

    class Meta:
        model = Task
        fields = [
            "title",
            "description",
            "priority",
            "deadline",
            "assigned_to",
            "max_attempts",
            "checklist",
            "depends_on",
        ]
        extra_kwargs = {"max_attempts": {"min_value": 1}}

    def get_fields(self):
        """Only offer workers and tasks the logged-in user may see."""
        fields = super().get_fields()
        request = self.context.get("request")
        user = getattr(request, "user", None)
        if getattr(user, "role", None):
            fields["assigned_to"].queryset = visible_profiles(user).filter(
                role=Profile.Role.WORKER, is_active=True
            )
            fields["depends_on"].child_relation.queryset = visible_tasks(user)
        return fields

    def validate_assigned_to(self, worker):
        if worker.team_id is None:
            raise serializers.ValidationError("This worker isn't in a team yet.")
        if self.instance and worker.team_id != self.instance.team_id:
            raise serializers.ValidationError("Pick a worker from the task's own team.")
        handed_in = (Status.SUBMITTED, Status.SUPERVISOR_APPROVED, Status.APPROVED)
        if self.instance and self.instance.status in handed_in and worker.pk != self.instance.assigned_to_id:
            raise serializers.ValidationError("This work has been handed in, so its worker can't change.")
        return worker

    def validate_checklist(self, items):
        known = set(self.instance.checklist.values_list("id", flat=True)) if self.instance else set()
        sent = [item["id"] for item in items if "id" in item]
        if len(sent) != len(set(sent)) or not set(sent) <= known:
            raise serializers.ValidationError("A checklist item id doesn't belong to this task.")
        return items

    def validate_depends_on(self, tasks):
        if self.instance and self.instance.status not in (Status.LOCKED, Status.OPEN):
            if {t.pk for t in tasks} != set(self.instance.prerequisites.values_list("pk", flat=True)):
                raise serializers.ValidationError("Work has started, so prerequisites can't change.")
        return tasks

    @transaction.atomic
    def create(self, validated_data):
        checklist = validated_data.pop("checklist", [])
        depends_on = validated_data.pop("depends_on", [])
        task = Task.objects.create(
            team=validated_data["assigned_to"].team,
            created_by=self.context["request"].user,
            **validated_data,
        )
        self._save_checklist(task, checklist)
        self._save_dependencies(task, depends_on)
        return task

    @transaction.atomic
    def update(self, task, validated_data):
        checklist = validated_data.pop("checklist", None)
        depends_on = validated_data.pop("depends_on", None)
        worker = validated_data.get("assigned_to")
        if worker and worker.pk != task.assigned_to_id:
            task.reviewer = worker.supervisor  # the new worker's supervisor reviews it
            before = task.assigned_to.full_name if task.assigned_to else "nobody"
            record(self.context["request"].user, f"Gave “{task.title}” to {worker.full_name}, was {before}")
        task = super().update(task, validated_data)
        if checklist is not None:
            self._save_checklist(task, checklist)
        if depends_on is not None:
            self._save_dependencies(task, depends_on)
        return task

    def _save_checklist(self, task, items):
        """Make the checklist match `items`, in that order. Items left out are deleted."""
        task.checklist.exclude(id__in=[item["id"] for item in items if "id" in item]).delete()
        for order, item in enumerate(items):
            if "id" in item:
                task.checklist.filter(id=item["id"]).update(text=item["text"], order=order)
            else:
                ChecklistItem.objects.create(task=task, text=item["text"], order=order)

    def _save_dependencies(self, task, wanted):
        current = set(task.prerequisites.all())
        for old in current - set(wanted):
            remove_dependency(task, old)
        for new in wanted:
            if new not in current:
                try:
                    add_dependency(task, new)
                except DjangoValidationError as error:  # a loop, or a task from another team
                    raise serializers.ValidationError({"depends_on": error.messages}) from error


class CountsSerializer(serializers.Serializer):
    total = serializers.IntegerField()
    open = serializers.IntegerField(help_text="Still with the worker: locked, open, in progress or rejected.")
    in_review = serializers.IntegerField()
    awaiting_final = serializers.IntegerField()
    escalated = serializers.IntegerField()
    done = serializers.IntegerField()
    rejected = serializers.IntegerField(help_text="Also counted in open.")
    overdue = serializers.IntegerField(help_text="Late and not handed in yet.")


class WorkerCountsSerializer(PersonSerializer):
    counts = CountsSerializer()

    class Meta(PersonSerializer.Meta):
        fields = ["id", "full_name", "counts"]


class SupervisorCountsSerializer(serializers.Serializer):
    supervisor = PersonSerializer(allow_null=True, help_text="null for workers with no supervisor.")
    counts = CountsSerializer()
    workers = WorkerCountsSerializer(many=True)


class TaskSummarySerializer(serializers.Serializer):
    totals = CountsSerializer()
    supervisors = SupervisorCountsSerializer(many=True)
