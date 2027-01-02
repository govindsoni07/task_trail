import logging

import jwt
from django.conf import settings
from drf_spectacular.extensions import OpenApiAuthenticationExtension
from rest_framework import authentication, exceptions

from .models import Profile

logger = logging.getLogger(__name__)

# HS256 = older Supabase projects (shared JWT secret).
# ES256 / RS256 = newer projects (signing keys published at the JWKS URL).
ALLOWED_ALGORITHMS = ["HS256", "ES256", "RS256"]

# Allow for this machine's clock being a little behind Supabase's. Without it, a token used
# right after login counts as "not valid yet" and the user sees "Account not set up".
CLOCK_LEEWAY_SECONDS = 30

_jwks_client = None


def _jwks_client_for_project():
    global _jwks_client
    if _jwks_client is None:
        _jwks_client = jwt.PyJWKClient(f"{settings.SUPABASE_URL}/auth/v1/.well-known/jwks.json")
    return _jwks_client


def decode_supabase_token(token):
    alg = jwt.get_unverified_header(token).get("alg")
    if alg not in ALLOWED_ALGORITHMS:
        raise jwt.InvalidAlgorithmError(f"Algorithm {alg} not allowed")
    if alg == "HS256":
        key = settings.SUPABASE_JWT_SECRET
    else:
        key = _jwks_client_for_project().get_signing_key_from_jwt(token).key
    return jwt.decode(
        token,
        key,
        algorithms=[alg],
        audience="authenticated",
        issuer=f"{settings.SUPABASE_URL}/auth/v1",
        leeway=CLOCK_LEEWAY_SECONDS,
    )


def _token_payload(request):
    """What the request's login token says, or None if there is no token."""
    header = authentication.get_authorization_header(request).decode()
    if not header.startswith("Bearer "):
        return None
    try:
        return decode_supabase_token(header.removeprefix("Bearer ").strip())
    except jwt.PyJWTError as error:
        logger.warning("Login token rejected: %s", error)
        raise exceptions.AuthenticationFailed("Invalid or expired token")


class SupabaseJWTAuthentication(authentication.BaseAuthentication):
    """Reads 'Authorization: Bearer <token>', verifies it, and returns the matching Profile."""

    def authenticate(self, request):
        payload = _token_payload(request)
        if payload is None:
            return None

        try:
            profile = Profile.objects.select_related("team").get(supabase_user_id=payload["sub"])
        except Profile.DoesNotExist:
            raise exceptions.AuthenticationFailed("No active profile for this user")
        if not profile.is_active:
            raise exceptions.AuthenticationFailed("This account has been turned off.")

        return (profile, payload)

    def authenticate_header(self, request):
        return "Bearer"


class NewUser:
    """Someone who has a Supabase login but no profile yet. They can only register."""

    is_authenticated = True
    role = None


class NewUserAuthentication(SupabaseJWTAuthentication):
    """For the register page only: accepts a valid login token that has no Profile yet."""

    def authenticate(self, request):
        payload = _token_payload(request)
        return None if payload is None else (NewUser(), payload)


class NewUserScheme(OpenApiAuthenticationExtension):
    target_class = "accounts.authentication.NewUserAuthentication"
    name = "SupabaseLoginOnly"

    def get_security_definition(self, auto_schema):
        return {"type": "http", "scheme": "bearer", "bearerFormat": "JWT"}


class SupabaseJWTScheme(OpenApiAuthenticationExtension):
    """Adds an 'Authorize' button for the Bearer token in the Swagger docs."""

    target_class = "accounts.authentication.SupabaseJWTAuthentication"
    name = "SupabaseJWT"

    def get_security_definition(self, auto_schema):
        return {"type": "http", "scheme": "bearer", "bearerFormat": "JWT"}
