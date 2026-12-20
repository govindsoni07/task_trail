import uuid

import pytest
from django.db import IntegrityError, transaction

from accounts.models import Organization, Profile, Team
from tasks.models import ChecklistItem, Task, TaskDependency


@pytest.fixture
def team(db):
    org = Organization.objects.create(name="Acme")
    return Team.objects.create(organization=org, name="Team A")


@pytest.fixture
def worker(team):
    return Profile.objects.create(
        supabase_user_id=uuid.uuid4(),
        full_name="Amit Kumar",
        email="amit@tasktrail.test",
        role=Profile.Role.WORKER,
        team=team,
    )


def make_task(team, title="Clean lobby", **extra):
    return Task.objects.create(team=team, title=title, **extra)


def test_task_defaults(team, worker):
    task = make_task(team, assigned_to=worker)
    assert task.status == Task.Status.OPEN
    assert task.priority == Task.Priority.MEDIUM
    assert str(task) == "Clean lobby"
    assert list(worker.assigned_tasks.all()) == [task]


def test_checklist_is_ordered(team):
    task = make_task(team)
    ChecklistItem.objects.create(task=task, text="Mop floor", order=2)
    ChecklistItem.objects.create(task=task, text="Sweep floor", order=1)
    assert [item.text for item in task.checklist.all()] == ["Sweep floor", "Mop floor"]


def test_prerequisites(team):
    inspect = make_task(team, "Inspect pipes")
    repair = make_task(team, "Repair pipes")
    TaskDependency.objects.create(task=repair, depends_on=inspect)
    assert list(repair.prerequisites.all()) == [inspect]
    assert list(inspect.unlocks.all()) == [repair]


def test_dependency_pair_is_unique(team):
    a, b = make_task(team, "A"), make_task(team, "B")
    TaskDependency.objects.create(task=b, depends_on=a)
    with pytest.raises(IntegrityError), transaction.atomic():
        TaskDependency.objects.create(task=b, depends_on=a)


def test_task_cannot_depend_on_itself(team):
    a = make_task(team, "A")
    with pytest.raises(IntegrityError), transaction.atomic():
        TaskDependency.objects.create(task=a, depends_on=a)


def test_deleting_worker_keeps_task(team, worker):
    task = make_task(team, assigned_to=worker)
    worker.delete()
    task.refresh_from_db()
    assert task.assigned_to is None


def test_max_attempts_defaults_to_3_and_must_be_positive(team):
    assert make_task(team).max_attempts == 3
    with pytest.raises(IntegrityError), transaction.atomic():
        make_task(team, "Bad", max_attempts=0)


def test_long_status_fits(team):
    task = make_task(team, status=Task.Status.SUPERVISOR_APPROVED)
    task.refresh_from_db()
    assert task.status == "supervisor_approved"
    assert task.get_status_display() == "Awaiting final"


def test_reviewer_defaults_to_workers_supervisor(team):
    supervisor = Profile.objects.create(
        supabase_user_id=uuid.uuid4(), full_name="Priya Sharma", email="priya@tasktrail.test",
        role=Profile.Role.SUPERVISOR, team=team,
    )
    worker = Profile.objects.create(
        supabase_user_id=uuid.uuid4(), full_name="Neha Singh", email="neha@tasktrail.test",
        role=Profile.Role.WORKER, team=team, supervisor=supervisor,
    )
    assert make_task(team, assigned_to=worker).reviewer == supervisor
    other = Profile.objects.create(
        supabase_user_id=uuid.uuid4(), full_name="Ravi Kumar", email="ravi@tasktrail.test",
        role=Profile.Role.SUPERVISOR, team=team,
    )
    assert make_task(team, "Kept", assigned_to=worker, reviewer=other).reviewer == other
