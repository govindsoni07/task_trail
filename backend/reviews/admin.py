from django.contrib import admin

from .models import Review


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ("submission", "stage", "decision", "reviewer", "created_at")
    list_filter = ("stage", "decision")
