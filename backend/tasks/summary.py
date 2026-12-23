"""Task counts per supervisor and per worker, for the manager's "By supervisor" view."""

from django.db.models import Count, Q

from accounts.models import Profile
from accounts.scoping import visible_profiles

from .filters import overdue_q
from .models import Task
from .scoping import visible_tasks

Status = Task.Status
WITH_WORKER = [Status.LOCKED, Status.OPEN, Status.IN_PROGRESS, Status.REJECTED]


def _count(condition):
    return Count("pk", filter=condition, distinct=True)


def _counts():
    """total = open + in_review + awaiting_final + escalated + done."""
    return {
        "total": Count("pk", distinct=True),
        "open": _count(Q(status__in=WITH_WORKER)),
        "in_review": _count(Q(status=Status.SUBMITTED)),
        "awaiting_final": _count(Q(status=Status.SUPERVISOR_APPROVED)),
        "escalated": _count(Q(status=Status.ESCALATED)),
        "done": _count(Q(status=Status.APPROVED)),
        "rejected": _count(Q(status=Status.REJECTED)),
        "overdue": _count(overdue_q()),
    }


def _add(rows):
    return {key: sum(row[key] for row in rows) for key in _counts()}


def task_summary(user):
    tasks = visible_tasks(user).order_by()
    zero = _add([])
    per_worker = {
        row.pop("assigned_to"): row for row in tasks.values("assigned_to").annotate(**_counts())
    }

    # Everyone's row shows up, even with no tasks yet.
    people = visible_profiles(user)
    workers = Profile.objects.filter(
        Q(pk__in=people.filter(role=Profile.Role.WORKER)) | Q(pk__in=[pk for pk in per_worker if pk])
    ).select_related("supervisor")

    groups = {
        supervisor.pk: {"supervisor": supervisor, "workers": []}
        for supervisor in people.filter(role=Profile.Role.SUPERVISOR)
    }
    for worker in workers.order_by("full_name"):
        group = groups.setdefault(worker.supervisor_id, {"supervisor": worker.supervisor, "workers": []})
        group["workers"].append(
            {"id": worker.pk, "full_name": worker.full_name, "counts": per_worker.get(worker.pk, zero)}
        )
    for group in groups.values():
        group["counts"] = _add([worker["counts"] for worker in group["workers"]])

    def needs_attention_first(group):
        counts = group["counts"]
        name = group["supervisor"].full_name if group["supervisor"] else ""
        return (-(counts["overdue"] + counts["rejected"] + counts["escalated"]), name)

    return {
        "totals": _add(per_worker.values()),  # includes tasks that lost their worker
        "supervisors": sorted(groups.values(), key=needs_attention_first),
    }
