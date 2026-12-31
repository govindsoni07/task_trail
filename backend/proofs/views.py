from django.core.exceptions import ValidationError as DjangoValidationError
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework import generics
from rest_framework.exceptions import APIException, PermissionDenied, ValidationError
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response

from tasks.scoping import visible_tasks

from .models import Submission
from .serializers import SubmissionSerializer, SubmitProofSerializer
from .services import submit_proof
from .storage import StorageUnavailable, photo_links


class PhotoStorageDown(APIException):
    status_code = 503
    default_detail = "The photos couldn't be saved right now. Try again in a moment."


class SubmissionListView(generics.ListAPIView):
    """A task's attempts, oldest first, and the endpoint a worker hands in proof with."""

    serializer_class = SubmissionSerializer
    parser_classes = [MultiPartParser]
    filter_backends = []

    def get_queryset(self):
        if getattr(self, "swagger_fake_view", False):  # Swagger docs generation, no real user
            return Submission.objects.none()
        submissions = self._task().submissions.select_related("submitted_by")
        return submissions.prefetch_related("photos", "reviews__reviewer")

    def list(self, request, *args, **kwargs):
        return Response(self._to_json(self.get_queryset()))

    def _to_json(self, submissions):
        paths = [photo.storage_path for submission in submissions for photo in submission.photos.all()]
        return SubmissionSerializer(submissions, many=True, context={"photo_links": photo_links(paths)}).data

    def _task(self):
        return get_object_or_404(visible_tasks(self.request.user), pk=self.kwargs["task_id"])

    @extend_schema(
        summary="Hand in photo proof (the assigned worker)",
        description="Send the same client_uuid when retrying: a repeat returns 200 and the attempt already saved.",
        request=SubmitProofSerializer,
        responses={201: SubmissionSerializer, 200: SubmissionSerializer},
    )
    def post(self, request, task_id):
        task = self._task()
        if task.assigned_to_id != request.user.pk:
            raise PermissionDenied("Only the assigned worker can submit proof.")
        data = SubmitProofSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        try:
            submission, created = submit_proof(task, request.user, **data.validated_data)
        except DjangoValidationError as error:
            raise ValidationError(error.messages) from error
        except StorageUnavailable as error:
            raise PhotoStorageDown from error
        return Response(self._to_json([submission])[0], status=201 if created else 200)
