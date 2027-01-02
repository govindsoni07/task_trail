from django.core.exceptions import ValidationError as DjangoValidationError
from drf_spectacular.utils import extend_schema, inline_serializer
from rest_framework import generics
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.serializers import CharField
from rest_framework.views import APIView

from .authentication import NewUserAuthentication
from .models import Profile
from .permissions import IsAdminOrManager, IsStaff
from .registration import make_invite, read_invite, register
from .scoping import visible_profiles
from .serializers import (
    InviteSerializer,
    MeSerializer,
    NewInviteSerializer,
    ProfileListSerializer,
    RegisterSerializer,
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


def _or_400(action, *args, **kwargs):
    """Run a registration step and turn its plain-language errors into a 400."""
    try:
        return action(*args, **kwargs)
    except DjangoValidationError as error:
        raise ValidationError({"detail": error.messages[0]}) from error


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
