import uuid

import pytest
from rest_framework.test import APIClient

from accounts.models import Organization, Profile, Team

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
def people(db):
    """Two teams. Team A: manager, supervisor, 2 workers. Team B: 1 worker."""
    org = Organization.objects.create(name="Acme")
    team_a = Team.objects.create(organization=org, name="Team A")
    team_b = Team.objects.create(organization=org, name="Team B")

    admin = make_profile("Asha Admin", Role.ADMIN)
    manager = make_profile("Rohan Mehta", Role.MANAGER, team_a)
    team_a.manager = manager
    team_a.save()
    supervisor = make_profile("Priya Sharma", Role.SUPERVISOR, team_a)
    worker1 = make_profile("Amit Kumar", Role.WORKER, team_a, supervisor)
    worker2 = make_profile("Neha Singh", Role.WORKER, team_a, supervisor)
    outsider = make_profile("Vikram Rao", Role.WORKER, team_b)

    return {
        "admin": admin,
        "manager": manager,
        "supervisor": supervisor,
        "worker1": worker1,
        "worker2": worker2,
        "outsider": outsider,
    }


def get_users(user, query=""):
    client = APIClient()
    client.force_authenticate(user=user)
    return client.get(f"/api/users/{query}")


def names(response):
    return {row["full_name"] for row in response.json()}


def test_requires_login(db):
    assert APIClient().get("/api/users/").status_code == 401


def test_worker_is_forbidden(people):
    assert get_users(people["worker1"]).status_code == 403


def test_admin_sees_everyone(people):
    response = get_users(people["admin"])
    assert response.status_code == 200
    assert len(response.json()) == 6


def test_manager_sees_only_own_team(people):
    response = get_users(people["manager"])
    assert response.status_code == 200
    assert names(response) == {"Rohan Mehta", "Priya Sharma", "Amit Kumar", "Neha Singh"}


def test_supervisor_sees_self_and_own_workers(people):
    response = get_users(people["supervisor"])
    assert response.status_code == 200
    assert names(response) == {"Priya Sharma", "Amit Kumar", "Neha Singh"}


def test_filter_by_role(people):
    response = get_users(people["manager"], "?role=worker")
    assert names(response) == {"Amit Kumar", "Neha Singh"}
