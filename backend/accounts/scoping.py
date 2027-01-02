from django.db.models import Q

from .models import Profile, Team

Role = Profile.Role


def visible_teams(user):
    """Teams whose data this user may see."""
    if user.role == Role.ADMIN:
        return Team.objects.all()
    if user.role == Role.MANAGER:
        return Team.objects.filter(Q(manager=user) | Q(members=user)).distinct()
    return Team.objects.filter(members=user)


def visible_profiles(user):
    """People this user may see."""
    if user.role == Role.ADMIN:
        return Profile.objects.filter(removed_at=None)
    if user.role == Role.MANAGER:
        return Profile.objects.filter(team__in=visible_teams(user), removed_at=None)
    if user.role == Role.SUPERVISOR:
        return Profile.objects.filter(Q(pk=user.pk) | Q(supervisor=user, removed_at=None))
    return Profile.objects.filter(pk=user.pk)
