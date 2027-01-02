from rest_framework import serializers

from .models import AuditEntry, Profile, Team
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
    role = serializers.ChoiceField(choices=[Profile.Role.MANAGER, Profile.Role.SUPERVISOR, Profile.Role.WORKER])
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

    def validate_role(self, role):
        if role == Profile.Role.MANAGER and self.context["user"].role != Profile.Role.ADMIN:
            raise serializers.ValidationError("Only an admin can invite managers.")
        return role

    def validate(self, data):
        if data["role"] != Profile.Role.WORKER:
            data["supervisor"] = None
        elif not data["supervisor"] or data["supervisor"].team_id != data["team"].pk:
            raise serializers.ValidationError({"supervisor": "Choose the supervisor who will review their work."})
        return data


class InviteSerializer(serializers.Serializer):
    """What the register page shows to someone who opened an invite link."""

    team = serializers.CharField()
    role = serializers.CharField()
    supervisor = serializers.CharField(allow_null=True)


class PersonWriteSerializer(serializers.Serializer):
    """An admin's changes to one person. Send only what changes. people.py checks that they fit together."""

    full_name = serializers.CharField(max_length=200, required=False)
    role = serializers.ChoiceField(choices=Profile.Role.choices, required=False)
    team = serializers.PrimaryKeyRelatedField(queryset=Team.objects.all(), required=False, allow_null=True)
    supervisor = serializers.PrimaryKeyRelatedField(
        queryset=Profile.objects.filter(role=Profile.Role.SUPERVISOR, is_active=True), required=False, allow_null=True
    )
    is_active = serializers.BooleanField(required=False)


class PasswordSerializer(serializers.Serializer):
    password = serializers.CharField(min_length=8, max_length=72, trim_whitespace=False, write_only=True)


class TeamSerializer(serializers.ModelSerializer):
    manager = SupervisorSerializer(read_only=True)
    people = serializers.IntegerField(read_only=True)
    tasks = serializers.IntegerField(read_only=True, source="task_count")

    class Meta:
        model = Team
        fields = ["id", "name", "manager", "people", "tasks"]


class TeamWriteSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200, required=False)
    manager = serializers.PrimaryKeyRelatedField(queryset=Profile.objects.all(), required=False)


class NewTeamSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=200)


class AuditEntrySerializer(serializers.ModelSerializer):
    actor = SupervisorSerializer(read_only=True)

    class Meta:
        model = AuditEntry
        fields = ["id", "actor", "text", "created_at"]
