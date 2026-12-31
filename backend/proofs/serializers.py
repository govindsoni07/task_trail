import math

from rest_framework import serializers

from reviews.serializers import ReviewSerializer
from tasks.serializers import PersonSerializer

from .models import Photo, Submission

MAX_PHOTOS = 5
MAX_PHOTO_MB = 5


class PhotoSerializer(serializers.ModelSerializer):
    # The view passes in "photo_links", so one request to Supabase covers every photo.
    url = serializers.SerializerMethodField(
        help_text="Private link to the photo, works for 1 hour. Null if the photo can't be loaded right now."
    )

    class Meta:
        model = Photo
        fields = ["id", "url", "captured_at", "gps_lat", "gps_lng", "gps_accuracy_m", "device_info"]

    def get_url(self, photo) -> str | None:
        return self.context["photo_links"].get(photo.storage_path)


class SubmissionSerializer(serializers.ModelSerializer):
    submitted_by = PersonSerializer(read_only=True)
    photos = PhotoSerializer(many=True, read_only=True)
    reviews = ReviewSerializer(many=True, read_only=True)

    class Meta:
        model = Submission
        fields = [
            "id",
            "attempt_no",
            "status",
            "remarks",
            "submitted_at",
            "client_uuid",
            "submitted_by",
            "photos",
            "reviews",
        ]


class PhotoUploadSerializer(PhotoSerializer):
    image = serializers.ImageField(help_text=f"JPEG, up to {MAX_PHOTO_MB} MB.")

    class Meta(PhotoSerializer.Meta):
        fields = ["image", "captured_at", "gps_lat", "gps_lng", "gps_accuracy_m", "device_info"]

    def validate_image(self, file):
        if file.size > MAX_PHOTO_MB * 1024 * 1024:
            raise serializers.ValidationError(f"Each photo can be up to {MAX_PHOTO_MB} MB.")
        if file.image.format != "JPEG":
            raise serializers.ValidationError("Photos must be JPEG.")
        file.seek(0)  # checking the image moved the read position
        return file

    def validate(self, data):
        # Comparing this way round also refuses "nan", which is never between two numbers.
        if not (-90 <= data["gps_lat"] <= 90 and -180 <= data["gps_lng"] <= 180):
            raise serializers.ValidationError("The GPS location isn't valid.")
        if not 0 <= data["gps_accuracy_m"] < math.inf:
            raise serializers.ValidationError("The GPS accuracy isn't valid.")
        return data


class SubmitProofSerializer(serializers.Serializer):
    """Sent as multipart/form-data, with fields named photos[0]image, photos[0]captured_at and so on."""

    client_uuid = serializers.UUIDField()
    remarks = serializers.CharField(required=False, allow_blank=True, default="", max_length=2000)
    photos = PhotoUploadSerializer(many=True, allow_empty=False, max_length=MAX_PHOTOS)
