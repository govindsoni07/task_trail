from django.urls import path

from .views import (
    ActivityView,
    InviteDetailView,
    InviteView,
    MeView,
    RegisterView,
    TeamDetailView,
    TeamListView,
    UserDetailView,
    UserListView,
    UserPasswordView,
)

urlpatterns = [
    path("me/", MeView.as_view(), name="me"),
    path("users/", UserListView.as_view(), name="user-list"),
    path("users/<int:pk>/", UserDetailView.as_view(), name="user-detail"),
    path("users/<int:pk>/password/", UserPasswordView.as_view(), name="user-password"),
    path("teams/", TeamListView.as_view(), name="team-list"),
    path("teams/<int:pk>/", TeamDetailView.as_view(), name="team-detail"),
    path("activity/", ActivityView.as_view(), name="activity"),
    path("register/", RegisterView.as_view(), name="register"),
    path("invites/", InviteView.as_view(), name="invite-create"),
    path("invites/<str:code>/", InviteDetailView.as_view(), name="invite-detail"),
]
