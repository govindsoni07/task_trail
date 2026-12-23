import django_filters
from django.db.models import Q
from django.utils import timezone

from accounts.models import Profile

from .models import Task

Status = Task.Status

# The worker still has to hand these in, so they are late once the deadline has passed.
NOT_HANDED_IN = [
    Status.LOCKED,
    Status.OPEN,
    Status.IN_PROGRESS,
    Status.REJECTED,
    Status.ESCALATED,
]


def overdue_q():
    return Q(deadline__lt=timezone.now(), status__in=NOT_HANDED_IN)


class TaskFilter(django_filters.FilterSet):
    # Repeat the parameter for several values: ?status=open&status=in_progress
    status = django_filters.MultipleChoiceFilter(choices=Status.choices)
    priority = django_filters.MultipleChoiceFilter(choices=Task.Priority.choices)
    assigned_to = django_filters.ModelChoiceFilter(queryset=Profile.objects.all())
    supervisor = django_filters.ModelChoiceFilter(
        field_name="assigned_to__supervisor",
        queryset=Profile.objects.filter(role=Profile.Role.SUPERVISOR),
        label="The assigned worker's supervisor",
    )
    deadline_after = django_filters.IsoDateTimeFilter(field_name="deadline", lookup_expr="gte")
    deadline_before = django_filters.IsoDateTimeFilter(field_name="deadline", lookup_expr="lte")
    overdue = django_filters.BooleanFilter(method="filter_overdue", label="Late and not handed in yet")
    search = django_filters.CharFilter(field_name="title", lookup_expr="icontains", label="Search by title")

    class Meta:
        model = Task
        fields = []

    def filter_overdue(self, queryset, name, value):
        return queryset.filter(overdue_q()) if value else queryset.exclude(overdue_q())
