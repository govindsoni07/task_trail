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
