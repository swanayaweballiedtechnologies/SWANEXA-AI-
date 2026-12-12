"""QR Code attendance session lifecycle, rotating nonce scan verification & shortage reports."""
import hmac
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import IsFacultyOrAdmin, TenantScopedViewSetMixin
from apps.audit_ops.services import record_audit_event
from .models import AttendanceCorrectionRequest, AttendanceRecord, AttendanceSession
from .serializers import AttendanceCorrectionSerializer, AttendanceRecordSerializer, AttendanceSessionSerializer


class AttendanceSessionViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = AttendanceSession.objects.select_related("subject", "batch", "faculty").all()
    serializer_class = AttendanceSessionSerializer
    filterset_fields = ["status", "session_date", "batch", "subject"]

    def get_permissions(self):
        if self.action in ["scan_qr"]:
            return [permissions.IsAuthenticated()]
        if self.action in ["list", "retrieve", "shortage_report"]:
            return [permissions.IsAuthenticated()]
        return [IsFacultyOrAdmin()]

    @action(detail=True, methods=["post"], permission_classes=[IsFacultyOrAdmin], url_path="rotate-qr")
    def rotate_qr(self, request, pk=None):
        session = self.get_object()
        if session.status != "OPEN":
            return Response({"error": "Cannot rotate QR on a closed session."}, status=status.HTTP_400_BAD_REQUEST)
        ttl = int(request.data.get("ttl_seconds", 90))
        nonce = session.rotate_nonce(ttl_seconds=max(15, min(ttl, 300)))
        return Response(
            {
                "ok": True,
                "session_id": session.id,
                "active_qr_nonce": nonce,
                "nonce_expires_at": session.nonce_expires_at,
                "qr_payload": f"SWANNEXA_ATTEND:{session.institution_id}:{session.id}:{nonce}",
            }
        )

    @action(detail=True, methods=["post"], permission_classes=[IsFacultyOrAdmin], url_path="close")
    def close_session(self, request, pk=None):
        session = self.get_object()
        session.status = "CLOSED"
        session.save(update_fields=["status", "updated_at"])
        record_audit_event(request, "ATTENDANCE", "CLOSE_SESSION", "AttendanceSession", session.id)
        return Response(AttendanceSessionSerializer(session).data)

    @action(detail=False, methods=["post"], throttle_scope="qr_scan", url_path="scan-qr")
    def scan_qr(self, request):
        session_id = request.data.get("session_id")
        nonce = (request.data.get("nonce") or "").strip()
        if not session_id or not nonce:
            return Response({"error": "session_id and nonce are required."}, status=status.HTTP_400_BAD_REQUEST)

        tenant_id = self.get_active_tenant_id()
        session = AttendanceSession.objects.filter(id=session_id, institution_id=tenant_id).first()
        if not session:
            return Response({"error": "Attendance session not found for your institution."}, status=status.HTTP_404_NOT_FOUND)
        if session.status != "OPEN":
            return Response({"error": "Attendance session is closed."}, status=status.HTTP_400_BAD_REQUEST)
        if timezone.now() > session.nonce_expires_at:
            return Response({"error": "QR code expired. Scan the latest rotating QR code."}, status=status.HTTP_400_BAD_REQUEST)
        if not hmac.compare_digest(session.active_qr_nonce, nonce):
            return Response({"error": "Invalid or stale QR nonce."}, status=status.HTTP_403_FORBIDDEN)

        student_identifier = request.user.employee_or_student_id or request.user.username
        record, created = AttendanceRecord.objects.get_or_create(
            session=session,
            student_identifier=student_identifier,
            defaults={
                "institution_id": tenant_id,
                "student_user": request.user,
                "status": "PRESENT",
                "scan_method": "QR_SCAN",
                "verified_nonce": nonce,
            },
        )
        if not created:
            return Response({"ok": True, "already_marked": True, "record": AttendanceRecordSerializer(record).data})
        return Response({"ok": True, "already_marked": False, "record": AttendanceRecordSerializer(record).data}, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], permission_classes=[IsFacultyOrAdmin], url_path="manual-mark")
    def manual_mark(self, request, pk=None):
        session = self.get_object()
        student_identifier = (request.data.get("student_identifier") or "").strip()
        mark_status = request.data.get("status", "PRESENT")
        if not student_identifier:
            return Response({"error": "student_identifier is required."}, status=status.HTTP_400_BAD_REQUEST)
        record, _ = AttendanceRecord.objects.update_or_create(
            session=session,
            student_identifier=student_identifier,
            defaults={
                "institution_id": session.institution_id,
                "status": mark_status,
                "scan_method": "MANUAL_FACULTY",
            },
        )
        return Response(AttendanceRecordSerializer(record).data)

    @action(detail=False, methods=["get"], url_path="shortage-report")
    def shortage_report(self, request):
        tenant_id = self.get_active_tenant_id()
        threshold = float(request.query_params.get("threshold", 75.0))
        stats = (
            AttendanceRecord.objects.filter(institution_id=tenant_id)
            .values("student_identifier")
            .annotate(
                total_sessions=Count("id"),
                present_sessions=Count("id", filter=Q(status__in=["PRESENT", "LATE", "OD"])),
            )
        )
        flagged = []
        for row in stats:
            pct = (row["present_sessions"] / max(row["total_sessions"], 1)) * 100.0
            if pct < threshold:
                flagged.append(
                    {
                        "student_identifier": row["student_identifier"],
                        "total_sessions": row["total_sessions"],
                        "present_sessions": row["present_sessions"],
                        "attendance_percentage": round(pct, 2),
                    }
                )
        return Response({"threshold_percent": threshold, "shortage_students": flagged})


class AttendanceCorrectionViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = AttendanceCorrectionRequest.objects.select_related("record").all()
    serializer_class = AttendanceCorrectionSerializer

    def perform_create(self, serializer):
        serializer.save(institution_id=self.get_active_tenant_id(), requested_by_user=self.request.user)

    @action(detail=True, methods=["post"], permission_classes=[IsFacultyOrAdmin])
    def approve(self, request, pk=None):
        corr = self.get_object()
        corr.approval_status = "APPROVED"
        corr.reviewed_by_user = request.user
        corr.save(update_fields=["approval_status", "reviewed_by_user", "updated_at"])
        corr.record.status = corr.requested_status
        corr.record.save(update_fields=["status", "updated_at"])
        record_audit_event(request, "ATTENDANCE", "APPROVE_CORRECTION", "AttendanceCorrectionRequest", corr.id)
        return Response(AttendanceCorrectionSerializer(corr).data)
