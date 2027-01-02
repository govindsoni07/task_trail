"""Self sign-up: start a new workspace, or join a team with an invite link from its manager."""

from django.core import signing
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction

from .models import Organization, Profile, Team

Role = Profile.Role

INVITE_DAYS = 7
_signer = signing.TimestampSigner(salt="team-invite")


def make_invite(team, role, supervisor=None):
    """A signed code for the invite link. Nobody can change the team or role inside it."""
    return _signer.sign_object({"team": team.pk, "role": role, "supervisor": supervisor and supervisor.pk})


def read_invite(code):
    """Returns (team, role, supervisor), or raises ValidationError if the link is wrong or too old."""
    try:
        data = _signer.unsign_object(code, max_age=INVITE_DAYS * 24 * 60 * 60)
    except signing.SignatureExpired as error:
        raise ValidationError("This invite link has expired. Ask your manager for a new one.") from error
    except signing.BadSignature as error:
        raise ValidationError("This invite link isn't valid. Ask your manager for a new one.") from error

    team = Team.objects.select_related("organization").filter(pk=data["team"]).first()
    supervisor = None
    if data["supervisor"]:
        supervisor = Profile.objects.filter(
            pk=data["supervisor"], team=team, role=Role.SUPERVISOR, is_active=True
        ).first()
    if not team or (data["role"] == Role.WORKER and not supervisor):
        raise ValidationError("This invite no longer works. Ask your manager for a new one.")
    return team, data["role"], supervisor


@transaction.atomic
def register(user_id, email, full_name, workspace="", invite=""):
    """Create the profile for a new login. With no invite, they become the manager of a new workspace."""
    existing = Profile.objects.filter(supabase_user_id=user_id).first()
    if existing and existing.is_active:
        raise ValidationError("This account is already set up.")
    if existing:
        raise ValidationError("This account has been turned off. Ask your manager.")
    if invite:
        team, role, supervisor = read_invite(invite)
    else:
        organization = Organization.objects.create(name=workspace)
        team = Team.objects.create(organization=organization, name=workspace)
        role, supervisor = Role.MANAGER, None
    try:
        profile = Profile.objects.create(
            supabase_user_id=user_id,
            full_name=full_name,
            email=email,
            role=role,
            team=team,
            supervisor=supervisor,
        )
    except IntegrityError as error:
        raise ValidationError("This email is already used by another account.") from error
    if role == Role.MANAGER and team.manager_id is None:
        team.manager = profile
        team.save(update_fields=["manager"])
    return profile
