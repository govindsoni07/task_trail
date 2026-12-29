"""Saves proof photos in the private Supabase Storage bucket, and makes links for viewing them."""

import logging
from functools import lru_cache

import httpx
from django.conf import settings
from storage3.exceptions import StorageApiError
from supabase import create_client

logger = logging.getLogger(__name__)

LINK_SECONDS = 60 * 60  # long enough to review a task, short enough that a leaked link soon stops working


class StorageUnavailable(Exception):
    """The photo couldn't be saved. The phone keeps it and can try again."""


@lru_cache(maxsize=1)
def _bucket():
    # The service role key skips Supabase's access rules, so it must never leave the backend.
    client = create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY)
    return client.storage.from_(settings.PROOF_BUCKET)


def upload_photo(path, content):
    """Save JPEG bytes at `path`. Saving to the same path again replaces the file."""
    if not settings.SUPABASE_SERVICE_ROLE_KEY:
        logger.error("SUPABASE_SERVICE_ROLE_KEY is missing from backend/.env, so photos can't be saved.")
        raise StorageUnavailable
    try:
        _bucket().upload(path, content, {"content-type": "image/jpeg", "upsert": "true"})
    except (StorageApiError, httpx.HTTPError) as error:
        logger.error("Photo upload failed: %s", error)
        raise StorageUnavailable from error


def photo_links(paths):
    """Links that show private photos for an hour: {path: link}. A photo that can't be linked is left out."""
    if not paths:
        return {}
    if not settings.SUPABASE_SERVICE_ROLE_KEY:
        logger.error("SUPABASE_SERVICE_ROLE_KEY is missing from backend/.env, so photos can't be shown.")
        return {}
    try:
        links = _bucket().create_signed_urls(paths, LINK_SECONDS)
    except (StorageApiError, httpx.HTTPError) as error:
        logger.error("Making photo links failed: %s", error)
        return {}
    return {link["path"]: link["signedUrl"] for link in links if link["signedUrl"]}
