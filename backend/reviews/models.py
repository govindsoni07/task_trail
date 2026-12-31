from django.db import models
from django.db.models import Q

from accounts.models import Profile
from proofs.models import Submission


class Review(models.Model):
    """One decision on a submission. The supervisor decides first, then the manager."""

    class Stage(models.TextChoices):
        SUPERVISOR = "supervisor", "Supervisor"
        MANAGER = "manager", "Manager"

    class Decision(models.TextChoices):
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    submission = models.ForeignKey(Submission, on_delete=models.CASCADE, related_name="reviews")
    reviewer = models.ForeignKey(Profile, null=True, blank=True, on_delete=models.SET_NULL, related_name="reviews")
    stage = models.CharField(max_length=10, choices=Stage.choices)
    decision = models.CharField(max_length=10, choices=Decision.choices)
    reason = models.CharField(max_length=280, blank=True, help_text="Shown to the worker. Needed when rejecting.")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["submission", "id"]
        constraints = [
            models.UniqueConstraint(fields=["submission", "stage"], name="one_review_per_stage"),
            models.CheckConstraint(
                condition=~Q(decision="rejected", reason=""), name="review_rejection_needs_a_reason"
            ),
        ]

    def __str__(self):
        return f"{self.submission}: {self.decision} by {self.stage}"
