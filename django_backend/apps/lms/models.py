"""LMS Course, Syllabus, Assignment, Submission, and Grading models."""
from django.conf import settings
from django.db import models
from apps.academics.models import Subject
from apps.tenancy.models import BaseTenantModel


class LmsCourse(BaseTenantModel):
    subject = models.ForeignKey(Subject, null=True, blank=True, on_delete=models.SET_NULL, related_name="lms_courses")
    code = models.CharField(max_length=40)
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, default="")
    instructor_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="instructed_lms_courses"
    )
    syllabus_summary = models.TextField(blank=True, default="")
    workflow_status = models.CharField(max_length=24, default="PUBLISHED")

    class Meta:
        db_table = "lms_courses"


class LmsAssignment(BaseTenantModel):
    lms_course = models.ForeignKey(LmsCourse, on_delete=models.CASCADE, related_name="assignments")
    title = models.CharField(max_length=255)
    instructions = models.TextField()
    max_score = models.DecimalField(max_digits=6, decimal_places=2, default=100)
    due_at = models.DateTimeField()

    class Meta:
        db_table = "lms_assignments"
        ordering = ["due_at"]


class LmsSubmission(BaseTenantModel):
    assignment = models.ForeignKey(LmsAssignment, on_delete=models.CASCADE, related_name="submissions")
    student_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.CASCADE, related_name="lms_submissions"
    )
    submission_text = models.TextField(blank=True, default="")
    attachment_url = models.URLField(max_length=500, blank=True, default="")
    score = models.DecimalField(max_digits=6, decimal_places=2, null=True, blank=True)
    feedback = models.TextField(blank=True, default="")
    submitted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "lms_submissions"
        unique_together = [("assignment", "student_user")]
