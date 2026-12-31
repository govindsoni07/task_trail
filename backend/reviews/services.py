"""Records a review and moves the task on. The API calls this instead of changing status directly."""

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction

from accounts.models import Profile
from proofs.models import Submission
from tasks.models import Task
from tasks.services import approve_task

from .models import Review

Status = Task.Status
Decision = Review.Decision
Stage = Review.Stage

# The task's status while it waits for each stage.
WAITING_FOR = {Stage.SUPERVISOR: Status.SUBMITTED, Stage.MANAGER: Status.SUPERVISOR_APPROVED}


@transaction.atomic
def review_submission(submission, user, decision, reason=""):
    """The supervisor decides first, then the manager. A rejection at either stage goes back to the worker."""
    # The lock makes two reviews of the same task take turns.
    task = Task.objects.select_for_update().get(pk=submission.task_id)
    stage = _stage_of(user, task)
    if submission.pk != _latest_id(task):
        raise ValidationError("The worker has sent new proof. Review the latest attempt.")
    if task.status != WAITING_FOR[stage]:
        raise ValidationError("This proof is not waiting for your review.")

    review = Review.objects.create(
        submission=submission, reviewer=user, stage=stage, decision=decision, reason=reason
    )
    if decision == Decision.REJECTED:
        _set_status(submission, Submission.Status.REJECTED)
        out_of_attempts = submission.attempt_no >= task.max_attempts
        _set_status(task, Status.ESCALATED if out_of_attempts else Status.REJECTED)
    elif stage == Stage.SUPERVISOR:
        _set_status(task, Status.SUPERVISOR_APPROVED)
    else:
        _set_status(submission, Submission.Status.APPROVED)
        approve_task(task)  # also opens the tasks that were waiting for this one
    return review


def _stage_of(user, task):
    # A task that never got a reviewer goes to the worker's supervisor.
    supervisor_id = task.reviewer_id or (task.assigned_to and task.assigned_to.supervisor_id)
    if user.pk == supervisor_id:
        return Stage.SUPERVISOR
    if user.role == Profile.Role.MANAGER:  # the API only finds tasks of the manager's own teams
        return Stage.MANAGER
    raise PermissionDenied("Only this task's supervisor and manager can review it.")


def _latest_id(task):
    return task.submissions.order_by("attempt_no").values_list("pk", flat=True).last()


def _set_status(row, status):
    row.status = status
    row.save(update_fields=["status", "updated_at"] if isinstance(row, Task) else ["status"])
