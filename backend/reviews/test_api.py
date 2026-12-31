import uuid

import pytest
from django.db import IntegrityError, transaction
from rest_framework.test import APIClient

from accounts.models import Organization, Profile, Team
from proofs.models import Submission
from reviews.models import Review
from tasks.models import Task
from tasks.services import add_dependency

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
    org = Organization.objects.create(name="Acme")
    team = Team.objects.create(organization=org, name="Team A")
    other = Team.objects.create(organization=org, name="Team B")
    p = {
        "admin": make_profile("Asha Admin", Role.ADMIN),
        "manager": make_profile("Rohan Mehta", Role.MANAGER, team),
        "other_manager": make_profile("Neha Kulkarni", Role.MANAGER, other),
        "sup": make_profile("Priya Sharma", Role.SUPERVISOR, team),
        "other_sup": make_profile("Anil Deshmukh", Role.SUPERVISOR, team),
    }
    p["worker"] = make_profile("Amit Kumar", Role.WORKER, team, p["sup"])
    return p


@pytest.fixture
def task(people):
    return Task.objects.create(title="Inspect pump", team=people["worker"].team, assigned_to=people["worker"])


@pytest.fixture
def submission(task):
    return hand_in(task)


def hand_in(task):
    """A new attempt, as if the worker had just sent proof."""
    task.status = Status.SUBMITTED
    task.save()
    return Submission.objects.create(
        task=task, submitted_by=task.assigned_to, attempt_no=task.submissions.count() + 1, client_uuid=uuid.uuid4()
    )


def client(user):
    api = APIClient()
    api.force_authenticate(user=user)
    return api


def review(user, submission, decision="approved", **data):
    return client(user).post(
        f"/api/submissions/{submission.pk}/review/", {"decision": decision, **data}, format="json"
    )


def statuses(submission):
    submission.refresh_from_db()
    submission.task.refresh_from_db()
    return submission.task.status, submission.status


# The supervisor's decision


def test_supervisor_approves_and_the_manager_is_next(people, submission):
    response = review(people["sup"], submission)
    assert response.status_code == 201, response.content
    body = response.json()
    assert (body["stage"], body["decision"], body["reason"]) == ("supervisor", "approved", "")
    assert body["reviewer"]["full_name"] == "Priya Sharma"
    assert statuses(submission) == (Status.SUPERVISOR_APPROVED, "in_review")


def test_supervisor_rejects_with_a_reason(people, submission):
    response = review(people["sup"], submission, "rejected", reason="  Blurry photo  ")
    assert (response.status_code, response.json()["reason"]) == (201, "Blurry photo")
    assert statuses(submission) == (Status.REJECTED, "rejected")


def test_the_worker_sees_the_reason(people, submission):
    review(people["sup"], submission, "rejected", reason="Blurry photo")
    [attempt] = client(people["worker"]).get(f"/api/tasks/{submission.task_id}/submissions/").json()
    [seen] = attempt["reviews"]
    assert (seen["decision"], seen["reason"]) == ("rejected", "Blurry photo")


def test_rejecting_the_last_attempt_escalates_the_task(people, task):
    for expected in (Status.REJECTED, Status.REJECTED, Status.ESCALATED):  # 3 attempts by default
        attempt = hand_in(task)
        review(people["sup"], attempt, "rejected", reason="Wrong location")
        task.refresh_from_db()
        assert task.status == expected


def test_a_task_without_a_reviewer_goes_to_the_workers_supervisor(people, submission):
    Task.objects.filter(pk=submission.task_id).update(reviewer=None)
    assert review(people["sup"], submission).status_code == 201


# The manager's decision


def test_manager_gives_the_final_approval(people, submission):
    review(people["sup"], submission)
    response = review(people["manager"], submission)
    assert response.status_code == 201, response.content
    assert (response.json()["stage"], response.json()["decision"]) == ("manager", "approved")
    assert statuses(submission) == (Status.APPROVED, "approved")
    assert submission.task.approved_at is not None


def test_only_the_final_approval_opens_the_waiting_task(people, task):
    waiting = Task.objects.create(title="Test pump", team=task.team, assigned_to=people["worker"])
    add_dependency(waiting, task)
    submission = hand_in(task)
    for who, expected in (("sup", Status.LOCKED), ("manager", Status.OPEN)):
        review(people[who], submission)
        waiting.refresh_from_db()
        assert waiting.status == expected


def test_manager_can_reject_what_the_supervisor_approved(people, submission):
    review(people["sup"], submission)
    assert review(people["manager"], submission, "rejected", reason="Wrong location").status_code == 201
    assert statuses(submission) == (Status.REJECTED, "rejected")


def test_a_new_attempt_starts_at_the_supervisor_again(people, submission):
    review(people["sup"], submission)
    review(people["manager"], submission, "rejected", reason="Wrong location")
    again = hand_in(submission.task)
    assert review(people["manager"], again).status_code == 400
    assert review(people["sup"], again).status_code == 201


@pytest.mark.parametrize(
    ("who", "expected"), [("worker", 403), ("admin", 403), ("sup", 400), ("other_sup", 404), ("other_manager", 404)]
)
def test_only_the_teams_manager_gives_the_final_approval(people, submission, who, expected):
    review(people["sup"], submission)
    assert review(people[who], submission).status_code == expected
    assert statuses(submission) == (Status.SUPERVISOR_APPROVED, "in_review")


def test_an_approved_task_cannot_be_reviewed_again(people, submission):
    review(people["sup"], submission)
    review(people["manager"], submission)
    assert review(people["manager"], submission, "rejected", reason="Changed my mind").status_code == 400
    assert statuses(submission) == (Status.APPROVED, "approved")


# When it isn't allowed


@pytest.mark.parametrize("data", [{}, {"reason": ""}, {"reason": "   "}, {"reason": "x" * 281}])
def test_rejecting_needs_a_reason_of_up_to_280_letters(people, submission, data):
    response = review(people["sup"], submission, "rejected", **data)
    assert response.status_code == 400
    assert "reason" in response.json()
    assert statuses(submission) == (Status.SUBMITTED, "in_review")


@pytest.mark.parametrize("decision", ["", "maybe", None])
def test_the_decision_must_be_approved_or_rejected(people, submission, decision):
    assert review(people["sup"], submission, decision).status_code == 400


@pytest.mark.parametrize(
    ("who", "expected"),
    [("worker", 403), ("manager", 400), ("admin", 403), ("other_sup", 404), ("other_manager", 404)],
)
def test_only_the_tasks_supervisor_can_review_first(people, submission, who, expected):
    assert review(people[who], submission).status_code == expected
    assert statuses(submission) == (Status.SUBMITTED, "in_review")


def test_the_same_proof_cannot_be_reviewed_twice(people, submission):
    review(people["sup"], submission)
    assert review(people["sup"], submission, "rejected", reason="Changed my mind").status_code == 400
    assert statuses(submission) == (Status.SUPERVISOR_APPROVED, "in_review")
    assert Review.objects.count() == 1


def test_only_the_latest_attempt_can_be_reviewed(people, task):
    old, new = hand_in(task), hand_in(task)
    response = review(people["sup"], old)
    assert response.status_code == 400
    assert "latest" in response.json()[0]
    assert review(people["sup"], new).status_code == 201


def test_the_database_refuses_a_rejection_without_a_reason(people, submission):
    with pytest.raises(IntegrityError), transaction.atomic():
        Review.objects.create(submission=submission, reviewer=people["sup"], stage="supervisor", decision="rejected")


def test_login_is_required(submission):
    assert APIClient().post(f"/api/submissions/{submission.pk}/review/").status_code == 401


def test_endpoint_is_in_the_docs(db):
    paths = APIClient().get("/api/schema/?format=json").json()["paths"]
    assert "post" in paths["/api/submissions/{submission_id}/review/"]
