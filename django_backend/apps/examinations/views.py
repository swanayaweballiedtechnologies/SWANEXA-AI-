"""Examinations ViewSets: centre portal, auto-grid allocation, QR verification & PDF hall tickets."""
import io
from django.db import transaction
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import IsExamControllerOrAdmin, TenantScopedViewSetMixin
from apps.audit_ops.services import record_audit_event
from .models import (
    ExaminationCentre,
    ExaminationRoom,
    ExaminationSession,
    MarksEntry,
    RevaluationRequest,
    SeatAllocation,
)
from .serializers import (
    ExaminationCentreSerializer,
    ExaminationRoomSerializer,
    ExaminationSessionSerializer,
    MarksEntrySerializer,
    RevaluationRequestSerializer,
    SeatAllocationSerializer,
)


def _render_hall_ticket_pdf(seat: SeatAllocation) -> bytes:
    try:
        from reportlab.lib.pagesizes import A4
        from reportlab.pdfgen import canvas

        buf = io.BytesIO()
        pdf = canvas.Canvas(buf, pagesize=A4)
        pdf.setFont("Helvetica-Bold", 16)
        pdf.drawString(50, 780, "SWANNEXA AI — EXAMINATION HALL TICKET")
        pdf.setFont("Helvetica", 11)
        pdf.drawString(50, 750, f"Institution: {seat.institution.name}")
        pdf.drawString(50, 730, f"Hall Ticket Code: {seat.hall_ticket_code}")
        pdf.drawString(50, 710, f"Candidate Name: {seat.student_name}")
        pdf.drawString(50, 690, f"Register Number: {seat.register_number}")
        pdf.drawString(50, 670, f"Examination: {seat.exam_session.title} ({seat.exam_session.exam_code})")
        pdf.drawString(50, 650, f"Date & Slot: {seat.exam_session.exam_date} · {seat.exam_session.session_slot}")
        pdf.drawString(50, 630, f"Centre / Room: {seat.room.centre.name} / {seat.room.name}")
        pdf.drawString(50, 610, f"Assigned Seat: {seat.seat_number} (Row {seat.row_index}, Col {seat.col_index})")
        pdf.showPage()
        pdf.save()
        return buf.getvalue()
    except ImportError:
        return (
            f"SWANNEXA HALL TICKET\nCode: {seat.hall_ticket_code}\nCandidate: {seat.student_name} "
            f"({seat.register_number})\nSeat: {seat.seat_number}\n"
        ).encode("utf-8")


class ExaminationCentreViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = ExaminationCentre.objects.all()
    serializer_class = ExaminationCentreSerializer

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [permissions.IsAuthenticated()]
        return [IsExamControllerOrAdmin()]


class ExaminationSessionViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = ExaminationSession.objects.select_related("centre", "subject").all()
    serializer_class = ExaminationSessionSerializer
    filterset_fields = ["exam_date", "session_slot", "centre", "status"]

    def get_permissions(self):
        if self.action in ["list", "retrieve", "seating_chart"]:
            return [permissions.IsAuthenticated()]
        return [IsExamControllerOrAdmin()]

    @action(detail=True, methods=["get"], url_path="seating-chart")
    def seating_chart(self, request, pk=None):
        session = self.get_object()
        seats = SeatAllocation.objects.filter(exam_session=session).select_related("room").order_by("room__room_code", "row_index", "col_index")
        return Response(
            {
                "exam_session": ExaminationSessionSerializer(session).data,
                "allocations": SeatAllocationSerializer(seats, many=True).data,
            }
        )

    @action(detail=True, methods=["post"], permission_classes=[IsExamControllerOrAdmin], url_path="auto-allocate")
    @transaction.atomic
    def auto_allocate(self, request, pk=None):
        session = self.get_object()
        room_id = request.data.get("room_id")
        candidates = request.data.get("candidates", [])
        room = ExaminationRoom.objects.filter(id=room_id, institution_id=session.institution_id).first()
        if not room:
            return Response({"error": "Valid examination room_id is required."}, status=status.HTTP_400_BAD_REQUEST)

        created = []
        idx = 0
        for row in range(1, room.rows_count + 1):
            for col in range(1, room.cols_count + 1):
                if idx >= len(candidates):
                    break
                cand = candidates[idx]
                seat_label = f"R{row}C{col}"
                seat, _ = SeatAllocation.objects.update_or_create(
                    exam_session=session,
                    room=room,
                    seat_number=seat_label,
                    defaults={
                        "institution_id": session.institution_id,
                        "register_number": cand.get("register_number", f"REG-{idx+1}"),
                        "student_name": cand.get("student_name", f"Candidate {idx+1}"),
                        "row_index": row,
                        "col_index": col,
                    },
                )
                created.append(seat)
                idx += 1
        record_audit_event(request, "EXAMINATIONS", "AUTO_ALLOCATE_SEATS", "ExaminationSession", session.id)
        return Response({"ok": True, "allocated_count": len(created), "allocations": SeatAllocationSerializer(created, many=True).data})


class ExaminationRoomViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = ExaminationRoom.objects.select_related("centre").all()
    serializer_class = ExaminationRoomSerializer

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [permissions.IsAuthenticated()]
        return [IsExamControllerOrAdmin()]


class SeatAllocationViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = SeatAllocation.objects.select_related("exam_session", "room", "room__centre").all()
    serializer_class = SeatAllocationSerializer
    filterset_fields = ["exam_session", "room", "qr_verified", "register_number"]
    search_fields = ["register_number", "student_name", "hall_ticket_code", "seat_number"]

    def get_permissions(self):
        if self.action in ["list", "retrieve", "hall_ticket_pdf"]:
            return [permissions.IsAuthenticated()]
        return [IsExamControllerOrAdmin()]

    @action(detail=False, methods=["post"], permission_classes=[IsExamControllerOrAdmin], url_path="verify-qr")
    def verify_qr(self, request):
        hall_ticket_code = (request.data.get("hall_ticket_code") or "").strip()
        tenant_id = self.get_active_tenant_id()
        seat = SeatAllocation.objects.filter(institution_id=tenant_id, hall_ticket_code=hall_ticket_code).first()
        if not seat:
            return Response({"error": "Invalid or unrecognized hall ticket QR code."}, status=status.HTTP_404_NOT_FOUND)
        seat.qr_verified = True
        seat.verified_at = timezone.now()
        seat.save(update_fields=["qr_verified", "verified_at", "updated_at"])
        record_audit_event(request, "EXAMINATIONS", "VERIFY_EXAM_QR", "SeatAllocation", seat.id)
        return Response({"ok": True, "verified": True, "allocation": SeatAllocationSerializer(seat).data})

    @action(detail=True, methods=["get"], url_path="hall-ticket-pdf")
    def hall_ticket_pdf(self, request, pk=None):
        seat = self.get_object()
        content = _render_hall_ticket_pdf(seat)
        response = HttpResponse(content, content_type="application/pdf")
        response["Content-Disposition"] = f'attachment; filename="{seat.hall_ticket_code}.pdf"'
        return response


class MarksEntryViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = MarksEntry.objects.all()
    serializer_class = MarksEntrySerializer
    filterset_fields = ["exam_session", "subject_code", "workflow_status"]

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [permissions.IsAuthenticated()]
        return [IsExamControllerOrAdmin()]

    @action(detail=True, methods=["post"], permission_classes=[IsExamControllerOrAdmin])
    def publish(self, request, pk=None):
        entry = self.get_object()
        entry.workflow_status = "PUBLISHED"
        entry.save(update_fields=["workflow_status", "updated_at"])
        record_audit_event(request, "EXAMINATIONS", "PUBLISH_MARKS", "MarksEntry", entry.id)
        return Response(MarksEntrySerializer(entry).data)


class RevaluationRequestViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = RevaluationRequest.objects.select_related("marks_entry").all()
    serializer_class = RevaluationRequestSerializer

    def perform_create(self, serializer):
        serializer.save(institution_id=self.get_active_tenant_id(), student_user=self.request.user)
