from django.db import models

from accounts.models import Profile
from tasks.models import Task


class Submission(models.Model):
    """One attempt by a worker to prove a task is done: photos plus remarks."""

    class Status(models.TextChoices):
        IN_REVIEW = "in_review", "In review"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="submissions")
    submitted_by = models.ForeignKey(
        Profile, null=True, blank=True, on_delete=models.SET_NULL, related_name="submissions"
    )
    attempt_no = models.PositiveSmallIntegerField()
    status = models.CharField(max_length=10, choices=Status.choices, default=Status.IN_REVIEW)
    remarks = models.TextField(blank=True)
    submitted_at = models.DateTimeField(auto_now_add=True)
    client_uuid = models.UUIDField(
        unique=True, help_text="Made on the phone. Sending the same one again never creates a second attempt."
    )

    class Meta:
        ordering = ["task", "attempt_no"]
        constraints = [
            models.UniqueConstraint(fields=["task", "attempt_no"], name="unique_attempt_per_task"),
        ]

    def __str__(self):
        return f"{self.task}, attempt {self.attempt_no}"


class Photo(models.Model):
    """A photo taken in the app, with where, when and on which phone it was taken."""

    submission = models.ForeignKey(Submission, on_delete=models.CASCADE, related_name="photos")
    storage_path = models.CharField(max_length=300, help_text="Path inside the private Supabase bucket.")
    captured_at = models.DateTimeField()
    gps_lat = models.FloatField()
    gps_lng = models.FloatField()
    gps_accuracy_m = models.FloatField()
    device_info = models.CharField(max_length=200)

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return self.storage_path
