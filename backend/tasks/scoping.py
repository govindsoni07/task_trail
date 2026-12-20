from django.db.models import Q

from accounts.models import Profile
from accounts.scoping import visible_teams

from .models import Task

Role = Profile.Role


def visible_tasks(user):
    """Tasks this user may see."""
    if user.role == Role.ADMIN:
        return Task.objects.all()
    if user.role == Role.MANAGER:
        return Task.objects.filter(team__in=visible_teams(user))
    if user.role == Role.SUPERVISOR:
        return Task.objects.filter(Q(assigned_to__supervisor=user) | Q(reviewer=user)).distinct()
    return Task.objects.filter(assigned_to=user)
