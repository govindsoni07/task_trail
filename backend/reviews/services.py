"""Records a review and moves the task on. The API calls this instead of changing status directly."""

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction

from proofs.models import Submission
from tasks.models import Task

from .models import Review

Status = Task.Status
Decision = Review.Decision
Stage = Review.Stage


@transaction.atomic
def review_submission(submission, user, decision, reason=""):
    """The supervisor approves (the manager is next) or rejects (back to the worker)."""
    # The lock makes two reviews of the same task take turns.
    task = Task.objects.select_for_update().get(pk=submission.task_id)
    if _supervisor_id(task) != user.pk:
        raise PermissionDenied("Only the supervisor of this task can review it.")
    if submission.pk != _latest_id(task):
        raise ValidationError("The worker has sent new proof. Review the latest attempt.")
    if task.status != Status.SUBMITTED:
        raise ValidationError("This proof is not waiting for your review.")

    review = Review.objects.create(
        submission=submission, reviewer=user, stage=Stage.SUPERVISOR, decision=decision, reason=reason
    )
    if decision == Decision.APPROVED:
        _set_status(task, Status.SUPERVISOR_APPROVED)
    else:
        _set_status(submission, Submission.Status.REJECTED)
        out_of_attempts = submission.attempt_no >= task.max_attempts
        _set_status(task, Status.ESCALATED if out_of_attempts else Status.REJECTED)
    return review


def _supervisor_id(task):
    """The task's reviewer, or the worker's supervisor if the task never got one."""
    return task.reviewer_id or (task.assigned_to and task.assigned_to.supervisor_id)


def _latest_id(task):
    return task.submissions.order_by("attempt_no").values_list("pk", flat=True).last()


def _set_status(row, status):
    row.status = status
    row.save(update_fields=["status", "updated_at"] if isinstance(row, Task) else ["status"])
