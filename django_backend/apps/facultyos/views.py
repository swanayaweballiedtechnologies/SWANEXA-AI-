"""Tenant-scoped DRF ViewSets for FacultyOS directories, workload, and leave workflows."""
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import IsFacultyOrAdmin, IsInstitutionAdminOrSuperAdmin, TenantScopedViewSetMixin
from apps.audit_ops.services import record_audit_event
from .models import FacultyProfile, LeaveRequest, StaffAttendanceLog, StaffProfile
from .serializers import (
    FacultyProfileSerializer,
    LeaveRequestSerializer,
    StaffAttendanceLogSerializer,
    StaffProfileSerializer,
)


class FacultyProfileViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = FacultyProfile.objects.select_related("primary_department").all()
    serializer_class = FacultyProfileSerializer
    filterset_fields = ["primary_department", "status", "designation"]
    search_fields = ["full_name", "employee_code", "email", "specialisation"]

    def get_permissions(self):
        if self.action in ["list", "retrieve", "workload_summary"]:
            return [permissions.IsAuthenticated()]
        return [IsInstitutionAdminOrSuperAdmin()]

    @action(detail=True, methods=["get"])
    def workload_summary(self, request, pk=None):
        faculty = self.get_object()
        assigned_slots = faculty.timetable_entries.count()
        return Response(
            {
                "faculty_id": faculty.id,
                "full_name": faculty.full_name,
                "assigned_weekly_hours": assigned_slots,
                "weekly_target_hours": faculty.weekly_target_hours,
                "max_weekly_hours": faculty.max_weekly_hours,
                "utilization_percent": round((assigned_slots / max(faculty.weekly_target_hours, 1)) * 100, 1),
            }
        )


class StaffProfileViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = StaffProfile.objects.select_related("department").all()
    serializer_class = StaffProfileSerializer
    filterset_fields = ["department", "staff_category", "status"]
    search_fields = ["full_name", "staff_code", "designation"]

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [permissions.IsAuthenticated()]
        return [IsInstitutionAdminOrSuperAdmin()]


class StaffAttendanceLogViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = StaffAttendanceLog.objects.all()
    serializer_class = StaffAttendanceLogSerializer
    permission_classes = [IsFacultyOrAdmin]

    @action(detail=False, methods=["post"], url_path="check-in")
    def check_in(self, request):
        tenant_id = self.get_active_tenant_id()
        today = timezone.localdate()
        faculty = FacultyProfile.objects.filter(institution_id=tenant_id, user=request.user).first()
        log, _ = StaffAttendanceLog.objects.get_or_create(
            institution_id=tenant_id,
            faculty=faculty,
            attendance_date=today,
            defaults={"check_in_at": timezone.now(), "status": "PRESENT"},
        )
        return Response(StaffAttendanceLogSerializer(log).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["post"], url_path="check-out")
    def check_out(self, request):
        tenant_id = self.get_active_tenant_id()
        today = timezone.localdate()
        log = StaffAttendanceLog.objects.filter(
            institution_id=tenant_id, faculty__user=request.user, attendance_date=today
        ).first()
        if not log:
            return Response({"error": "No active check-in found for today."}, status=status.HTTP_404_NOT_FOUND)
        log.check_out_at = timezone.now()
        log.save(update_fields=["check_out_at", "updated_at"])
        return Response(StaffAttendanceLogSerializer(log).data)


class LeaveRequestViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = LeaveRequest.objects.all()
    serializer_class = LeaveRequestSerializer
    permission_classes = [IsFacultyOrAdmin]
    filterset_fields = ["workflow_status", "leave_type"]

    def perform_create(self, serializer):
        tenant_id = self.get_active_tenant_id()
        faculty = FacultyProfile.objects.filter(institution_id=tenant_id, user=self.request.user).first()
        serializer.save(institution_id=tenant_id, applicant_user=self.request.user, faculty=faculty)

    @action(detail=True, methods=["post"])
    def approve(self, request, pk=None):
        leave = self.get_object()
        role = getattr(request.user, "role", "")
        if role == "HOD":
            leave.workflow_status = "APPROVED_HOD"
            leave.hod_remarks = request.data.get("remarks", "Approved by HOD")
        elif role in {"PRINCIPAL", "MD", "ADMIN", "SUPER_ADMIN"}:
            leave.workflow_status = "APPROVED_FINAL"
            leave.principal_remarks = request.data.get("remarks", "Approved")
        else:
            return Response({"error": "Only HOD or Institutional Leadership can approve leave."}, status=status.HTTP_403_FORBIDDEN)
        leave.save(update_fields=["workflow_status", "hod_remarks", "principal_remarks", "updated_at"])
        record_audit_event(request, "FACULTYOS", "APPROVE_LEAVE", "LeaveRequest", leave.id)
        return Response(LeaveRequestSerializer(leave).data)

    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        leave = self.get_object()
        leave.workflow_status = "REJECTED"
        leave.principal_remarks = request.data.get("remarks", "Rejected")
        leave.save(update_fields=["workflow_status", "principal_remarks", "updated_at"])
        record_audit_event(request, "FACULTYOS", "REJECT_LEAVE", "LeaveRequest", leave.id)
        return Response(LeaveRequestSerializer(leave).data)
