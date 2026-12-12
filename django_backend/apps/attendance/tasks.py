"""Celery tasks for QR session maintenance and expiry cleanup."""
from celery import shared_task
from django.utils import timezone
from .models import AttendanceSession


@shared_task(name="apps.attendance.tasks.purge_expired_qr_tokens")
def purge_expired_qr_tokens() -> int:
    """Closes open sessions whose QR windows expired more than 4 hours ago."""
    cutoff = timezone.now() - timezone.timedelta(hours=4)
    updated = AttendanceSession.objects.filter(status="OPEN", nonce_expires_at__lt=cutoff).update(status="CLOSED")
    return updated
