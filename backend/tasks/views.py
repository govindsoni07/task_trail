from django.db import transaction
from django.db.models import OuterRef, Subquery
from django.shortcuts import get_object_or_404
from django.utils import timezone
from drf_spectacular.utils import extend_schema, extend_schema_view
from rest_framework import mixins, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from accounts.permissions import IsAdmin, IsManager, IsStaff
from proofs.models import Submission

from .filters import TaskFilter
from .models import Task
from .scoping import visible_tasks
from .serializers import (
    ChecklistItemSerializer,
    ChecklistTickSerializer,
    TaskDetailSerializer,
    TaskListSerializer,
    TaskSummarySerializer,
    TaskWriteSerializer,
)
from .services import refresh_lock, start_task
from .summary import task_summary

Status = Task.Status


class TaskPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


@extend_schema_view(
    list=extend_schema(summary="Tasks the logged-in user may see"),
    create=extend_schema(
        summary="Create a task (manager, admin)", request=TaskWriteSerializer, responses={201: TaskDetailSerializer}
    ),
    partial_update=extend_schema(
        summary="Edit a task (manager, admin)", request=TaskWriteSerializer, responses=TaskDetailSerializer
    ),
    destroy=extend_schema(summary="Delete a task (manager, admin)"),
)
class TaskViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Task.objects.none()  # real one is in get_queryset; this tells Swagger the id type
    filterset_class = TaskFilter
    pagination_class = TaskPagination

    def get_permissions(self):
        if self.action in ("create", "partial_update", "destroy"):
            return [IsAuthenticated(), (IsManager | IsAdmin)()]
        if self.action == "summary":
            return [IsAuthenticated(), IsStaff()]
        return [IsAuthenticated()]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):  # Swagger docs generation, no real user
            return Task.objects.none()
        latest = Submission.objects.filter(task=OuterRef("pk")).order_by("-attempt_no")
        return (
            visible_tasks(self.request.user)
            .annotate(
                attempt_no=Subquery(latest.values("attempt_no")[:1]),
                submitted_at=Subquery(latest.values("submitted_at")[:1]),
            )
            .select_related("team", "assigned_to", "reviewer", "created_by")
            .prefetch_related("prerequisites", "checklist__done_by")
        )

    def get_serializer_class(self):
        if self.action == "list":
            return TaskListSerializer
        if self.action in ("create", "partial_update"):
            return TaskWriteSerializer
        return TaskDetailSerializer

    def _detail(self, task, status=200):
        fresh = self.get_queryset().get(pk=task.pk)
        return Response(TaskDetailSerializer(fresh, context=self.get_serializer_context()).data, status=status)

    def create(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return self._detail(serializer.save(), status=201)

    def partial_update(self, request, pk=None):
        serializer = self.get_serializer(self.get_object(), data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        return self._detail(serializer.save())

    @transaction.atomic
    def perform_destroy(self, task):
        waiting = list(task.unlocks.all())
        task.delete()
        for other in waiting:  # they no longer have to wait for the deleted task
            refresh_lock(other)

    @extend_schema(
        summary="Counts per supervisor and worker (admin, manager, supervisor)",
        responses=TaskSummarySerializer,
        filters=False,
    )
    @action(detail=False, pagination_class=None, filterset_class=None)
    def summary(self, request):
        return Response(TaskSummarySerializer(task_summary(request.user)).data)

    @extend_schema(
        summary="Tick or untick a checklist item (the assigned worker)",
        request=ChecklistTickSerializer,
        responses=ChecklistItemSerializer,
    )
    @action(detail=True, methods=["patch"], url_path=r"checklist/(?P<item_id>\d+)")
    def checklist(self, request, pk=None, item_id=None):
        task = self.get_object()
        if task.assigned_to_id != request.user.pk:
            raise PermissionDenied("Only the assigned worker can tick the checklist.")
        if task.status == Status.LOCKED:
            raise ValidationError("This task is locked until its prerequisite tasks are approved.")
        if task.status not in (Status.OPEN, Status.IN_PROGRESS, Status.REJECTED):
            raise ValidationError("This task has been handed in, so its checklist can't change.")

        item = get_object_or_404(task.checklist, pk=item_id)
        data = ChecklistTickSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        with transaction.atomic():
            item.is_done = data.validated_data["is_done"]
            item.done_at = timezone.now() if item.is_done else None
            item.done_by = request.user if item.is_done else None
            item.save()
            if item.is_done and task.status == Status.OPEN:
                start_task(task)  # the first tick moves the task to "In progress"
        return Response(ChecklistItemSerializer(item).data)
