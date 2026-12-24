from django.contrib import admin

from .models import Photo, Submission


class PhotoInline(admin.TabularInline):
    model = Photo
    extra = 0


@admin.register(Submission)
class SubmissionAdmin(admin.ModelAdmin):
    list_display = ("task", "attempt_no", "submitted_by", "status", "submitted_at")
    list_filter = ("status",)
    search_fields = ("task__title",)
    inlines = [PhotoInline]
