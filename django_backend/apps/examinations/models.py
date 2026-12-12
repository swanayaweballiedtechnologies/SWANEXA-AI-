"""Examination Control, Centre Portal, Seat Allocation, Hall Tickets, and Marks models."""
import uuid
from django.conf import settings
from django.db import models
from apps.academics.models import Subject
from apps.tenancy.models import BaseTenantModel


def _ticket_code() -> str:
    return f"HT-{uuid.uuid4().hex[:10].upper()}"


class ExaminationCentre(BaseTenantModel):
    centre_code = models.CharField(max_length=32)
    name = models.CharField(max_length=255)
    city = models.CharField(max_length=120, blank=True, default="")
    controller_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="controlled_centres"
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "examination_centres"
        unique_together = [("institution", "centre_code")]


class ExaminationSession(BaseTenantModel):
    centre = models.ForeignKey(ExaminationCentre, null=True, blank=True, on_delete=models.SET_NULL, related_name="sessions")
    subject = models.ForeignKey(Subject, null=True, blank=True, on_delete=models.SET_NULL, related_name="exam_sessions")
    exam_code = models.CharField(max_length=64)
    title = models.CharField(max_length=255)
    exam_date = models.DateField()
    session_slot = models.CharField(max_length=24, default="FN")
    start_time = models.TimeField(default="09:30:00")
    end_time = models.TimeField(default="12:30:00")
    status = models.CharField(max_length=24, default="SCHEDULED")

    class Meta:
        db_table = "examination_sessions"
        ordering = ["exam_date", "start_time"]


class ExaminationRoom(BaseTenantModel):
    centre = models.ForeignKey(ExaminationCentre, on_delete=models.CASCADE, related_name="rooms")
    room_code = models.CharField(max_length=40)
    name = models.CharField(max_length=120)
    rows_count = models.PositiveIntegerField(default=5)
    cols_count = models.PositiveIntegerField(default=6)
    invigilator_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="invigilated_rooms"
    )

    class Meta:
        db_table = "examination_rooms"


class SeatAllocation(BaseTenantModel):
    exam_session = models.ForeignKey(ExaminationSession, on_delete=models.CASCADE, related_name="seat_allocations")
    room = models.ForeignKey(ExaminationRoom, on_delete=models.CASCADE, related_name="seat_allocations")
    student_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="seat_allocations"
    )
    register_number = models.CharField(max_length=64)
    student_name = models.CharField(max_length=255)
    seat_number = models.CharField(max_length=24)
    row_index = models.PositiveIntegerField()
    col_index = models.PositiveIntegerField()
    hall_ticket_code = models.CharField(max_length=120, unique=True, default=_ticket_code)
    qr_verified = models.BooleanField(default=False)
    verified_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        db_table = "seat_allocations"
        unique_together = [("exam_session", "room", "seat_number")]


class MarksEntry(BaseTenantModel):
    exam_session = models.ForeignKey(ExaminationSession, null=True, blank=True, on_delete=models.SET_NULL, related_name="marks")
    student_identifier = models.CharField(max_length=64)
    subject_code = models.CharField(max_length=32)
    internal_marks = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    external_marks = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    total_marks = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    grade_letter = models.CharField(max_length=8, blank=True, default="")
    workflow_status = models.CharField(max_length=24, default="DRAFT")

    class Meta:
        db_table = "marks_entries"

    def save(self, *args, **kwargs):
        self.total_marks = self.internal_marks + self.external_marks
        super().save(*args, **kwargs)


class RevaluationRequest(BaseTenantModel):
    marks_entry = models.ForeignKey(MarksEntry, on_delete=models.CASCADE, related_name="revaluation_requests")
    student_user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL)
    reason = models.TextField()
    status = models.CharField(max_length=24, default="PENDING")
    updated_marks = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)

    class Meta:
        db_table = "revaluation_requests"
