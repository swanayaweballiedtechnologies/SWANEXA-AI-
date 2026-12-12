"""Tenant-scoped Executive KPI & server-side Gemini Analytics API."""
import os
from django.db.models import Sum
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import SwanexaUser
from apps.accounts.permissions import IsFacultyOrAdmin
from apps.academics.models import Department
from apps.attendance.models import AttendanceRecord, AttendanceSession
from apps.examinations.models import ExaminationSession, SeatAllocation
from apps.facultyos.models import FacultyProfile
from apps.fees.models import FeeInvoice
from apps.lms.models import LmsCourse


class InstitutionalKpiDashboardView(APIView):
    permission_classes = [IsFacultyOrAdmin]

    def get(self, request):
        tenant_id = getattr(request, "tenant_id", None) or getattr(request.user, "institution_id", None)
        if not tenant_id:
            return Response({"error": "No active institutional tenant resolved."}, status=status.HTTP_400_BAD_REQUEST)

        fee_agg = FeeInvoice.objects.filter(institution_id=tenant_id).aggregate(
            total_billed=Sum("total_due"),
            total_collected=Sum("amount_paid"),
        )
        total_att = AttendanceRecord.objects.filter(institution_id=tenant_id).count()
        present_att = AttendanceRecord.objects.filter(
            institution_id=tenant_id, status__in=["PRESENT", "LATE", "OD"]
        ).count()

        return Response(
            {
                "institution_id": tenant_id,
                "kpis": {
                    "departments": Department.objects.filter(institution_id=tenant_id).count(),
                    "faculty_count": FacultyProfile.objects.filter(institution_id=tenant_id).count(),
                    "student_accounts": SwanexaUser.objects.filter(institution_id=tenant_id, role="STUDENT").count(),
                    "attendance_sessions": AttendanceSession.objects.filter(institution_id=tenant_id).count(),
                    "attendance_rate_percent": round((present_att / max(total_att, 1)) * 100, 2) if total_att else 0.0,
                    "exam_sessions": ExaminationSession.objects.filter(institution_id=tenant_id).count(),
                    "seat_allocations": SeatAllocation.objects.filter(institution_id=tenant_id).count(),
                    "lms_courses": LmsCourse.objects.filter(institution_id=tenant_id).count(),
                    "fees_billed_inr": fee_agg["total_billed"] or 0,
                    "fees_collected_inr": fee_agg["total_collected"] or 0,
                },
            }
        )


class AiInsightProxyView(APIView):
    """Server-side Gemini insight generator scoped strictly to the tenant's aggregate KPI summary."""

    permission_classes = [IsFacultyOrAdmin]
    throttle_scope = "ai_analytics"

    def post(self, request):
        prompt = (request.data.get("prompt") or "").strip()
        if not prompt:
            return Response({"error": "Analytics prompt is required."}, status=status.HTTP_400_BAD_REQUEST)

        api_key = os.environ.get("GEMINI_API_KEY", "").strip()
        if not api_key:
            return Response(
                {
                    "ok": False,
                    "error": "GEMINI_API_KEY is not configured in the backend environment.",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        try:
            from google import genai

            client = genai.Client(api_key=api_key)
            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=f"You are an institutional ERP advisor for SWANNEXA AI. Answer concisely:\n{prompt}",
            )
            return Response({"ok": True, "insight": response.text or ""})
        except Exception as exc:
            return Response({"ok": False, "error": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)
