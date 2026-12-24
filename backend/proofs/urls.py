from django.urls import path

from .views import SubmissionListView

urlpatterns = [
    path("tasks/<int:task_id>/submissions/", SubmissionListView.as_view(), name="task-submissions"),
]
