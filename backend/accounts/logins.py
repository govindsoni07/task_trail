"""Changes people's logins in Supabase. Only an admin's request may reach this."""

import logging

import httpx
from django.conf import settings
from supabase import create_client
from supabase_auth.errors import AuthApiError, AuthError

logger = logging.getLogger(__name__)


class LoginServiceError(Exception):
    """Supabase didn't make the change. The message is safe to show."""


def _admin():
    if not settings.SUPABASE_SERVICE_ROLE_KEY:
        logger.error("SUPABASE_SERVICE_ROLE_KEY is missing from backend/.env, so logins can't be changed.")
        raise LoginServiceError("Logins can't be changed right now.")
    # A new client each time: a shared one could keep someone's session.
    return create_client(settings.SUPABASE_URL, settings.SUPABASE_SERVICE_ROLE_KEY).auth.admin


def delete_login(user_id):
    """After this, the person can't log in. Their email can register again."""
    try:
        _admin().delete_user(str(user_id))
    except (AuthError, httpx.HTTPError) as error:
        if isinstance(error, AuthApiError) and error.status == 404:
            return  # already gone
        logger.error("Deleting a login failed: %s", error)
        raise LoginServiceError("Their login couldn't be deleted. Try again.") from error


def set_password(user_id, password):
    try:
        _admin().update_user_by_id(str(user_id), {"password": password})
    except (AuthError, httpx.HTTPError) as error:
        logger.error("Setting a password failed: %s", error)
        raise LoginServiceError("The password couldn't be changed. Try a stronger one.") from error
