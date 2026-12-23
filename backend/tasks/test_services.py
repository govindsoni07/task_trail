import pytest

from accounts.models import Organization, Team
from tasks.models import Task
from tasks.services import (
    DependencyError,
    TaskLockedError,
    add_dependency,
    approve_task,
    remove_dependency,
    start_task,
    submit_task,
)

Status = Task.Status


@pytest.fixture
def team(db):
    org = Organization.objects.create(name="Acme")
    return Team.objects.create(organization=org, name="Team A")


def make(team, title):
    return Task.objects.create(team=team, title=title)


def reload(*tasks):
    for t in tasks:
        t.refresh_from_db()


def test_chain_of_three_unlocks_in_order(team):
    a, b, c = make(team, "Inspect"), make(team, "Repair"), make(team, "Test")
    add_dependency(b, a)
    add_dependency(c, b)
    reload(a, b, c)
    assert (a.status, b.status, c.status) == (Status.OPEN, Status.LOCKED, Status.LOCKED)

    assert approve_task(a) == [b]
    reload(b, c)
    assert (b.status, c.status) == (Status.OPEN, Status.LOCKED)

    approve_task(b)
    c.refresh_from_db()
    assert c.status == Status.OPEN


def test_task_with_two_prerequisites_waits_for_both(team):
    a, b, c = make(team, "A"), make(team, "B"), make(team, "C")
    add_dependency(c, a)
    add_dependency(c, b)
    approve_task(a)
    c.refresh_from_db()
    assert c.status == Status.LOCKED
    approve_task(b)
    c.refresh_from_db()
    assert c.status == Status.OPEN


def test_approve_sets_approved_at(team):
    a = make(team, "A")
    approve_task(a)
    a.refresh_from_db()
    assert a.status == Status.APPROVED and a.approved_at is not None


def test_direct_loop_is_refused(team):
    a, b = make(team, "A"), make(team, "B")
    add_dependency(b, a)
    with pytest.raises(DependencyError, match="loop"):
        add_dependency(a, b)


def test_longer_loop_is_refused(team):
    a, b, c = make(team, "A"), make(team, "B"), make(team, "C")
    add_dependency(b, a)
    add_dependency(c, b)
    with pytest.raises(DependencyError, match="loop"):
        add_dependency(a, c)


def test_self_dependency_is_refused(team):
    a = make(team, "A")
    with pytest.raises(DependencyError, match="itself"):
        add_dependency(a, a)


def test_other_team_is_refused(team):
    other = Team.objects.create(organization=team.organization, name="Team B")
    a, b = make(team, "A"), make(other, "B")
    with pytest.raises(DependencyError, match="same team"):
        add_dependency(a, b)


def test_dependency_on_approved_task_keeps_it_open(team):
    a, b = make(team, "A"), make(team, "B")
    approve_task(a)
    add_dependency(b, a)
    b.refresh_from_db()
    assert b.status == Status.OPEN


def test_removing_last_prerequisite_unlocks(team):
    a, b = make(team, "A"), make(team, "B")
    add_dependency(b, a)
    remove_dependency(b, a)
    b.refresh_from_db()
    assert b.status == Status.OPEN


def test_worker_cannot_start_or_submit_locked_task(team):
    a, b = make(team, "A"), make(team, "B")
    add_dependency(b, a)
    b.refresh_from_db()
    with pytest.raises(TaskLockedError):
        start_task(b)
    with pytest.raises(TaskLockedError):
        submit_task(b)


def test_start_then_submit_open_task(team):
    a = make(team, "A")
    start_task(a)
    assert a.status == Status.IN_PROGRESS
    submit_task(a)
    a.refresh_from_db()
    assert a.status == Status.SUBMITTED
