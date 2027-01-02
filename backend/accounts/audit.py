from .models import AuditEntry


def record(actor, text):
    """Add a line to the activity log, for example record(admin, "Turned off Amit Kumar")."""
    AuditEntry.objects.create(actor=actor, text=text[:500])
