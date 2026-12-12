"""Tenant-scoped DRF ViewSets for Academics, Timetable, Calendar, and Certificates."""
from rest_framework import permissions, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import IsFacultyOrAdmin, IsInstitutionAdminOrSuperAdmin, TenantScopedViewSetMixin
from apps.audit_ops.services import record_audit_event
from .models import (
    AcademicCourse,
    AcademicProgramme,
    Batch,
    CalendarEvent,
    CertificateRequest,
    Classroom,
    Department,
    Semester,
    Subject,
    TimetableEntry,
)
from .serializers import (
    AcademicCourseSerializer,
    AcademicProgrammeSerializer,
    BatchSerializer,
    CalendarEventSerializer,
    CertificateRequestSerializer,
    ClassroomSerializer,
    DepartmentSerializer,
    SemesterSerializer,
    SubjectSerializer,
    TimetableEntrySerializer,
)


class _ReadAllWriteAdminMixin(TenantScopedViewSetMixin):
    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [permissions.IsAuthenticated()]
        return [IsInstitutionAdminOrSuperAdmin()]


class DepartmentViewSet(_ReadAllWriteAdminMixin, viewsets.ModelViewSet):
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer
    search_fields = ["code", "name"]


class AcademicProgrammeViewSet(_ReadAllWriteAdminMixin, viewsets.ModelViewSet):
    queryset = AcademicProgramme.objects.all()
    serializer_class = AcademicProgrammeSerializer
    filterset_fields = ["level", "department", "is_active"]


class AcademicCourseViewSet(_ReadAllWriteAdminMixin, viewsets.ModelViewSet):
    queryset = AcademicCourse.objects.all()
    serializer_class = AcademicCourseSerializer
    filterset_fields = ["programme", "is_active"]


class SemesterViewSet(_ReadAllWriteAdminMixin, viewsets.ModelViewSet):
    queryset = Semester.objects.all()
    serializer_class = SemesterSerializer
    filterset_fields = ["academic_year", "is_active"]


class SubjectViewSet(_ReadAllWriteAdminMixin, viewsets.ModelViewSet):
    queryset = Subject.objects.all()
    serializer_class = SubjectSerializer
    filterset_fields = ["department", "semester", "subject_type"]


class BatchViewSet(_ReadAllWriteAdminMixin, viewsets.ModelViewSet):
    queryset = Batch.objects.all()
    serializer_class = BatchSerializer


class ClassroomViewSet(_ReadAllWriteAdminMixin, viewsets.ModelViewSet):
    queryset = Classroom.objects.all()
    serializer_class = ClassroomSerializer
    filterset_fields = ["room_type", "is_available"]


class TimetableEntryViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = TimetableEntry.objects.select_related("batch", "subject", "faculty", "classroom").all()
    serializer_class = TimetableEntrySerializer
    filterset_fields = ["day_of_week", "batch", "faculty", "workflow_status"]

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [permissions.IsAuthenticated()]
        return [IsFacultyOrAdmin()]


class CalendarEventViewSet(_ReadAllWriteAdminMixin, viewsets.ModelViewSet):
    queryset = CalendarEvent.objects.all()
    serializer_class = CalendarEventSerializer
    filterset_fields = ["category", "is_holiday"]


class CertificateRequestViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = CertificateRequest.objects.all()
    serializer_class = CertificateRequestSerializer
    filterset_fields = ["certificate_type", "status"]

    def get_queryset(self):
        qs = super().get_queryset()
        if getattr(self.request.user, "role", "") == "STUDENT":
            return qs.filter(student_user=self.request.user)
        return qs

    def perform_create(self, serializer):
        tenant_id = self.get_active_tenant_id()
        serializer.save(institution_id=tenant_id, student_user=self.request.user)

    @action(detail=True, methods=["post"], permission_classes=[IsInstitutionAdminOrSuperAdmin])
    def issue(self, request, pk=None):
        cert = self.get_object()
        cert.status = "ISSUED"
        cert.save(update_fields=["status", "updated_at"])
        record_audit_event(request, "ACADEMICS", "ISSUE_CERTIFICATE", "CertificateRequest", cert.id)
        return Response(CertificateRequestSerializer(cert).data)
