from django.urls import path

from .views import InviteDetailView, InviteView, MeView, RegisterView, UserListView

urlpatterns = [
    path("me/", MeView.as_view(), name="me"),
    path("users/", UserListView.as_view(), name="user-list"),
    path("register/", RegisterView.as_view(), name="register"),
    path("invites/", InviteView.as_view(), name="invite-create"),
    path("invites/<str:code>/", InviteDetailView.as_view(), name="invite-detail"),
]
