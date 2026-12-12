"""Celery configuration for async PDF generation, QR notifications, analytics, and backups."""
import os
from celery import Celery
from celery.schedules import crontab

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "swanexa_core.settings.development")

app = Celery("swanexa_core")
app.config_from_object("django.conf:settings", namespace="CELERY")
app.autodiscover_tasks()

app.conf.beat_schedule = {
    "nightly-postgresql-audit-backup": {
        "task": "apps.audit_ops.tasks.run_scheduled_backup_manifest",
        "schedule": crontab(hour=2, minute=0),
    },
    "daily-fee-overdue-reconciliation": {
        "task": "apps.fees.tasks.reconcile_overdue_invoices",
        "schedule": crontab(hour=1, minute=15),
    },
    "hourly-qr-nonce-cleanup": {
        "task": "apps.attendance.tasks.purge_expired_qr_tokens",
        "schedule": crontab(minute=5),
    },
    "daily-ai-institutional-kpi-digest": {
        "task": "apps.ai_analytics.tasks.refresh_institutional_kpi_snapshots",
        "schedule": crontab(hour=3, minute=30),
    },
}
