"""Turns a worker's photos into a submission and hands the task in for review."""

from django.core.exceptions import ValidationError
from django.db import transaction

from tasks.models import Task
from tasks.services import ensure_can_submit, submit_task

from .models import Photo, Submission
from .storage import upload_photo


def submit_proof(task, worker, client_uuid, remarks, photos):
    """Save one attempt. Returns (submission, created).

    A phone that lost its connection sends the same `client_uuid` again, and gets
    the attempt that was already saved instead of making a second one.
    """
    if existing := _already_sent(task, worker, client_uuid):
        return existing, False
    ensure_can_submit(task)

    # Upload before opening the transaction, so a slow upload doesn't hold a database lock.
    # The path depends only on client_uuid, so a retry replaces files instead of adding more.
    rows = []
    for number, photo in enumerate(photos, start=1):
        image = photo.pop("image")
        path = f"tasks/{task.pk}/{client_uuid}/{number}.jpg"
        upload_photo(path, image.read())
        rows.append(Photo(storage_path=path, **photo))

    with transaction.atomic():
        # The lock makes two requests for the same task take turns.
        task = Task.objects.select_for_update().get(pk=task.pk)
        if existing := _already_sent(task, worker, client_uuid):
            return existing, False
        submission = Submission.objects.create(
            task=task,
            submitted_by=worker,
            attempt_no=task.submissions.count() + 1,
            remarks=remarks,
            client_uuid=client_uuid,
        )
        for row in rows:
            row.submission = submission
        Photo.objects.bulk_create(rows)
        submit_task(task)
    return submission, True


def _already_sent(task, worker, client_uuid):
    submission = Submission.objects.filter(client_uuid=client_uuid).first()
    if submission and (submission.task_id, submission.submitted_by_id) != (task.pk, worker.pk):
        raise ValidationError("This client_uuid was already used for another submission.")
    return submission
