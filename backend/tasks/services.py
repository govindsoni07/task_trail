"""Dependency rules for tasks. The APIs call these instead of changing status directly."""

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from .models import Task, TaskDependency

Status = Task.Status


class DependencyError(ValidationError):
    """A dependency that isn't allowed (loop, other team, itself)."""


class TaskLockedError(ValidationError):
    """Someone tried to work on a task whose prerequisites aren't approved yet."""


def has_unfinished_prerequisites(task):
    return task.prerequisites.exclude(status=Status.APPROVED).exists()


def would_create_cycle(task, depends_on):
    """True if making `task` depend on `depends_on` would form a loop.

    A loop exists when `task` is already (directly or indirectly) a prerequisite
    of `depends_on`. Walks prerequisites from `depends_on` upwards.
    """
    if task.pk == depends_on.pk:
        return True
    seen = set()
    frontier = {depends_on.pk}
    while frontier:
        if task.pk in frontier:
            return True
        seen |= frontier
        frontier = set(
            TaskDependency.objects.filter(task_id__in=frontier).values_list("depends_on_id", flat=True)
        ) - seen
    return False


def refresh_lock(task):
    """Lock an open task with unfinished prerequisites, or open a locked one whose prerequisites are done.

    Tasks already being worked on or reviewed are left alone.
    """
    if task.status not in (Status.OPEN, Status.LOCKED):
        return task
    new_status = Status.LOCKED if has_unfinished_prerequisites(task) else Status.OPEN
    if new_status != task.status:
        task.status = new_status
        task.save(update_fields=["status", "updated_at"])
    return task


@transaction.atomic
def add_dependency(task, depends_on):
    """Make `task` wait for `depends_on`. Raises DependencyError if it isn't allowed."""
    if task.pk == depends_on.pk:
        raise DependencyError("A task can't depend on itself.")
    if task.team_id != depends_on.team_id:
        raise DependencyError("A task can only depend on tasks in the same team.")
    if would_create_cycle(task, depends_on):
        raise DependencyError(
            f'"{depends_on}" already depends on "{task}", so this would create a loop.'
        )
    link, _ = TaskDependency.objects.get_or_create(task=task, depends_on=depends_on)
    refresh_lock(task)
    return link


@transaction.atomic
def remove_dependency(task, depends_on):
    TaskDependency.objects.filter(task=task, depends_on=depends_on).delete()
    return refresh_lock(task)


@transaction.atomic
def approve_task(task):
    """Mark a task approved and open every task that was only waiting for it.

    Returns the list of tasks that were unlocked.
    """
    task.status = Status.APPROVED
    task.approved_at = timezone.now()
    task.save(update_fields=["status", "approved_at", "updated_at"])
    unlocked = []
    for dependent in task.unlocks.filter(status=Status.LOCKED):
        if not has_unfinished_prerequisites(dependent):
            dependent.status = Status.OPEN
            dependent.save(update_fields=["status", "updated_at"])
            unlocked.append(dependent)
    return unlocked


def ensure_unlocked(task):
    """Raise TaskLockedError if the task can't be worked on yet."""
    if task.status == Status.LOCKED or has_unfinished_prerequisites(task):
        raise TaskLockedError("This task is locked until its prerequisite tasks are approved.")


def start_task(task):
    """Worker starts a task: open (or rejected, for a retake) becomes in progress."""
    ensure_unlocked(task)
    if task.status in (Status.OPEN, Status.REJECTED):
        task.status = Status.IN_PROGRESS
        task.save(update_fields=["status", "updated_at"])
    return task


def ensure_can_submit(task):
    """Raise ValidationError unless the worker can hand the task in now."""
    ensure_unlocked(task)
    if task.status not in (Status.OPEN, Status.IN_PROGRESS, Status.REJECTED):
        raise ValidationError(f"A task that is {task.get_status_display().lower()} can't be submitted.")
    if task.checklist.filter(is_done=False).exists():
        raise ValidationError("Finish the checklist before you submit.")


def submit_task(task):
    """Worker submits proof: the task goes to the supervisor for review."""
    ensure_can_submit(task)
    task.status = Status.SUBMITTED
    task.save(update_fields=["status", "updated_at"])
    return task
