from rest_framework import serializers

from tasks.serializers import PersonSerializer

from .models import Review


class ReviewSerializer(serializers.ModelSerializer):
    reviewer = PersonSerializer(read_only=True)

    class Meta:
        model = Review
        fields = ["id", "stage", "decision", "reason", "reviewer", "created_at"]


class ReviewWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Review
        fields = ["decision", "reason"]

    def validate(self, data):
        if data["decision"] == Review.Decision.REJECTED and not data.get("reason"):
            raise serializers.ValidationError({"reason": "Tell the worker why it was rejected."})
        return data
