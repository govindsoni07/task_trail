from rest_framework.permissions import BasePermission

from .models import Profile

Role = Profile.Role


class RolePermission(BasePermission):
    """Allows the request only if the logged-in user's role is in allowed_roles."""

    allowed_roles = ()
    message = "Your role is not allowed to do this."

    def has_permission(self, request, view):
        return getattr(request.user, "role", None) in self.allowed_roles


class IsAdmin(RolePermission):
    allowed_roles = (Role.ADMIN,)


class IsManager(RolePermission):
    allowed_roles = (Role.MANAGER,)


class IsAdminOrManager(RolePermission):
    allowed_roles = (Role.ADMIN, Role.MANAGER)


class IsSupervisor(RolePermission):
    allowed_roles = (Role.SUPERVISOR,)


class IsWorker(RolePermission):
    allowed_roles = (Role.WORKER,)


class IsStaff(RolePermission):
    """Admin, manager or supervisor: anyone who manages or reviews work."""

    allowed_roles = (Role.ADMIN, Role.MANAGER, Role.SUPERVISOR)
