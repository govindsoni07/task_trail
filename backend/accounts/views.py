from drf_spectacular.utils import extend_schema
from rest_framework import generics
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Profile
from .permissions import IsStaff
from .scoping import visible_profiles
from .serializers import MeSerializer, ProfileListSerializer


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
