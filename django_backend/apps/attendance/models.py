"""Attendance sessions with cryptographic rotating QR nonces, scan records, and corrections."""
from datetime import timedelta
import secrets
from django.conf import settings
from django.db import models
from django.utils import timezone
from apps.academics.models import Batch, Classroom, Subject, TimetableEntry
from apps.facultyos.models import FacultyProfile
from apps.tenancy.models import BaseTenantModel


def _new_nonce() -> str:
    return secrets.token_urlsafe(24)


def _default_expiry():
    return timezone.now() + timedelta(seconds=90)


class AttendanceSession(BaseTenantModel):
    timetable_entry = models.ForeignKey(TimetableEntry, null=True, blank=True, on_delete=models.SET_NULL)
    subject = models.ForeignKey(Subject, null=True, blank=True, on_delete=models.SET_NULL, related_name="attendance_sessions")
    batch = models.ForeignKey(Batch, null=True, blank=True, on_delete=models.SET_NULL, related_name="attendance_sessions")
    faculty = models.ForeignKey(FacultyProfile, null=True, blank=True, on_delete=models.SET_NULL, related_name="attendance_sessions")
    classroom = models.ForeignKey(Classroom, null=True, blank=True, on_delete=models.SET_NULL)
    session_date = models.DateField(default=timezone.localdate)
    active_qr_nonce = models.CharField(max_length=128, default=_new_nonce)
    nonce_expires_at = models.DateTimeField(default=_default_expiry)
    status = models.CharField(max_length=24, default="OPEN")  # OPEN, CLOSED, LOCKED

    class Meta:
        db_table = "attendance_sessions"
        ordering = ["-created_at"]

    def rotate_nonce(self, ttl_seconds: int = 90) -> str:
        self.active_qr_nonce = _new_nonce()
        self.nonce_expires_at = timezone.now() + timedelta(seconds=ttl_seconds)
        self.save(update_fields=["active_qr_nonce", "nonce_expires_at", "updated_at"])
        return self.active_qr_nonce


class AttendanceRecord(BaseTenantModel):
    session = models.ForeignKey(AttendanceSession, on_delete=models.CASCADE, related_name="records")
    student_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE, related_name="attendance_records"
    )
    student_identifier = models.CharField(max_length=80)
    status = models.CharField(max_length=24, default="PRESENT")  # PRESENT, ABSENT, LATE, OD
    scan_method = models.CharField(max_length=24, default="QR_SCAN")
    verified_nonce = models.CharField(max_length=128, blank=True, default="")
    marked_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "attendance_records"
        unique_together = [("session", "student_identifier")]


class AttendanceCorrectionRequest(BaseTenantModel):
    record = models.ForeignKey(AttendanceRecord, on_delete=models.CASCADE, related_name="corrections")
    requested_by_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="requested_corrections"
    )
    requested_status = models.CharField(max_length=24)
    reason = models.TextField()
    approval_status = models.CharField(max_length=24, default="PENDING")
    reviewed_by_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="reviewed_corrections"
    )

    class Meta:
        db_table = "attendance_corrections"
        ordering = ["-created_at"]
