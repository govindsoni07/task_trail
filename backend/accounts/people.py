"""What an admin may change about people and teams. Every change keeps tasks reviewable and is logged."""

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from tasks.models import Task

from .audit import record
from .logins import delete_login
from .models import Organization, Profile, Team

Role = Profile.Role
Status = Task.Status

# Tasks that a worker still has to do something about.
WITH_WORKER = (Status.LOCKED, Status.OPEN, Status.IN_PROGRESS, Status.REJECTED, Status.ESCALATED)


def _count(number, word):
    return f"{number} {word}" if number == 1 else f"{number} {word}s"


def _ensure_not_needed(person):
    """Stop changes that would leave other people's work with nobody to review it."""
    workers = person.workers.filter(is_active=True).count()
    if workers:
        raise ValidationError(
            f"{person.full_name} still supervises {_count(workers, 'worker')}. Give them another supervisor first."
        )
    waiting = person.reviewing_tasks.filter(status=Status.SUBMITTED).count()
    if waiting:
        raise ValidationError(f"{person.full_name} still has {_count(waiting, 'proof')} to review.")
    for team in person.managed_teams.all():
        if team.members.filter(is_active=True).exclude(pk=person.pk).exists():
            raise ValidationError(f"{person.full_name} manages {team.name}. Choose another manager for it first.")


def _fix_reviewers(person):
    """Unfinished tasks are reviewed by the worker's supervisor as it is now."""
    unfinished = Task.objects.exclude(status=Status.APPROVED)
    for task in (unfinished.filter(assigned_to=person) | unfinished.filter(reviewer=person)).select_related("assigned_to"):
        reviewer_id = task.assigned_to.supervisor_id if task.assigned_to else None
        if task.reviewer_id != reviewer_id:
            Task.objects.filter(pk=task.pk).update(reviewer=reviewer_id)


@transaction.atomic
def update_person(admin, person, changes):
    """`changes` may hold full_name, role, team, supervisor and is_active."""
    person = Profile.objects.select_for_update().get(pk=person.pk)
    old = {field: getattr(person, field) for field in ("full_name", "role", "team", "supervisor", "is_active")}
    new = {**old, **changes}
    if person.pk == admin.pk and any(new[field] != old[field] for field in ("role", "is_active")):
        raise ValidationError("You can't change your own role or turn yourself off. Ask another admin.")

    if new["role"] == Role.ADMIN:
        new["team"] = None
    elif new["team"] is None:
        raise ValidationError({"team": "Choose a team."})
    if new["role"] != Role.WORKER:
        new["supervisor"] = None
    elif new["is_active"] or new["supervisor"]:
        supervisor = new["supervisor"]
        usable = supervisor and supervisor.role == Role.SUPERVISOR and supervisor.is_active
        if not usable or supervisor.team_id != new["team"].pk:
            raise ValidationError({"supervisor": f"Choose an active supervisor from {new['team'].name}."})

    moved = new["role"] != old["role"] or new["team"] != old["team"]
    if moved or (old["is_active"] and not new["is_active"]):
        _ensure_not_needed(person)
    if moved and old["role"] == Role.WORKER:
        unfinished = person.assigned_tasks.exclude(status=Status.APPROVED).count()
        if unfinished:
            raise ValidationError(
                f"{person.full_name} still has {_count(unfinished, 'unfinished task')}. Give them to someone else first."
            )

    for field, value in new.items():
        setattr(person, field, value)
    person.save()
    if moved:
        person.managed_teams.update(manager=None)
    if person.role == Role.MANAGER:
        Team.objects.filter(pk=person.team_id, manager=None).update(manager=person)
    if moved or new["supervisor"] != old["supervisor"]:
        _fix_reviewers(person)
    for line in _describe(old, new):
        record(admin, line)
    return person


def _describe(old, new):
    name = old["full_name"]
    if new["full_name"] != name:
        yield f"Renamed {name} to {new['full_name']}"
    if new["role"] != old["role"]:
        yield f"Changed {name} from {old['role']} to {new['role']}"
    if new["team"] != old["team"]:
        yield f"Moved {name} from {old['team'] or 'no team'} to {new['team'] or 'no team'}"
    if new["supervisor"] != old["supervisor"] and new["supervisor"]:
        yield f"Put {name} under {new['supervisor'].full_name}"
    if new["is_active"] != old["is_active"]:
        yield f"Turned {'on' if new['is_active'] else 'off'} {name}"


@transaction.atomic
def remove_person(admin, person):
    """Deletes the login for good. Work they already sent in keeps their name."""
    person = Profile.objects.select_for_update().get(pk=person.pk)
    if person.pk == admin.pk:
        raise ValidationError("You can't remove yourself. Ask another admin.")
    _ensure_not_needed(person)
    person.assigned_tasks.filter(status__in=WITH_WORKER).update(assigned_to=None, reviewer=None)
    person.managed_teams.update(manager=None)
    email = person.email
    person.is_active = False
    person.removed_at = timezone.now()
    person.email = f"removed-{person.pk}@removed.invalid"  # so the real address can register again
    person.save()
    _fix_reviewers(person)
    record(admin, f"Removed {person.full_name} ({email})")
    delete_login(person.supabase_user_id)  # last: if this fails, everything above is undone


@transaction.atomic
def create_team(admin, name):
    organization = Organization.objects.create(name=name)
    team = Team.objects.create(organization=organization, name=name)
    record(admin, f"Created team {name}")
    return team


@transaction.atomic
def update_team(admin, team, changes):
    name, manager = changes.get("name", team.name), changes.get("manager", team.manager)
    if Team.objects.filter(organization=team.organization, name=name).exclude(pk=team.pk).exists():
        raise ValidationError({"name": "Another team already has this name."})
    if name != team.name:
        record(admin, f"Renamed team {team.name} to {name}")
    if manager != team.manager:
        if not manager or manager.team_id != team.pk or manager.role != Role.MANAGER or not manager.is_active:
            raise ValidationError({"manager": "Choose an active manager from this team."})
        record(admin, f"Made {manager.full_name} the manager of {name}")
    team.name, team.manager = name, manager
    team.save()
    return team


@transaction.atomic
def delete_team(admin, team):
    if team.members.filter(removed_at=None).exists() or team.tasks.exists():
        raise ValidationError("Only an empty team can be deleted. Move its people and delete its tasks first.")
    organization = team.organization
    record(admin, f"Deleted team {team.name}")
    team.delete()
    if not organization.teams.exists():
        organization.delete()
