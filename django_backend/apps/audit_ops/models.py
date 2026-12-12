"""Immutable security audit logs and PostgreSQL backup manifest records."""
import uuid
from django.conf import settings
from django.db import models


def _gen_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12]}"


class AuditLog(models.Model):
    id = models.CharField(primary_key=True, max_length=80, default=lambda: _gen_id("aud"))
    institution = models.ForeignKey(
        "tenancy.Institution", on_delete=models.SET_NULL, null=True, blank=True, related_name="audit_logs"
    )
    actor_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="audit_events"
    )
    actor_name = models.CharField(max_length=255)
    actor_role = models.CharField(max_length=40)
    module_name = models.CharField(max_length=64, db_index=True)
    action = models.CharField(max_length=120, db_index=True)
    entity_type = models.CharField(max_length=80, blank=True, default="")
    entity_id = models.CharField(max_length=80, blank=True, default="")
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    details = models.TextField(blank=True, default="")
    metadata_json = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        db_table = "audit_logs"
        ordering = ["-created_at"]

    def __str__(self) -> str:
        return f"[{self.module_name}] {self.action} by {self.actor_name}"


class DatabaseBackupRecord(models.Model):
    id = models.CharField(primary_key=True, max_length=80, default=lambda: _gen_id("bak"))
    institution = models.ForeignKey(
        "tenancy.Institution", on_delete=models.SET_NULL, null=True, blank=True, related_name="backups"
    )
    backup_filename = models.CharField(max_length=255)
    storage_uri = models.TextField(blank=True, default="")
    size_bytes = models.BigIntegerField(default=0)
    checksum_sha256 = models.CharField(max_length=128, blank=True, default="")
    status = models.CharField(max_length=32, default="COMPLETED")
    triggered_by = models.CharField(max_length=150, default="SYSTEM_CELERY")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "database_backups"
        ordering = ["-created_at"]
