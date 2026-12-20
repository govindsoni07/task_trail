from django.db import models
from django.db.models import F, Q

from accounts.models import Profile, Team


class Task(models.Model):
    class Priority(models.TextChoices):
        LOW = "low", "Low"
        MEDIUM = "medium", "Medium"
        HIGH = "high", "High"
        URGENT = "urgent", "Urgent"

    class Status(models.TextChoices):
        LOCKED = "locked", "Locked"  # waiting for prerequisite tasks to be approved
        OPEN = "open", "Open"
        IN_PROGRESS = "in_progress", "In progress"
        SUBMITTED = "submitted", "In review"  # waiting for the supervisor
        SUPERVISOR_APPROVED = "supervisor_approved", "Awaiting final"  # waiting for the manager
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"  # worker can resubmit while attempts are left
        ESCALATED = "escalated", "Escalated"  # last attempt rejected; the manager decides

    team = models.ForeignKey(Team, on_delete=models.CASCADE, related_name="tasks")
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    priority = models.CharField(max_length=10, choices=Priority.choices, default=Priority.MEDIUM)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN)
    assigned_to = models.ForeignKey(
        Profile, null=True, blank=True, on_delete=models.SET_NULL, related_name="assigned_tasks"
    )
    reviewer = models.ForeignKey(
        Profile,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="reviewing_tasks",
        help_text="Supervisor who reviews submissions. Defaults to the worker's supervisor.",
    )
    created_by = models.ForeignKey(
        Profile, null=True, blank=True, on_delete=models.SET_NULL, related_name="created_tasks"
    )
    deadline = models.DateTimeField(null=True, blank=True)
    max_attempts = models.PositiveSmallIntegerField(
        default=3, help_text="Rejections allowed before the task is escalated to the manager."
    )
    prerequisites = models.ManyToManyField(
        "self",
        through="TaskDependency",
        through_fields=("task", "depends_on"),
        symmetrical=False,
        related_name="unlocks",
        blank=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    approved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["team", "status"]),
            models.Index(fields=["assigned_to", "status"]),
        ]
        constraints = [
            models.CheckConstraint(condition=Q(max_attempts__gte=1), name="task_max_attempts_at_least_1"),
        ]

    def __str__(self):
        return self.title

    def save(self, *args, **kwargs):
        if self.reviewer_id is None and self.assigned_to_id is not None:
            self.reviewer_id = self.assigned_to.supervisor_id
        super().save(*args, **kwargs)


class ChecklistItem(models.Model):
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="checklist")
    text = models.CharField(max_length=300)
    order = models.PositiveIntegerField(default=0)
    is_done = models.BooleanField(default=False)
    done_at = models.DateTimeField(null=True, blank=True)
    done_by = models.ForeignKey(
        Profile, null=True, blank=True, on_delete=models.SET_NULL, related_name="checked_items"
    )

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return self.text


class TaskDependency(models.Model):
    """`task` can't start until `depends_on` is approved."""

    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="dependency_links")
    depends_on = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="dependent_links")

    class Meta:
        verbose_name_plural = "task dependencies"
        constraints = [
            models.UniqueConstraint(fields=["task", "depends_on"], name="unique_task_dependency"),
            models.CheckConstraint(condition=~Q(task=F("depends_on")), name="task_cannot_depend_on_itself"),
        ]

    def __str__(self):
        return f"{self.task} needs {self.depends_on}"
