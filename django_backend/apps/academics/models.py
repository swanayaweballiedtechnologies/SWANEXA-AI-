"""Department, Programme, Course, Semester, Timetable, Calendar, and Certificate models."""
import uuid
from django.conf import settings
from django.db import models
from apps.tenancy.models import BaseTenantModel, Campus


def _short_code(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8].upper()}"


class Department(BaseTenantModel):
    campus = models.ForeignKey(Campus, null=True, blank=True, on_delete=models.SET_NULL, related_name="departments")
    code = models.CharField(max_length=32)
    name = models.CharField(max_length=255)
    short_name = models.CharField(max_length=64, blank=True, default="")
    hod_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="hod_departments"
    )
    office_location = models.CharField(max_length=255, blank=True, default="")
    email = models.EmailField(blank=True, default="")
    status = models.CharField(max_length=24, default="ACTIVE")

    class Meta:
        db_table = "departments"
        unique_together = [("institution", "code")]

    def __str__(self) -> str:
        return f"{self.code} - {self.name}"


class AcademicProgramme(BaseTenantModel):
    department = models.ForeignKey(Department, null=True, blank=True, on_delete=models.SET_NULL, related_name="programmes")
    code = models.CharField(max_length=32)
    name = models.CharField(max_length=255)
    level = models.CharField(max_length=24, default="UG")
    duration_semesters = models.PositiveIntegerField(default=6)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "academic_programmes"
        unique_together = [("institution", "code")]


class AcademicCourse(BaseTenantModel):
    programme = models.ForeignKey(AcademicProgramme, null=True, blank=True, on_delete=models.SET_NULL, related_name="courses")
    code = models.CharField(max_length=32)
    title = models.CharField(max_length=255)
    credits = models.PositiveIntegerField(default=4)
    total_semesters = models.PositiveIntegerField(default=6)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "academic_courses"
        unique_together = [("institution", "code")]


class Semester(BaseTenantModel):
    course = models.ForeignKey(AcademicCourse, null=True, blank=True, on_delete=models.CASCADE, related_name="semesters")
    semester_number = models.PositiveIntegerField(default=1)
    label = models.CharField(max_length=64)
    academic_year = models.CharField(max_length=24)
    start_date = models.DateField(null=True, blank=True)
    end_date = models.DateField(null=True, blank=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "semesters"


class Subject(BaseTenantModel):
    department = models.ForeignKey(Department, null=True, blank=True, on_delete=models.SET_NULL, related_name="subjects")
    semester = models.ForeignKey(Semester, null=True, blank=True, on_delete=models.SET_NULL, related_name="subjects")
    code = models.CharField(max_length=32)
    title = models.CharField(max_length=255)
    subject_type = models.CharField(max_length=24, default="THEORY")
    weekly_hours = models.PositiveIntegerField(default=4)
    credits = models.DecimalField(max_digits=4, decimal_places=1, default=4.0)

    class Meta:
        db_table = "subjects"
        unique_together = [("institution", "code")]


class Batch(BaseTenantModel):
    course = models.ForeignKey(AcademicCourse, null=True, blank=True, on_delete=models.SET_NULL, related_name="batches")
    semester = models.ForeignKey(Semester, null=True, blank=True, on_delete=models.SET_NULL, related_name="batches")
    code = models.CharField(max_length=40)
    name = models.CharField(max_length=120)
    student_count = models.PositiveIntegerField(default=0)
    shift = models.CharField(max_length=24, default="MORNING")

    class Meta:
        db_table = "batches"
        unique_together = [("institution", "code")]


class Classroom(BaseTenantModel):
    campus = models.ForeignKey(Campus, null=True, blank=True, on_delete=models.SET_NULL, related_name="classrooms")
    department = models.ForeignKey(Department, null=True, blank=True, on_delete=models.SET_NULL, related_name="classrooms")
    room_code = models.CharField(max_length=40)
    name = models.CharField(max_length=120)
    building = models.CharField(max_length=120, blank=True, default="")
    floor_number = models.CharField(max_length=32, blank=True, default="1")
    room_type = models.CharField(max_length=32, default="LECTURE_HALL")
    capacity = models.PositiveIntegerField(default=60)
    is_available = models.BooleanField(default=True)

    class Meta:
        db_table = "classrooms"
        unique_together = [("institution", "room_code")]


class TimetableEntry(BaseTenantModel):
    semester = models.ForeignKey(Semester, null=True, blank=True, on_delete=models.SET_NULL, related_name="timetable_entries")
    batch = models.ForeignKey(Batch, on_delete=models.CASCADE, related_name="timetable_entries")
    subject = models.ForeignKey(Subject, on_delete=models.CASCADE, related_name="timetable_entries")
    faculty = models.ForeignKey("facultyos.FacultyProfile", on_delete=models.CASCADE, related_name="timetable_entries")
    classroom = models.ForeignKey(Classroom, null=True, blank=True, on_delete=models.SET_NULL, related_name="timetable_entries")
    day_of_week = models.CharField(max_length=16)  # MONDAY..SATURDAY
    period_number = models.PositiveIntegerField()
    start_time = models.TimeField()
    end_time = models.TimeField()
    workflow_status = models.CharField(max_length=24, default="PUBLISHED")

    class Meta:
        db_table = "timetable_entries"
        indexes = [models.Index(fields=["institution", "day_of_week", "period_number"])]


class CalendarEvent(BaseTenantModel):
    title = models.CharField(max_length=255)
    event_date = models.DateField()
    category = models.CharField(max_length=40, default="ACADEMIC")
    description = models.TextField(blank=True, default="")
    is_holiday = models.BooleanField(default=False)

    class Meta:
        db_table = "academic_calendar_events"
        ordering = ["event_date"]


class CertificateRequest(BaseTenantModel):
    student_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="certificate_requests"
    )
    certificate_type = models.CharField(max_length=64, default="BONAFIDE")
    purpose = models.TextField()
    status = models.CharField(max_length=32, default="SUBMITTED")
    verification_code = models.CharField(max_length=80, unique=True, default=lambda: _short_code("CERT"))

    class Meta:
        db_table = "certificate_requests"
        ordering = ["-created_at"]
