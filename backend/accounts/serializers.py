from rest_framework import serializers

from .models import Profile, Team
from .scoping import visible_profiles, visible_teams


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


class RegisterSerializer(serializers.Serializer):
    """Send `invite` to join a team, or `workspace` to start a new one."""

    full_name = serializers.CharField(max_length=200)
    workspace = serializers.CharField(max_length=200, required=False, allow_blank=True, default="")
    invite = serializers.CharField(max_length=500, required=False, allow_blank=True, default="")

    def validate(self, data):
        if not data["invite"] and not data["workspace"]:
            raise serializers.ValidationError({"workspace": "Give your workspace a name."})
        return data


class NewInviteSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=[Profile.Role.SUPERVISOR, Profile.Role.WORKER])
    team = serializers.PrimaryKeyRelatedField(queryset=Team.objects.none())
    supervisor = serializers.PrimaryKeyRelatedField(
        queryset=Profile.objects.none(), required=False, allow_null=True, default=None
    )

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if user := self.context.get("user"):
            self.fields["team"].queryset = visible_teams(user)
            self.fields["supervisor"].queryset = visible_profiles(user).filter(
                role=Profile.Role.SUPERVISOR, is_active=True
            )

    def validate(self, data):
        if data["role"] == Profile.Role.SUPERVISOR:
            data["supervisor"] = None
        elif not data["supervisor"] or data["supervisor"].team_id != data["team"].pk:
            raise serializers.ValidationError({"supervisor": "Choose the supervisor who will review their work."})
        return data


class InviteSerializer(serializers.Serializer):
    """What the register page shows to someone who opened an invite link."""

    team = serializers.CharField()
    role = serializers.CharField()
    supervisor = serializers.CharField(allow_null=True)
