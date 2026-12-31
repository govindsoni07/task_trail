from django.core.exceptions import ValidationError as DjangoValidationError
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import extend_schema
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from proofs.models import Submission
from tasks.scoping import visible_tasks

from .serializers import ReviewSerializer, ReviewWriteSerializer
from .services import review_submission


class ReviewView(APIView):
    @extend_schema(
        summary="Approve or reject photo proof (the task's supervisor)",
        description="Rejecting needs a reason. Only the latest attempt can be reviewed, and only once.",
        request=ReviewWriteSerializer,
        responses={201: ReviewSerializer},
    )
    def post(self, request, submission_id):
        submission = get_object_or_404(
            Submission.objects.filter(task__in=visible_tasks(request.user)), pk=submission_id
        )
        data = ReviewWriteSerializer(data=request.data)
        data.is_valid(raise_exception=True)
        try:
            review = review_submission(submission, request.user, **data.validated_data)
        except DjangoValidationError as error:
            raise ValidationError(error.messages) from error
        return Response(ReviewSerializer(review).data, status=201)
