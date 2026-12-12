"""Custom SwanexaUser model preserving all 21 RBAC roles and multi-institution isolation."""
from django.contrib.auth.models import AbstractUser
from django.db import models


class UserRole(models.TextChoices):
    SUPER_ADMIN = "SUPER_ADMIN", "Super Admin"
    MD = "MD", "Managing Director"
    PRINCIPAL = "PRINCIPAL", "Principal / Director"
    HOD = "HOD", "Head of Department"
    ADMIN = "ADMIN", "Institution Admin"
    ACADEMIC_ADMIN = "ACADEMIC_ADMIN", "Academic Admin"
    EXAM_CONTROLLER = "EXAM_CONTROLLER", "Examination Controller"
    COURSE_DIRECTOR = "COURSE_DIRECTOR", "Course Director"
    INSTRUCTOR = "INSTRUCTOR", "Instructor / Faculty"
    TRAINER = "TRAINER", "Trainer"
    TUTOR = "TUTOR", "Tutor"
    EVENT_COORDINATOR = "EVENT_COORDINATOR", "Event Coordinator"
    OFFICE_STAFF = "OFFICE_STAFF", "Non-Teaching / Office Staff"
    STUDENT = "STUDENT", "Student"
    ALUMNI = "ALUMNI", "Alumni"
    REVIEWER = "REVIEWER", "Reviewer"
    FINANCE = "FINANCE", "Finance Officer"
    COUNSELLOR = "COUNSELLOR", "Counsellor"
    CAREER = "CAREER", "Career & Placement Officer"
    EMPLOYER = "EMPLOYER", "Employer Partner"
    PARENT = "PARENT", "Parent / Guardian"


class SwanexaUser(AbstractUser):
    """Multi-tenant RBAC user model preserving legacy PocketBase / Express auth identifiers."""

    legacy_id = models.CharField(max_length=80, unique=True, null=True, blank=True)
    full_name = models.CharField(max_length=255, blank=True, default="")
    role = models.CharField(max_length=40, choices=UserRole.choices, default=UserRole.STUDENT, db_index=True)
    institution = models.ForeignKey(
        "tenancy.Institution",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="users",
    )
    campus = models.ForeignKey(
        "tenancy.Campus",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="users",
    )
    department_code = models.CharField(max_length=40, blank=True, default="")
    employee_or_student_id = models.CharField(max_length=64, blank=True, default="")
    phone = models.CharField(max_length=40, blank=True, default="")
    whatsapp_phone = models.CharField(max_length=40, blank=True, default="")
    preferred_course_id = models.CharField(max_length=80, blank=True, default="")
    is_demo = models.BooleanField(default=False)
    email_verified = models.BooleanField(default=False)
    status = models.CharField(max_length=24, default="ACTIVE")

    class Meta:
        db_table = "swanexa_users"
        indexes = [models.Index(fields=["institution", "role"])]

    def __str__(self) -> str:
        label = self.full_name or self.username
        return f"{label} [{self.role}]"
