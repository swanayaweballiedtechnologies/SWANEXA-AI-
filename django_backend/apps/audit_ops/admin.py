"""Django Admin registration for security audit logs and database backups."""
from django.contrib import admin
from .models import AuditLog, DatabaseBackupRecord


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ("created_at", "module_name", "action", "actor_name", "actor_role", "institution")
    list_filter = ("module_name", "actor_role", "institution")
    search_fields = ("actor_name", "action", "details", "entity_id")
    readonly_fields = [f.name for f in AuditLog._meta.fields]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(DatabaseBackupRecord)
class DatabaseBackupRecordAdmin(admin.ModelAdmin):
    list_display = ("backup_filename", "institution", "status", "triggered_by", "created_at")
    list_filter = ("status", "institution")
    search_fields = ("backup_filename", "checksum_sha256")
