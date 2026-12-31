from rest_framework import serializers

from .models import Profile, Team


class TeamSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = Team
        fields = ["id", "name"]


class SupervisorSerializer(serializers.ModelSerializer):
    class Meta:
        model = Profile
        fields = ["id", "full_name"]


class MeSerializer(serializers.ModelSerializer):
    team = TeamSummarySerializer(read_only=True)
    supervisor = SupervisorSerializer(read_only=True)

    class Meta:
        model = Profile
        fields = ["id", "full_name", "email", "role", "team", "supervisor"]


class ProfileListSerializer(serializers.ModelSerializer):
    team = TeamSummarySerializer(read_only=True)

    class Meta:
        model = Profile
        fields = ["id", "full_name", "email", "role", "team", "supervisor", "is_active"]
