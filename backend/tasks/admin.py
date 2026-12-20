from django.contrib import admin

from .models import ChecklistItem, Task, TaskDependency


class ChecklistItemInline(admin.TabularInline):
    model = ChecklistItem
    extra = 1
    fields = ("order", "text", "is_done", "done_by", "done_at")


class TaskDependencyInline(admin.TabularInline):
    model = TaskDependency
    fk_name = "task"
    extra = 0
    verbose_name = "prerequisite"
    verbose_name_plural = "prerequisites (must be approved first)"


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ("title", "team", "assigned_to", "reviewer", "priority", "status", "deadline")
    list_filter = ("status", "priority", "team")
    search_fields = ("title", "description")
    inlines = [ChecklistItemInline, TaskDependencyInline]


admin.site.register(TaskDependency)
