import json
import uuid
from unittest.mock import patch

import pytest

from accounts.logins import LoginServiceError
from accounts.models import AuditEntry, Organization, Profile, Team
from tasks.models import Task

from .tests import JWT_SECRET, SUPABASE_URL, make_token

Role = Profile.Role


@pytest.fixture(autouse=True)
def supabase_settings(settings):
    settings.SUPABASE_URL = SUPABASE_URL
    settings.SUPABASE_JWT_SECRET = JWT_SECRET


@pytest.fixture(autouse=True)
def logins():
    with patch("accounts.people.delete_login") as delete, patch("accounts.views.set_password") as password:
        yield {"delete": delete, "password": password}


def person(name, role, team=None, **extra):
    return Profile.objects.create(
        supabase_user_id=uuid.uuid4(), full_name=name, email=f"{name.lower()}@x.test", role=role, team=team, **extra
    )


@pytest.fixture
def people(db):
    team = Team.objects.create(organization=Organization.objects.create(name="Acme"), name="Site A")
    p = {"admin": person("Ada", Role.ADMIN), "manager": person("Mia", Role.MANAGER, team)}
    team.manager = p["manager"]
    team.save()
    p["sam"] = person("Sam", Role.SUPERVISOR, team)
    p["sue"] = person("Sue", Role.SUPERVISOR, team)
    p["wes"] = person("Wes", Role.WORKER, team, supervisor=p["sam"])
    return p


@pytest.fixture
def call(client, people):
    def send(method, path, body=None, by="admin"):
        token = make_token(people[by].supabase_user_id)
        return client.generic(method, path, *_json(body), HTTP_AUTHORIZATION=f"Bearer {token}")

    return send


def _json(body):
    return json.dumps(body or {}), "application/json"


def user(p):
    return f"/api/users/{p.pk}/"


@pytest.mark.parametrize("by", ["manager", "sam", "wes"])
def test_only_admins_can_manage(call, people, by):
    team = f"/api/teams/{people['wes'].team_id}/"
    for method, path in [
        ("PATCH", user(people["wes"])),
        ("DELETE", user(people["wes"])),
        ("POST", user(people["wes"]) + "password/"),
        ("GET", "/api/teams/"),
        ("POST", "/api/teams/"),
        ("PATCH", team),
        ("DELETE", team),
        ("GET", "/api/activity/"),
    ]:
        assert call(method, path, by=by).status_code == 403, path


def test_moving_a_worker_to_another_supervisor_moves_their_reviews(call, people):
    wes = people["wes"]
    sent = Task.objects.create(team=wes.team, title="Sent", assigned_to=wes, status="submitted")
    done = Task.objects.create(team=wes.team, title="Done", assigned_to=wes, status="approved")
    assert sent.reviewer == people["sam"]
    assert call("PATCH", user(wes), {"supervisor": people["sue"].pk}).json()["supervisor"] == people["sue"].pk
    sent.refresh_from_db()
    done.refresh_from_db()
    assert (sent.reviewer, done.reviewer) == (people["sue"], people["sam"])
    assert AuditEntry.objects.get().text == "Put Wes under Sue"


def test_renaming_someone_leaves_reviewers_alone(call, people):
    wes = people["wes"]
    task = Task.objects.create(team=wes.team, title="T", assigned_to=wes, reviewer=people["sue"])
    call("PATCH", user(wes), {"full_name": "Wesley"})
    task.refresh_from_db()
    assert task.reviewer == people["sue"]


def test_turning_someone_off_and_on(call, client, people):
    wes = people["wes"]
    assert call("PATCH", user(wes), {"is_active": False}).status_code == 200
    me = call("GET", "/api/me/", by="wes")
    assert (me.status_code, me.json()["detail"]) == (401, "This account has been turned off.")
    call("PATCH", user(wes), {"is_active": True})
    assert call("GET", "/api/me/", by="wes").status_code == 200


def test_supervisor_with_workers_cannot_leave(call, people):
    for method, body in [("PATCH", {"is_active": False}), ("PATCH", {"role": "manager"}), ("DELETE", None)]:
        response = call(method, user(people["sam"]), body)
        assert response.status_code == 400
        assert "still supervises 1 worker" in response.json()["detail"]


def test_supervisor_with_proof_to_review_cannot_leave(call, people):
    Task.objects.create(team=people["wes"].team, title="T", reviewer=people["sue"], status="submitted")
    assert "1 proof to review" in call("DELETE", user(people["sue"])).json()["detail"]


def test_manager_cannot_leave_a_team_without_one(call, people):
    assert "manages Site A" in call("DELETE", user(people["manager"])).json()["detail"]
    new = person("Max", Role.MANAGER, people["wes"].team)
    assert call("PATCH", f"/api/teams/{new.team_id}/", {"manager": new.pk}).json()["manager"]["full_name"] == "Max"
    assert call("DELETE", user(people["manager"])).status_code == 204


def test_worker_with_open_tasks_cannot_change_team(call, people):
    wes = people["wes"]
    Task.objects.create(team=wes.team, title="T", assigned_to=wes)
    other = call("POST", "/api/teams/", {"name": "Site B"}).json()
    sid = person("Sid", Role.SUPERVISOR, Team.objects.get(pk=other["id"]))
    response = call("PATCH", user(wes), {"team": other["id"], "supervisor": sid.pk})
    assert "1 unfinished task" in response.json()["detail"]


def test_worker_needs_a_supervisor_from_their_team(call, people):
    other = Team.objects.create(organization=people["wes"].team.organization, name="Site B")
    sid = person("Sid", Role.SUPERVISOR, other)
    assert "supervisor" in call("PATCH", user(people["wes"]), {"supervisor": sid.pk}).json()
    assert "supervisor" in call("PATCH", user(people["sue"]), {"role": "worker"}).json()
    assert call("PATCH", user(people["sue"]), {"role": "worker", "supervisor": people["sam"].pk}).status_code == 200


def test_admin_cannot_lock_themselves_out(call, people):
    assert call("PATCH", user(people["admin"]), {"is_active": False}).status_code == 400
    assert call("PATCH", user(people["admin"]), {"role": "manager"}).status_code == 400
    assert call("DELETE", user(people["admin"])).status_code == 400
    assert call("PATCH", user(people["admin"]), {"full_name": "Ada L"}).status_code == 200


def test_removing_a_worker_keeps_their_finished_work(call, people, logins):
    wes = people["wes"]
    done = Task.objects.create(team=wes.team, title="Done", assigned_to=wes, status="approved")
    todo = Task.objects.create(team=wes.team, title="To do", assigned_to=wes)
    assert call("DELETE", user(wes)).status_code == 204
    done.refresh_from_db()
    todo.refresh_from_db()
    assert (done.assigned_to.full_name, todo.assigned_to) == ("Wes", None)
    logins["delete"].assert_called_once_with(wes.supabase_user_id)
    assert "Wes" not in [p["full_name"] for p in call("GET", "/api/users/").json()]
    assert not Profile.objects.filter(email="wes@x.test").exists()  # free to register again


def test_nothing_changes_when_supabase_fails(call, people, logins):
    logins["delete"].side_effect = LoginServiceError("Their login couldn't be deleted. Try again.")
    response = call("DELETE", user(people["wes"]))
    assert (response.status_code, response.json()["detail"]) == (503, "Their login couldn't be deleted. Try again.")
    people["wes"].refresh_from_db()
    assert people["wes"].is_active
    assert not AuditEntry.objects.exists()


def test_setting_a_password(call, people, logins):
    path = user(people["wes"]) + "password/"
    assert call("POST", path, {"password": "short"}).status_code == 400
    assert call("POST", path, {"password": "long enough"}).status_code == 204
    logins["password"].assert_called_once_with(people["wes"].supabase_user_id, "long enough")
    assert "long enough" not in AuditEntry.objects.get().text
    assert call("POST", user(people["admin"]) + "password/", {"password": "long enough"}).status_code == 400


def test_teams(call, people):
    site = people["wes"].team_id
    assert call("PATCH", f"/api/teams/{site}/", {"name": "Site One"}).json() == {
        "id": site, "name": "Site One", "manager": {"id": people["manager"].pk, "full_name": "Mia"}, "people": 4, "tasks": 0,
    }  # fmt: skip
    assert call("DELETE", f"/api/teams/{site}/").status_code == 400
    empty = call("POST", "/api/teams/", {"name": "Empty"}).json()["id"]
    assert call("DELETE", f"/api/teams/{empty}/").status_code == 204
    assert not Organization.objects.filter(name="Empty").exists()
    log = [row["text"] for row in call("GET", "/api/activity/").json()["results"]]
    assert log == ["Deleted team Empty", "Created team Empty", "Renamed team Site A to Site One"]


def test_admin_can_invite_the_first_manager_of_a_team(call, people, client):
    team = call("POST", "/api/teams/", {"name": "Site B"}).json()["id"]
    body = {"team": team, "role": "manager"}
    assert call("POST", "/api/invites/", body, by="manager").status_code == 400
    code = call("POST", "/api/invites/", body).json()["code"]
    claims = {"sub": str(uuid.uuid4()), "email": "max@x.test"}
    with patch("accounts.authentication.decode_supabase_token", return_value=claims):
        made = client.post("/api/register/", {"full_name": "Max", "invite": code}, HTTP_AUTHORIZATION="Bearer x")
    assert made.json()["role"] == "manager"
    assert Team.objects.get(pk=team).manager.full_name == "Max"


def test_giving_a_task_to_someone_else(call, people):
    wes = people["wes"]
    wendy = person("Wendy", Role.WORKER, wes.team, supervisor=people["sue"])
    task = Task.objects.create(team=wes.team, title="Fix tap", assigned_to=wes)
    path = f"/api/tasks/{task.pk}/"
    assert call("PATCH", path, {"assigned_to": wendy.pk}, by="manager").json()["reviewer"]["full_name"] == "Sue"
    assert AuditEntry.objects.get().text == "Gave “Fix tap” to Wendy, was Wes"
    Task.objects.filter(pk=task.pk).update(status="submitted")
    assert "assigned_to" in call("PATCH", path, {"assigned_to": wes.pk}).json()
