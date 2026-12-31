from django.urls import path

from .views import ReviewView

urlpatterns = [
    path("submissions/<int:submission_id>/review/", ReviewView.as_view(), name="submission-review"),
]
