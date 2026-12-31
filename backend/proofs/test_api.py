import io
import uuid

import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from PIL import Image
from rest_framework.test import APIClient

from accounts.models import Organization, Profile, Team
from proofs import services, views
from proofs.models import Photo, Submission
from proofs.storage import StorageUnavailable
from tasks.models import ChecklistItem, Task
from tasks.services import add_dependency

Role = Profile.Role
Status = Task.Status


@pytest.fixture
def bucket(monkeypatch):
    """Stands in for Supabase Storage: {path: bytes}."""
    files = {}
    monkeypatch.setattr(services, "upload_photo", files.__setitem__)
    monkeypatch.setattr(views, "photo_links", lambda paths: {p: f"https://links.test/{p}" for p in paths if p in files})
    return files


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
        "sup": make_profile("Priya Sharma", Role.SUPERVISOR, team),
        "other_sup": make_profile("Anil Deshmukh", Role.SUPERVISOR, team),
        "outsider": make_profile("Vikram Rao", Role.WORKER, other),
    }
    p["worker"] = make_profile("Amit Kumar", Role.WORKER, team, p["sup"])
    return p


@pytest.fixture
def task(people):
    return Task.objects.create(title="Inspect pump", team=people["worker"].team, assigned_to=people["worker"])


def client(user):
    api = APIClient()
    api.force_authenticate(user=user)
    return api


def picture(file_format="JPEG"):
    data = io.BytesIO()
    Image.new("RGB", (40, 30), "teal").save(data, file_format)
    return data.getvalue()


def form(photos=1, client_uuid=None, **changes):
    """The multipart form the phone sends. `changes` overrides fields of the first photo."""
    data = {"client_uuid": str(client_uuid or uuid.uuid4()), "remarks": "Tested at 6 bar."}
    for i in range(photos):
        fields = {
            "image": SimpleUploadedFile("photo.jpg", picture(), "image/jpeg"),
            "captured_at": "2026-12-24T11:42:08+05:30",
            "gps_lat": "18.5204",
            "gps_lng": "73.8567",
            "gps_accuracy_m": "6",
            "device_info": "Pixel 7, Android 14",
        }
        if i == 0:
            fields.update(changes)
        data.update({f"photos[{i}]{name}": value for name, value in fields.items() if value is not None})
    return data


def send(user, task, data):
    return client(user).post(f"/api/tasks/{task.pk}/submissions/", data, format="multipart")


# Handing in proof


def test_worker_submits_proof(people, task, bucket):
    data = form(photos=2)
    response = send(people["worker"], task, data)
    assert response.status_code == 201, response.content

    body = response.json()
    assert (body["attempt_no"], body["status"], body["remarks"]) == (1, "in_review", "Tested at 6 bar.")
    assert body["submitted_by"]["full_name"] == "Amit Kumar"
    assert len(body["photos"]) == 2
    photo = body["photos"][0]
    assert (photo["gps_lat"], photo["gps_lng"], photo["gps_accuracy_m"]) == (18.5204, 73.8567, 6)
    assert photo["captured_at"] == "2026-12-24T06:12:08Z"

    folder = f"tasks/{task.pk}/{data['client_uuid']}"
    assert bucket == {f"{folder}/1.jpg": picture(), f"{folder}/2.jpg": picture()}
    assert list(Photo.objects.values_list("storage_path", flat=True)) == list(bucket)
    task.refresh_from_db()
    assert task.status == Status.SUBMITTED


def test_sending_the_same_submission_again_changes_nothing(people, task, bucket):
    key = uuid.uuid4()
    first = send(people["worker"], task, form(client_uuid=key))
    again = send(people["worker"], task, form(client_uuid=key))
    assert (first.status_code, again.status_code) == (201, 200)
    assert again.json() == first.json()
    assert (Submission.objects.count(), Photo.objects.count(), len(bucket)) == (1, 1, 1)


def test_a_client_uuid_cannot_be_reused_for_another_task(people, task, bucket):
    key = uuid.uuid4()
    send(people["worker"], task, form(client_uuid=key))
    other = Task.objects.create(title="Clean filter", team=task.team, assigned_to=people["worker"])
    assert send(people["worker"], other, form(client_uuid=key)).status_code == 400
    assert other.submissions.count() == 0


def test_resubmitting_after_a_rejection_is_the_next_attempt(people, task, bucket):
    send(people["worker"], task, form())
    Task.objects.filter(pk=task.pk).update(status=Status.REJECTED)
    assert send(people["worker"], task, form()).json()["attempt_no"] == 2


def test_if_storage_is_down_nothing_is_saved_and_a_retry_works(people, task, bucket, monkeypatch):
    def fail(path, content):
        raise StorageUnavailable

    key = uuid.uuid4()
    with monkeypatch.context() as patch:
        patch.setattr(services, "upload_photo", fail)
        assert send(people["worker"], task, form(client_uuid=key)).status_code == 503
    task.refresh_from_db()
    assert (task.status, Submission.objects.count()) == (Status.OPEN, 0)
    assert send(people["worker"], task, form(client_uuid=key)).status_code == 201


def test_a_task_handed_in_during_the_upload_is_not_handed_in_twice(people, task, monkeypatch):
    def slow_upload(path, content):
        Task.objects.filter(pk=task.pk).update(status=Status.SUBMITTED)

    monkeypatch.setattr(services, "upload_photo", slow_upload)
    assert send(people["worker"], task, form()).status_code == 400
    assert Submission.objects.count() == 0


# When it isn't allowed


@pytest.mark.parametrize(
    "status", [Status.SUBMITTED, Status.SUPERVISOR_APPROVED, Status.APPROVED, Status.ESCALATED, Status.LOCKED]
)
def test_cannot_submit_in_these_states(people, task, bucket, status):
    Task.objects.filter(pk=task.pk).update(status=status)
    assert send(people["worker"], task, form()).status_code == 400
    assert bucket == {}


def test_cannot_submit_while_a_prerequisite_is_unfinished(people, task, bucket):
    first = Task.objects.create(title="Shut valve", team=task.team, assigned_to=people["worker"])
    add_dependency(task, first)
    response = send(people["worker"], task, form())
    assert response.status_code == 400
    assert "locked" in response.json()[0]


def test_checklist_must_be_finished_first(people, task, bucket):
    item = ChecklistItem.objects.create(task=task, text="Photograph the gauge")
    response = send(people["worker"], task, form())
    assert (response.status_code, response.json()) == (400, ["Finish the checklist before you submit."])
    item.is_done = True
    item.save()
    assert send(people["worker"], task, form()).status_code == 201


@pytest.mark.parametrize(
    ("who", "expected"), [("admin", 403), ("manager", 403), ("sup", 403), ("other_sup", 404), ("outsider", 404)]
)
def test_only_the_assigned_worker_can_submit(people, task, bucket, who, expected):
    assert send(people[who], task, form()).status_code == expected
    assert bucket == {}


@pytest.mark.parametrize(
    "change",
    [
        {"image": None},
        {"image": SimpleUploadedFile("photo.jpg", b"not a picture", "image/jpeg")},
        {"image": SimpleUploadedFile("photo.jpg", picture("PNG"), "image/jpeg")},
        {"captured_at": None},
        {"captured_at": "yesterday"},
        {"gps_lat": None},
        {"gps_lat": "91"},
        {"gps_lat": "nan"},
        {"gps_lng": "-181"},
        {"gps_accuracy_m": "-1"},
        {"gps_accuracy_m": "inf"},
        {"device_info": ""},
    ],
)
def test_bad_photos_are_refused(people, task, bucket, change):
    for upload in change.values():
        if hasattr(upload, "seek"):
            upload.seek(0)
    response = send(people["worker"], task, form(**change))
    assert response.status_code == 400
    assert "photos" in response.json()
    assert bucket == {}


def test_photo_count_and_size_limits(people, task, bucket):
    assert send(people["worker"], task, form(photos=0)).status_code == 400
    assert send(people["worker"], task, form(photos=6)).status_code == 400
    too_big = SimpleUploadedFile("photo.jpg", picture() + b"\0" * (5 * 1024 * 1024), "image/jpeg")
    assert send(people["worker"], task, form(image=too_big)).status_code == 400
    assert send(people["worker"], task, form(photos=5)).status_code == 201


# Reading the attempts


@pytest.mark.parametrize(
    ("who", "expected"),
    [("worker", 200), ("sup", 200), ("manager", 200), ("admin", 200), ("other_sup", 404), ("outsider", 404)],
)
def test_who_can_see_the_attempts(people, task, bucket, who, expected):
    send(people["worker"], task, form())
    response = client(people[who]).get(f"/api/tasks/{task.pk}/submissions/")
    assert response.status_code == expected
    if expected == 200:
        assert [row["attempt_no"] for row in response.json()] == [1]


def test_each_photo_has_a_link(people, task, bucket):
    data = form(photos=2)
    sent = send(people["worker"], task, data).json()
    folder = f"https://links.test/tasks/{task.pk}/{data['client_uuid']}"
    assert [photo["url"] for photo in sent["photos"]] == [f"{folder}/1.jpg", f"{folder}/2.jpg"]
    assert client(people["sup"]).get(f"/api/tasks/{task.pk}/submissions/").json() == [sent]


def test_attempts_still_load_when_photos_cannot_be_linked(people, task, bucket):
    send(people["worker"], task, form())
    bucket.clear()
    [attempt] = client(people["sup"]).get(f"/api/tasks/{task.pk}/submissions/").json()
    assert (attempt["remarks"], attempt["photos"][0]["url"]) == ("Tested at 6 bar.", None)


def test_photos_of_every_attempt_are_linked_together(people, task, bucket, monkeypatch, django_assert_num_queries):
    for _ in range(2):
        send(people["worker"], task, form(photos=2))
        Task.objects.filter(pk=task.pk).update(status=Status.REJECTED)
    asked = []
    monkeypatch.setattr(views, "photo_links", lambda paths: asked.append(paths) or {})
    with django_assert_num_queries(4):  # the task, its attempts, their photos and reviews
        client(people["worker"]).get(f"/api/tasks/{task.pk}/submissions/")
    assert [len(paths) for paths in asked] == [4]


def test_login_is_required(task):
    assert APIClient().get(f"/api/tasks/{task.pk}/submissions/").status_code == 401
    assert APIClient().post(f"/api/tasks/{task.pk}/submissions/").status_code == 401


def test_endpoint_is_in_the_docs(db):
    paths = APIClient().get("/api/schema/?format=json").json()["paths"]
    assert {"get", "post"} <= set(paths["/api/tasks/{task_id}/submissions/"])
