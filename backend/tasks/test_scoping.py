import uuid

import pytest

from accounts.models import Organization, Profile, Team
from tasks.models import Task
from tasks.scoping import visible_tasks

Role = Profile.Role


def make_profile(name, role, team=None, supervisor=None):
    return Profile.objects.create(
        supabase_user_id=uuid.uuid4(),
        full_name=name,
        email=f"{name.lower().replace(' ', '.')}@tasktrail.test",
        role=role,
        team=team,
        supervisor=supervisor,
    )


@pytest.fixture
def world(db):
    """Team A: manager, 2 supervisors, a worker under each. Team B: 1 worker."""
    org = Organization.objects.create(name="Acme")
    team_a = Team.objects.create(organization=org, name="Team A")
    team_b = Team.objects.create(organization=org, name="Team B")
    p = {
        "admin": make_profile("Asha Admin", Role.ADMIN),
        "manager": make_profile("Rohan Mehta", Role.MANAGER, team_a),
        "sup1": make_profile("Priya Sharma", Role.SUPERVISOR, team_a),
        "sup2": make_profile("Anil Deshmukh", Role.SUPERVISOR, team_a),
    }
    team_a.manager = p["manager"]
    team_a.save()
    p["w1"] = make_profile("Amit Kumar", Role.WORKER, team_a, p["sup1"])
    p["w2"] = make_profile("Neha Singh", Role.WORKER, team_a, p["sup2"])
    p["outsider"] = make_profile("Vikram Rao", Role.WORKER, team_b)
    t = {
        "t1": Task.objects.create(team=team_a, title="T1", assigned_to=p["w1"]),
        "t2": Task.objects.create(team=team_a, title="T2", assigned_to=p["w2"]),
        # w2's task, but sup1 is asked to review it
        "t3": Task.objects.create(team=team_a, title="T3", assigned_to=p["w2"], reviewer=p["sup1"]),
        "unassigned": Task.objects.create(team=team_a, title="Unassigned"),
        "tb": Task.objects.create(team=team_b, title="TB", assigned_to=p["outsider"]),
    }
    return p, t


def titles(user):
    return set(visible_tasks(user).values_list("title", flat=True))


def test_admin_sees_all(world):
    p, _ = world
    assert titles(p["admin"]) == {"T1", "T2", "T3", "Unassigned", "TB"}


def test_manager_sees_own_team(world):
    p, _ = world
    assert titles(p["manager"]) == {"T1", "T2", "T3", "Unassigned"}


def test_supervisor_sees_their_workers_and_reviews(world):
    p, _ = world
    assert titles(p["sup1"]) == {"T1", "T3"}
    assert titles(p["sup2"]) == {"T2", "T3"}


def test_worker_sees_only_assigned(world):
    p, _ = world
    assert titles(p["w1"]) == {"T1"}
    assert titles(p["w2"]) == {"T2", "T3"}
    assert titles(p["outsider"]) == {"TB"}
