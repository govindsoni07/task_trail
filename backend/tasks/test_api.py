import uuid
from datetime import timedelta

import pytest
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import Organization, Profile, Team
from proofs.models import Submission
from tasks.models import ChecklistItem, Task
from tasks.services import add_dependency, approve_task

Role = Profile.Role
Status = Task.Status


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
    """Team A: manager, 2 supervisors with 1 worker each. Team B: 1 worker."""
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
    return p


@pytest.fixture
def tasks(people):
    def make(title, worker, **extra):
        return Task.objects.create(title=title, assigned_to=worker, team=worker.team, **extra)

    return {
        "t1": make("Inspect pump", people["w1"]),
        "t2": make("Clean filter", people["w2"], priority="high"),
        "tb": make("Team B task", people["outsider"]),
    }


def client(user):
    api = APIClient()
    api.force_authenticate(user=user)
    return api


def titles(response):
    assert response.status_code == 200, response.content
    return {row["title"] for row in response.json()["results"]}


# Who sees what


def test_requires_login(db):
    assert APIClient().get("/api/tasks/").status_code == 401


@pytest.mark.parametrize(
    ("who", "expected"),
    [
        ("admin", {"Inspect pump", "Clean filter", "Team B task"}),
        ("manager", {"Inspect pump", "Clean filter"}),
        ("sup1", {"Inspect pump"}),
        ("w1", {"Inspect pump"}),
        ("outsider", {"Team B task"}),
    ],
)
def test_each_role_sees_only_their_tasks(people, tasks, who, expected):
    assert titles(client(people[who]).get("/api/tasks/")) == expected


def test_other_peoples_tasks_are_not_found(people, tasks):
    assert client(people["w1"]).get(f"/api/tasks/{tasks['t2'].pk}/").status_code == 404
    assert client(people["manager"]).delete(f"/api/tasks/{tasks['tb'].pk}/").status_code == 404


# Filters


def test_filters_and_search(people, tasks):
    api = client(people["manager"])
    Task.objects.filter(pk=tasks["t1"].pk).update(status=Status.IN_PROGRESS)
    assert titles(api.get("/api/tasks/?priority=high")) == {"Clean filter"}
    assert titles(api.get("/api/tasks/?status=in_progress")) == {"Inspect pump"}
    assert len(titles(api.get("/api/tasks/?status=in_progress&status=open"))) == 2
    assert titles(api.get(f"/api/tasks/?assigned_to={people['w2'].pk}")) == {"Clean filter"}
    assert titles(api.get(f"/api/tasks/?supervisor={people['sup1'].pk}")) == {"Inspect pump"}
    assert titles(api.get("/api/tasks/?search=PUMP")) == {"Inspect pump"}


def test_deadline_and_overdue_filters(people, tasks):
    now = timezone.now()
    Task.objects.filter(pk=tasks["t1"].pk).update(deadline=now - timedelta(days=1))
    Task.objects.filter(pk=tasks["t2"].pk).update(deadline=now + timedelta(days=1))
    api = client(people["manager"])
    assert titles(api.get("/api/tasks/", {"deadline_before": now.isoformat()})) == {"Inspect pump"}
    assert titles(api.get("/api/tasks/", {"deadline_after": now.isoformat()})) == {"Clean filter"}
    assert titles(api.get("/api/tasks/?overdue=true")) == {"Inspect pump"}

    # Handed in: waiting for review isn't the worker being late
    Task.objects.filter(pk=tasks["t1"].pk).update(status=Status.SUBMITTED)
    assert titles(api.get("/api/tasks/?overdue=true")) == set()


def test_overdue_false_keeps_tasks_without_a_deadline(people, tasks):
    assert len(titles(client(people["manager"]).get("/api/tasks/?overdue=false"))) == 2


def test_list_is_paginated(people):
    for i in range(25):
        Task.objects.create(title=f"Task {i}", assigned_to=people["w1"], team=people["w1"].team)
    body = client(people["manager"]).get("/api/tasks/").json()
    assert (body["count"], len(body["results"])) == (25, 20)
    assert len(client(people["manager"]).get("/api/tasks/?page=2").json()["results"]) == 5


def test_list_shows_the_latest_attempt(people, tasks):
    for number in (1, 2):
        latest = Submission.objects.create(task=tasks["t1"], attempt_no=number, client_uuid=uuid.uuid4())
    rows = client(people["manager"]).get("/api/tasks/").json()["results"]
    seen = {row["title"]: (row["attempt_no"], row["submitted_at"]) for row in rows}
    sent_at = latest.submitted_at.isoformat().replace("+00:00", "Z")
    assert seen == {"Inspect pump": (2, sent_at), "Clean filter": (None, None)}


def test_list_does_not_query_per_task(people, django_assert_max_num_queries):
    for i in range(15):
        task = Task.objects.create(title=f"Task {i}", assigned_to=people["w1"], team=people["w1"].team)
        ChecklistItem.objects.create(task=task, text="Step")
    with django_assert_max_num_queries(8):
        client(people["manager"]).get("/api/tasks/")


# Create, edit, delete


def test_manager_creates_task_with_checklist_and_dependency(people, tasks):
    response = client(people["manager"]).post(
        "/api/tasks/",
        {
            "title": "Repair pump",
            "priority": "urgent",
            "assigned_to": people["w1"].pk,
            "checklist": [{"text": "Shut off valve"}, {"text": "Take photo"}],
            "depends_on": [tasks["t1"].pk],
        },
        format="json",
    )
    assert response.status_code == 201, response.content
    body = response.json()
    assert body["status"] == "locked"  # waiting for Inspect pump
    assert [item["text"] for item in body["checklist"]] == ["Shut off valve", "Take photo"]
    assert body["prerequisites"] == [{"id": tasks["t1"].pk, "title": "Inspect pump", "status": "open"}]
    assert body["team"]["name"] == "Team A"
    assert body["reviewer"]["full_name"] == "Priya Sharma"
    assert body["created_by"]["full_name"] == "Rohan Mehta"

    assert "Repair pump" in titles(client(people["w1"]).get("/api/tasks/"))
    approve_task(tasks["t1"])
    assert client(people["w1"]).get(f"/api/tasks/{body['id']}/").json()["status"] == "open"


@pytest.mark.parametrize("who", ["sup1", "w1"])
def test_only_manager_and_admin_can_create_edit_delete(people, tasks, who):
    api = client(people[who])
    url = f"/api/tasks/{tasks['t1'].pk}/"
    new = {"title": "X", "assigned_to": people["w1"].pk}
    assert api.post("/api/tasks/", new, format="json").status_code == 403
    assert api.patch(url, {"title": "X"}, format="json").status_code == 403
    assert api.delete(url).status_code == 403


def test_can_only_assign_active_workers_you_can_see(people):
    api = client(people["manager"])
    people["w2"].is_active = False
    people["w2"].save()
    for who in ("outsider", "sup1", "w2"):
        response = api.post("/api/tasks/", {"title": "X", "assigned_to": people[who].pk}, format="json")
        assert response.status_code == 400
        assert "assigned_to" in response.json()
    assert not Task.objects.exists()


def test_status_cannot_be_set_directly(people, tasks):
    url = f"/api/tasks/{tasks['t1'].pk}/"
    client(people["manager"]).patch(url, {"status": "approved"}, format="json")
    tasks["t1"].refresh_from_db()
    assert tasks["t1"].status == Status.OPEN


def test_reassigning_changes_the_reviewer(people, tasks):
    url = f"/api/tasks/{tasks['t1'].pk}/"
    body = client(people["manager"]).patch(url, {"assigned_to": people["w2"].pk}, format="json").json()
    assert body["assigned_to"]["full_name"] == "Neha Singh"
    assert body["reviewer"]["full_name"] == "Anil Deshmukh"


def test_editing_checklist_keeps_ticks(people, tasks):
    task = tasks["t1"]
    keep = ChecklistItem.objects.create(task=task, text="Old", order=0, is_done=True)
    ChecklistItem.objects.create(task=task, text="Drop me", order=1)
    body = (
        client(people["manager"])
        .patch(
            f"/api/tasks/{task.pk}/",
            {"checklist": [{"text": "First"}, {"id": keep.pk, "text": "Renamed"}]},
            format="json",
        )
        .json()
    )
    assert [(i["text"], i["is_done"]) for i in body["checklist"]] == [("First", False), ("Renamed", True)]


def test_checklist_item_of_another_task_is_refused(people, tasks):
    other = ChecklistItem.objects.create(task=tasks["t2"], text="Not yours")
    url = f"/api/tasks/{tasks['t1'].pk}/"
    data = {"checklist": [{"id": other.pk, "text": "Stolen"}]}
    assert client(people["manager"]).patch(url, data, format="json").status_code == 400


def test_dependency_loop_is_refused_and_nothing_is_saved(people, tasks):
    add_dependency(tasks["t2"], tasks["t1"])
    url = f"/api/tasks/{tasks['t1'].pk}/"
    data = {"title": "Changed", "depends_on": [tasks["t2"].pk]}
    response = client(people["manager"]).patch(url, data, format="json")
    assert response.status_code == 400
    assert "loop" in response.json()["depends_on"][0]
    tasks["t1"].refresh_from_db()
    assert tasks["t1"].title == "Inspect pump"


def test_prerequisites_are_fixed_once_work_starts(people, tasks):
    Task.objects.filter(pk=tasks["t1"].pk).update(status=Status.IN_PROGRESS)
    url = f"/api/tasks/{tasks['t1'].pk}/"
    data = {"depends_on": [tasks["t2"].pk]}
    assert client(people["manager"]).patch(url, data, format="json").status_code == 400


def test_deleting_a_prerequisite_unlocks_the_waiting_task(people, tasks):
    add_dependency(tasks["t2"], tasks["t1"])
    assert client(people["manager"]).delete(f"/api/tasks/{tasks['t1'].pk}/").status_code == 204
    tasks["t2"].refresh_from_db()
    assert tasks["t2"].status == Status.OPEN


# Checklist ticks


def tick(user, item, is_done=True):
    url = f"/api/tasks/{item.task_id}/checklist/{item.pk}/"
    return client(user).patch(url, {"is_done": is_done}, format="json")


def test_worker_ticks_and_unticks(people, tasks):
    item = ChecklistItem.objects.create(task=tasks["t1"], text="Step")
    body = tick(people["w1"], item).json()
    assert body["is_done"] and body["done_at"] and body["done_by"]["full_name"] == "Amit Kumar"
    tasks["t1"].refresh_from_db()
    assert tasks["t1"].status == Status.IN_PROGRESS

    body = tick(people["w1"], item, is_done=False).json()
    assert (body["is_done"], body["done_at"], body["done_by"]) == (False, None, None)


def test_only_the_assigned_worker_can_tick(people, tasks):
    item = ChecklistItem.objects.create(task=tasks["t1"], text="Step")
    assert tick(people["manager"], item).status_code == 403
    assert tick(people["sup1"], item).status_code == 403
    assert tick(people["w2"], item).status_code == 404  # can't even see the task


@pytest.mark.parametrize("status", [Status.LOCKED, Status.SUBMITTED, Status.APPROVED])
def test_cannot_tick_locked_or_handed_in_task(people, tasks, status):
    Task.objects.filter(pk=tasks["t1"].pk).update(status=status)
    item = ChecklistItem.objects.create(task=tasks["t1"], text="Step")
    assert tick(people["w1"], item).status_code == 400


# Summary


def test_summary_groups_by_supervisor_and_worker(people, tasks):
    w1 = people["w1"]
    late = timezone.now() - timedelta(hours=2)
    for status, deadline in [("rejected", late), ("submitted", late), ("approved", None), ("escalated", None)]:
        Task.objects.create(title=status, assigned_to=w1, team=w1.team, status=status, deadline=deadline)

    body = client(people["manager"]).get("/api/tasks/summary/").json()
    assert [g["supervisor"]["full_name"] for g in body["supervisors"]] == ["Priya Sharma", "Anil Deshmukh"]
    priya = body["supervisors"][0]
    assert priya["workers"][0]["full_name"] == "Amit Kumar"
    assert priya["counts"] == {
        "total": 5,
        "open": 2,
        "in_review": 1,
        "awaiting_final": 0,
        "escalated": 1,
        "done": 1,
        "rejected": 1,
        "overdue": 1,
    }
    assert body["totals"]["total"] == 6  # Team B's task isn't counted


def test_summary_for_other_roles(people, tasks):
    body = client(people["sup1"]).get("/api/tasks/summary/").json()
    assert [g["supervisor"]["full_name"] for g in body["supervisors"]] == ["Priya Sharma"]
    admin = client(people["admin"]).get("/api/tasks/summary/").json()
    assert admin["totals"]["total"] == 3
    assert None in [g["supervisor"] for g in admin["supervisors"]]  # Team B's worker has no supervisor
    assert client(people["w1"]).get("/api/tasks/summary/").status_code == 403


def test_endpoints_are_in_the_docs(db):
    paths = APIClient().get("/api/schema/?format=json").json()["paths"]
    assert {
        "/api/tasks/",
        "/api/tasks/{id}/",
        "/api/tasks/summary/",
        "/api/tasks/{id}/checklist/{item_id}/",
    } <= set(paths)
