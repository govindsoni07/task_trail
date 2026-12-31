def test_health(client):
    assert client.get("/api/health/").json() == {"status": "ok"}

import time
import uuid

import jwt
import pytest

from accounts.models import Organization, Profile, Team

SUPABASE_URL = "https://test-project.supabase.co"
JWT_SECRET = "test-secret-that-is-long-enough-for-hs256"


def make_token(sub, secret=JWT_SECRET, expires_in=3600, issued_in=0):
    now = int(time.time())
    payload = {
        "sub": str(sub),
        "aud": "authenticated",
        "iss": f"{SUPABASE_URL}/auth/v1",
        "iat": now + issued_in,
        "exp": now + expires_in,
        "role": "authenticated",
    }
    return jwt.encode(payload, secret, algorithm="HS256")


@pytest.fixture(autouse=True)
def supabase_settings(settings):
    settings.SUPABASE_URL = SUPABASE_URL
    settings.SUPABASE_JWT_SECRET = JWT_SECRET


@pytest.fixture
def manager(db):
    org = Organization.objects.create(name="Acme")
    team = Team.objects.create(organization=org, name="Field Team A")
    return Profile.objects.create(
        supabase_user_id=uuid.uuid4(),
        full_name="Rohan Mehta",
        email="manager@tasktrail.test",
        role=Profile.Role.MANAGER,
        team=team,
    )


def test_me_returns_profile(client, manager):
    token = make_token(manager.supabase_user_id)
    response = client.get("/api/me/", HTTP_AUTHORIZATION=f"Bearer {token}")
    assert response.status_code == 200
    assert response.json() == {
        "id": manager.id,
        "full_name": "Rohan Mehta",
        "email": "manager@tasktrail.test",
        "role": "manager",
        "team": {"id": manager.team.id, "name": "Field Team A"},
        "supervisor": None,
    }


def test_me_shows_a_worker_their_supervisor(client, db):
    supervisor = Profile.objects.create(
        supabase_user_id=uuid.uuid4(), full_name="Priya Sharma", email="sup@tasktrail.test", role="supervisor"
    )
    worker = Profile.objects.create(
        supabase_user_id=uuid.uuid4(), full_name="Amit Kumar", email="w@tasktrail.test", supervisor=supervisor
    )
    response = client.get("/api/me/", HTTP_AUTHORIZATION=f"Bearer {make_token(worker.supabase_user_id)}")
    assert response.json()["supervisor"] == {"id": supervisor.id, "full_name": "Priya Sharma"}


def test_me_without_token_is_401(client, db):
    assert client.get("/api/me/").status_code == 401


def test_me_with_wrong_secret_is_401(client, manager):
    token = make_token(manager.supabase_user_id, secret="wrong-secret-that-is-also-long-enough")
    assert client.get("/api/me/", HTTP_AUTHORIZATION=f"Bearer {token}").status_code == 401


def test_me_with_expired_token_is_401(client, manager):
    token = make_token(manager.supabase_user_id, expires_in=-60)
    assert client.get("/api/me/", HTTP_AUTHORIZATION=f"Bearer {token}").status_code == 401


def test_me_right_after_login_when_our_clock_is_behind(client, manager):
    token = make_token(manager.supabase_user_id, issued_in=5)
    assert client.get("/api/me/", HTTP_AUTHORIZATION=f"Bearer {token}").status_code == 200


def test_me_for_unknown_user_is_401(client, db):
    token = make_token(uuid.uuid4())
    assert client.get("/api/me/", HTTP_AUTHORIZATION=f"Bearer {token}").status_code == 401


def test_me_for_inactive_user_is_401(client, manager):
    manager.is_active = False
    manager.save()
    token = make_token(manager.supabase_user_id)
    assert client.get("/api/me/", HTTP_AUTHORIZATION=f"Bearer {token}").status_code == 401
