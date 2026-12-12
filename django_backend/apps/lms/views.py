"""Serializers and ViewSets for LMS Courses, Assignments, and Assessments."""
from rest_framework import permissions, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework import serializers

from apps.accounts.permissions import IsFacultyOrAdmin, TenantScopedViewSetMixin
from apps.audit_ops.services import record_audit_event
from .models import LmsAssignment, LmsCourse, LmsSubmission


class LmsCourseSerializer(serializers.ModelSerializer):
    class Meta:
        model = LmsCourse
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class LmsAssignmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = LmsAssignment
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class LmsSubmissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = LmsSubmission
        fields = "__all__"
        read_only_fields = ["id", "institution", "student_user", "submitted_at", "created_at", "updated_at"]


class LmsCourseViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = LmsCourse.objects.all()
    serializer_class = LmsCourseSerializer
    filterset_fields = ["workflow_status", "subject"]

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [permissions.IsAuthenticated()]
        return [IsFacultyOrAdmin()]


class LmsAssignmentViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = LmsAssignment.objects.select_related("lms_course").all()
    serializer_class = LmsAssignmentSerializer
    filterset_fields = ["lms_course"]

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [permissions.IsAuthenticated()]
        return [IsFacultyOrAdmin()]


class LmsSubmissionViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = LmsSubmission.objects.select_related("assignment", "student_user").all()
    serializer_class = LmsSubmissionSerializer
    filterset_fields = ["assignment"]

    def get_queryset(self):
        qs = super().get_queryset()
        if getattr(self.request.user, "role", "") == "STUDENT":
            return qs.filter(student_user=self.request.user)
        return qs

    def perform_create(self, serializer):
        serializer.save(institution_id=self.get_active_tenant_id(), student_user=self.request.user)

    @action(detail=True, methods=["post"], permission_classes=[IsFacultyOrAdmin])
    def grade(self, request, pk=None):
        sub = self.get_object()
        sub.score = request.data.get("score")
        sub.feedback = request.data.get("feedback", "")
        sub.save(update_fields=["score", "feedback", "updated_at"])
        record_audit_event(request, "LMS", "GRADE_SUBMISSION", "LmsSubmission", sub.id)
        return Response(LmsSubmissionSerializer(sub).data)
