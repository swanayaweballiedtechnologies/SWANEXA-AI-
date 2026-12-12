"""FacultyOS models for faculty profiles, staff, workload, and leave workflows."""
import uuid
from django.conf import settings
from django.db import models
from apps.academics.models import Department
from apps.tenancy.models import BaseTenantModel


def _qr_badge() -> str:
    return f"FAC-QR-{uuid.uuid4().hex[:10].upper()}"


class FacultyProfile(BaseTenantModel):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="faculty_profiles")
    primary_department = models.ForeignKey(Department, null=True, blank=True, on_delete=models.SET_NULL, related_name="faculty_members")
    employee_code = models.CharField(max_length=40)
    full_name = models.CharField(max_length=255)
    designation = models.CharField(max_length=120, default="Assistant Professor")
    qualification = models.CharField(max_length=255, blank=True, default="")
    specialisation = models.CharField(max_length=255, blank=True, default="")
    email = models.EmailField()
    phone = models.CharField(max_length=40, blank=True, default="")
    weekly_target_hours = models.PositiveIntegerField(default=18)
    max_weekly_hours = models.PositiveIntegerField(default=22)
    qr_badge_code = models.CharField(max_length=120, unique=True, default=_qr_badge)
    status = models.CharField(max_length=24, default="ACTIVE")
    joined_on = models.DateField(null=True, blank=True)

    class Meta:
        db_table = "faculty_profiles"
        unique_together = [("institution", "employee_code")]

    def __str__(self) -> str:
        return f"{self.employee_code} · {self.full_name}"


class StaffProfile(BaseTenantModel):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="staff_profiles")
    department = models.ForeignKey(Department, null=True, blank=True, on_delete=models.SET_NULL, related_name="staff_members")
    staff_code = models.CharField(max_length=40)
    full_name = models.CharField(max_length=255)
    staff_category = models.CharField(max_length=40, default="LAB_TECH")
    designation = models.CharField(max_length=120)
    shift = models.CharField(max_length=32, default="MORNING")
    email = models.EmailField(blank=True, default="")
    status = models.CharField(max_length=24, default="ACTIVE")

    class Meta:
        db_table = "staff_profiles"
        unique_together = [("institution", "staff_code")]


class StaffAttendanceLog(BaseTenantModel):
    faculty = models.ForeignKey(FacultyProfile, null=True, blank=True, on_delete=models.CASCADE, related_name="attendance_logs")
    staff = models.ForeignKey(StaffProfile, null=True, blank=True, on_delete=models.CASCADE, related_name="attendance_logs")
    attendance_date = models.DateField()
    check_in_at = models.DateTimeField(null=True, blank=True)
    check_out_at = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=24, default="PRESENT")

    class Meta:
        db_table = "staff_attendance_logs"


class LeaveRequest(BaseTenantModel):
    applicant_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="leave_requests"
    )
    faculty = models.ForeignKey(FacultyProfile, null=True, blank=True, on_delete=models.SET_NULL, related_name="leave_requests")
    leave_type = models.CharField(max_length=32, default="CASUAL")
    start_date = models.DateField()
    end_date = models.DateField()
    reason = models.TextField()
    workflow_status = models.CharField(max_length=32, default="PENDING_HOD")  # PENDING_HOD, APPROVED_HOD, APPROVED_FINAL, REJECTED
    hod_remarks = models.TextField(blank=True, default="")
    principal_remarks = models.TextField(blank=True, default="")

    class Meta:
        db_table = "leave_requests"
        ordering = ["-created_at"]
