import uuid
from unittest.mock import patch

import pytest
from django.core import signing

from accounts.models import Organization, Profile, Team

from .tests import JWT_SECRET, SUPABASE_URL, make_token

Role = Profile.Role


@pytest.fixture(autouse=True)
def supabase_settings(settings):
    settings.SUPABASE_URL = SUPABASE_URL
    settings.SUPABASE_JWT_SECRET = JWT_SECRET


def person(name, role, team, **extra):
    return Profile.objects.create(
        supabase_user_id=uuid.uuid4(), full_name=name, email=f"{name.lower()}@x.test", role=role, team=team, **extra
    )


@pytest.fixture
def team(db):
    team = Team.objects.create(organization=Organization.objects.create(name="Acme"), name="Site A")
    team.manager = person("Mia", Role.MANAGER, team)
    team.save()
    person("Sam", Role.SUPERVISOR, team)
    return team


def auth(profile):
    return {"HTTP_AUTHORIZATION": f"Bearer {make_token(profile.supabase_user_id)}"}


def sign_up(client, body, sub=None, email="new@x.test"):
    """Register with a real token. make_token has no email, so add one the way Supabase does."""
    claims = {"sub": str(sub or uuid.uuid4()), "email": email}
    with patch("accounts.authentication.decode_supabase_token", return_value=claims):
        return client.post("/api/register/", body, "application/json", HTTP_AUTHORIZATION="Bearer x")


def invite(client, team, role="worker", by=None, **extra):
    supervisor = Profile.objects.get(full_name="Sam").pk if role == "worker" else None
    body = {"role": role, "team": team.pk, "supervisor": supervisor, **extra}
    return client.post("/api/invites/", body, "application/json", **auth(by or team.manager))


def test_new_workspace_makes_a_manager(client, db):
    response = sign_up(client, {"full_name": "Asha", "workspace": "Asha Homes"})
    assert response.status_code == 201
    assert response.json()["role"] == "manager"
    profile = Profile.objects.get(email="new@x.test")
    assert profile.team.name == "Asha Homes"
    assert profile.team.manager == profile


def test_role_and_team_cannot_be_chosen(client, team):
    response = sign_up(client, {"full_name": "Eve", "workspace": "Eve Co", "role": "admin", "team": team.pk})
    assert response.json()["role"] == "manager"
    assert response.json()["team"]["name"] == "Eve Co"


def test_needs_a_login(client, db):
    assert client.post("/api/register/", {"full_name": "A", "workspace": "B"}).status_code == 401


def test_cannot_register_twice_even_when_disabled(client, team):
    sam = Profile.objects.get(full_name="Sam")
    Profile.objects.filter(pk=sam.pk).update(is_active=False)
    response = sign_up(client, {"full_name": "Sam", "workspace": "Mine"}, sub=sam.supabase_user_id)
    assert response.status_code == 400
    assert not Team.objects.filter(name="Mine").exists()


def test_email_already_used(client, team):
    response = sign_up(client, {"full_name": "Sam", "workspace": "Mine"}, email="sam@x.test")
    assert response.status_code == 400
    assert not Team.objects.filter(name="Mine").exists()


def test_workspace_or_invite_is_needed(client, db):
    assert "workspace" in sign_up(client, {"full_name": "Asha"}).json()


def test_worker_joins_with_an_invite(client, team):
    code = invite(client, team).json()["code"]
    assert client.get(f"/api/invites/{code}/").json() == {"team": "Site A", "role": "worker", "supervisor": "Sam"}
    me = sign_up(client, {"full_name": "Wes", "invite": code}).json()
    assert (me["role"], me["team"]["name"], me["supervisor"]["full_name"]) == ("worker", "Site A", "Sam")


def test_supervisor_joins_with_an_invite(client, team):
    code = invite(client, team, "supervisor").json()["code"]
    assert sign_up(client, {"full_name": "Sue", "invite": code}).json()["role"] == "supervisor"


def test_changed_or_old_invite_is_refused(client, team):
    code = invite(client, team).json()["code"]
    assert client.get(f"/api/invites/x{code}/").status_code == 400
    with patch("accounts.registration._signer.unsign_object", side_effect=signing.SignatureExpired):
        response = sign_up(client, {"full_name": "Wes", "invite": code})
    assert "expired" in response.json()["detail"]


def test_invite_stops_working_when_the_supervisor_leaves(client, team):
    code = invite(client, team).json()["code"]
    Profile.objects.filter(full_name="Sam").update(is_active=False)
    assert client.get(f"/api/invites/{code}/").status_code == 400


def test_worker_invite_needs_a_supervisor(client, team):
    assert "supervisor" in invite(client, team, supervisor=None).json()


@pytest.mark.parametrize("role", ["admin", "manager"])
def test_cannot_invite_managers_or_admins(client, team, role):
    assert invite(client, team, role).status_code == 400


def test_cannot_invite_to_someone_elses_team(client, team):
    other = Team.objects.create(organization=team.organization, name="Site B")
    outsider = person("Olga", Role.MANAGER, other)
    assert invite(client, team, "supervisor", by=outsider).status_code == 400


def test_supervisors_cannot_invite(client, team):
    assert invite(client, team, by=Profile.objects.get(full_name="Sam")).status_code == 403
