from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import generics
from rest_framework.exceptions import APIException, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.serializers import CharField
from rest_framework.views import APIView

from .authentication import NewUserAuthentication
from .audit import record
from .logins import LoginServiceError, set_password
from .models import AuditEntry, Profile
from .people import create_team, delete_team, remove_person, update_person, update_team
from .permissions import IsAdmin, IsAdminOrManager, IsStaff
from .registration import make_invite, read_invite, register
from .scoping import visible_profiles, visible_teams
from .serializers import (
    AuditEntrySerializer,
    InviteSerializer,
    MeSerializer,
    NewInviteSerializer,
    NewTeamSerializer,
    PasswordSerializer,
    PersonWriteSerializer,
    ProfileListSerializer,
    RegisterSerializer,
    TeamSerializer,
    TeamWriteSerializer,
)


class MeView(APIView):
    """Returns the logged-in user's profile, role and team."""

    @extend_schema(responses=MeSerializer)
    def get(self, request):
        return Response(MeSerializer(request.user).data)


class UserListView(generics.ListAPIView):
    """People the logged-in user is allowed to see. Filter with ?role=worker or ?team=<id>."""

    serializer_class = ProfileListSerializer
    permission_classes = [IsAuthenticated, IsStaff]
    filterset_fields = ["role", "team", "is_active"]

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):  # Swagger docs generation, no real user
            return Profile.objects.none()
        return visible_profiles(self.request.user).select_related("team").order_by("full_name")


class LoginServiceDown(APIException):
    status_code = 503


def _or_400(action, *args, **kwargs):
    """Run an action and turn its plain-language errors into an API error."""
    try:
        return action(*args, **kwargs)
    except DjangoValidationError as error:
        fields = getattr(error, "error_dict", None)
        raise ValidationError(error.message_dict if fields else {"detail": error.messages[0]}) from error
    except LoginServiceError as error:
        raise LoginServiceDown(str(error)) from error


class RegisterView(APIView):
    """Creates the profile of someone who just signed up in Supabase."""

    authentication_classes = [NewUserAuthentication]

    @extend_schema(request=RegisterSerializer, responses={201: MeSerializer})
    def post(self, request):
        email = request.auth.get("email")
        if not email:
            raise ValidationError({"detail": "This login has no email address."})
        data = RegisterSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        profile = _or_400(register, request.auth["sub"], email, **data.validated_data)
        return Response(MeSerializer(profile).data, status=201)


class InviteView(APIView):
    """Makes an invite code for a team the logged-in manager runs."""

    permission_classes = [IsAuthenticated, IsAdminOrManager]

    @extend_schema(
        request=NewInviteSerializer,
        responses={201: inline_serializer("InviteCode", {"code": CharField()})},
    )
    def post(self, request):
        data = NewInviteSerializer(data=request.data, context={"user": request.user})
        data.is_valid(raise_exception=True)
        return Response({"code": make_invite(**data.validated_data)}, status=201)


class InviteDetailView(APIView):
    """Who an invite link is for. Open to everyone, because the person has no account yet."""

    authentication_classes = []
    permission_classes = [AllowAny]

    @extend_schema(responses=InviteSerializer)
    def get(self, request, code):
        team, role, supervisor = _or_400(read_invite, code)
        invite = {"team": team.name, "role": role, "supervisor": supervisor and supervisor.full_name}
        return Response(InviteSerializer(invite).data)


class UserDetailView(APIView):
    """An admin changes or removes one person."""

    permission_classes = [IsAuthenticated, IsAdmin]

    @extend_schema(request=PersonWriteSerializer, responses=ProfileListSerializer)
    def patch(self, request, pk):
        person = get_object_or_404(visible_profiles(request.user), pk=pk)
        data = PersonWriteSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        person = _or_400(update_person, request.user, person, data.validated_data)
        return Response(ProfileListSerializer(person).data)

    @extend_schema(responses={204: None})
    def delete(self, request, pk):
        _or_400(remove_person, request.user, get_object_or_404(visible_profiles(request.user), pk=pk))
        return Response(status=204)


class UserPasswordView(APIView):
    """An admin sets a new password for someone who can't get the reset email."""

    permission_classes = [IsAuthenticated, IsAdmin]

    @extend_schema(request=PasswordSerializer, responses={204: None})
    def post(self, request, pk):
        person = get_object_or_404(visible_profiles(request.user), pk=pk)
        if person.role == Profile.Role.ADMIN:
            raise ValidationError({"detail": "Admins change their own password from their profile."})
        data = PasswordSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        _or_400(set_password, person.supabase_user_id, data.validated_data["password"])
        record(request.user, f"Set a new password for {person.full_name}")
        return Response(status=204)


def _teams(user):
    return (
        visible_teams(user)
        .select_related("manager", "organization")
        .annotate(
            people=Count("members", filter=Q(members__removed_at=None), distinct=True),
            task_count=Count("tasks", distinct=True),
        )
        .order_by("name", "pk")
    )


class TeamListView(APIView):
    permission_classes = [IsAuthenticated, IsAdmin]

    @extend_schema(operation_id="teams_list", responses=TeamSerializer(many=True))
    def get(self, request):
        return Response(TeamSerializer(_teams(request.user), many=True).data)

    @extend_schema(request=NewTeamSerializer, responses={201: TeamSerializer})
    def post(self, request):
        data = NewTeamSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        team = create_team(request.user, data.validated_data["name"])
        return Response(TeamSerializer(_teams(request.user).get(pk=team.pk)).data, status=201)


class TeamDetailView(APIView):
    """An admin renames a team, chooses its manager, or deletes it while it's empty."""

    permission_classes = [IsAuthenticated, IsAdmin]

    @extend_schema(request=TeamWriteSerializer, responses=TeamSerializer)
    def patch(self, request, pk):
        team = get_object_or_404(visible_teams(request.user), pk=pk)
        data = TeamWriteSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        _or_400(update_team, request.user, team, data.validated_data)
        return Response(TeamSerializer(_teams(request.user).get(pk=pk)).data)

    @extend_schema(responses={204: None})
    def delete(self, request, pk):
        _or_400(delete_team, request.user, get_object_or_404(visible_teams(request.user), pk=pk))
        return Response(status=204)


class ActivityPagination(PageNumberPagination):
    page_size = 50


class ActivityView(generics.ListAPIView):
    """The activity log, newest first."""

    permission_classes = [IsAuthenticated, IsAdmin]
    serializer_class = AuditEntrySerializer
    pagination_class = ActivityPagination
    filter_backends = []
    queryset = AuditEntry.objects.select_related("actor")
