"""Celery tasks for automated backups and audit log maintenance."""
from datetime import datetime, timezone
import hashlib
from celery import shared_task
from .models import DatabaseBackupRecord


@shared_task(name="apps.audit_ops.tasks.run_scheduled_backup_manifest")
def run_scheduled_backup_manifest(institution_id: str | None = None, triggered_by: str = "CELERY_BEAT") -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    filename = f"swanexa_pg_backup_{institution_id or 'platform'}_{stamp}.sql.gz"
    checksum = hashlib.sha256(filename.encode("utf-8")).hexdigest()
    record = DatabaseBackupRecord.objects.create(
        institution_id=institution_id,
        backup_filename=filename,
        storage_uri=f"s3://swanexa-backups/{filename}",
        size_bytes=0,
        checksum_sha256=checksum,
        status="SCHEDULED_MANIFEST_READY",
        triggered_by=triggered_by,
    )
    return record.id
