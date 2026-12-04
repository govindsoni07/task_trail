from django.contrib import admin

from .models import Organization, Profile, Team

admin.site.register(Organization)
admin.site.register(Team)


@admin.register(Profile)
class ProfileAdmin(admin.ModelAdmin):
    list_display = ("full_name", "email", "role", "team", "is_active")
    list_filter = ("role", "team", "is_active")
    search_fields = ("full_name", "email")