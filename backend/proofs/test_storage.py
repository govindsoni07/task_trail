import json

import httpx
import pytest

from proofs import storage


@pytest.fixture(autouse=True)
def supabase_settings(settings):
    settings.SUPABASE_URL = "https://test-project.supabase.co"
    settings.SUPABASE_SERVICE_ROLE_KEY = "test-service-key"
    storage._bucket.cache_clear()
    yield
    storage._bucket.cache_clear()


def answer_with(monkeypatch, handler):
    """Send Supabase requests to `handler` instead of the internet."""
    monkeypatch.setattr(httpx.HTTPTransport, "handle_request", lambda self, request: handler(request))


def test_upload_goes_to_the_private_bucket_with_the_service_key(monkeypatch):
    seen = []

    def supabase(request):
        seen.append((request.method, request.url.path, dict(request.headers), request.read()))
        return httpx.Response(200, json={"Key": "proofs/tasks/1/a/1.jpg"}, request=request)

    answer_with(monkeypatch, supabase)
    storage.upload_photo("tasks/1/a/1.jpg", b"photo bytes")

    method, path, headers, body = seen[0]
    assert (method, path) == ("POST", "/storage/v1/object/proofs/tasks/1/a/1.jpg")
    assert headers["authorization"] == "Bearer test-service-key"
    assert headers["x-upsert"] == "true"
    assert b"photo bytes" in body and b"image/jpeg" in body


def test_supabase_errors_become_storage_unavailable(monkeypatch):
    def bucket_missing(request):
        body = {"statusCode": "404", "error": "Bucket not found", "message": "Bucket not found"}
        return httpx.Response(400, json=body, request=request)

    def no_internet(request):
        raise httpx.ConnectError("no internet", request=request)

    for handler in (bucket_missing, no_internet):
        answer_with(monkeypatch, handler)
        with pytest.raises(storage.StorageUnavailable):
            storage.upload_photo("tasks/1/a/1.jpg", b"photo bytes")


def test_a_missing_service_key_is_reported(settings, caplog):
    settings.SUPABASE_SERVICE_ROLE_KEY = ""
    with pytest.raises(storage.StorageUnavailable):
        storage.upload_photo("tasks/1/a/1.jpg", b"photo bytes")
    assert "SUPABASE_SERVICE_ROLE_KEY" in caplog.text


def test_links_for_every_photo_come_from_one_request(monkeypatch):
    seen = []

    def supabase(request):
        seen.append((request.method, request.url.path, json.loads(request.read())))
        rows = [
            {"error": None, "path": "tasks/1/a/1.jpg", "signedURL": "/object/sign/proofs/tasks/1/a/1.jpg?token=abc"},
            {"error": "Either the object does not exist", "path": "gone.jpg", "signedURL": None},
        ]
        return httpx.Response(200, json=rows, request=request)

    answer_with(monkeypatch, supabase)
    links = storage.photo_links(["tasks/1/a/1.jpg", "gone.jpg"])

    base = "https://test-project.supabase.co/storage/v1"
    assert links == {"tasks/1/a/1.jpg": f"{base}/object/sign/proofs/tasks/1/a/1.jpg?token=abc"}
    [(method, path, body)] = seen
    assert (method, path) == ("POST", "/storage/v1/object/sign/proofs")
    assert (body["paths"], int(body["expiresIn"])) == (["tasks/1/a/1.jpg", "gone.jpg"], 3600)


def test_no_links_when_supabase_cannot_be_reached(monkeypatch, settings, caplog):
    def no_internet(request):
        raise httpx.ConnectError("no internet", request=request)

    answer_with(monkeypatch, no_internet)
    assert storage.photo_links([]) == {}  # nothing to ask for
    assert caplog.text == ""
    assert storage.photo_links(["tasks/1/a/1.jpg"]) == {}
    assert "no internet" in caplog.text

    settings.SUPABASE_SERVICE_ROLE_KEY = ""
    assert storage.photo_links(["tasks/1/a/1.jpg"]) == {}
    assert "SUPABASE_SERVICE_ROLE_KEY" in caplog.text
