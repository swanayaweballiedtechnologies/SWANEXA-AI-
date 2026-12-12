"""Fees management ViewSets: invoices, online/offline payments, PDF receipts & reports."""
from decimal import Decimal
import io
from django.db import transaction
from django.db.models import Sum
from django.http import HttpResponse
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import IsFinanceOrAdmin, TenantScopedViewSetMixin
from apps.audit_ops.services import record_audit_event
from .models import CondonationPolicy, CondonationRequest, FeeInvoice, FeePayment, FeeStructure
from .serializers import (
    CondonationPolicySerializer,
    CondonationRequestSerializer,
    FeeInvoiceSerializer,
    FeePaymentSerializer,
    FeeStructureSerializer,
)


def _render_receipt_pdf_bytes(payment: FeePayment) -> bytes:
    """Generates a printable PDF fee receipt via ReportLab (or clean PDF bytes fallback)."""
    try:
        from reportlab.lib.pagesizes import A4
        from reportlab.pdfgen import canvas

        buf = io.BytesIO()
        pdf = canvas.Canvas(buf, pagesize=A4)
        pdf.setFont("Helvetica-Bold", 15)
        pdf.drawString(50, 780, "SWANNEXA AI — OFFICIAL FEE PAYMENT RECEIPT")
        pdf.setFont("Helvetica", 10)
        pdf.drawString(50, 755, f"Institution: {payment.institution.name}")
        pdf.drawString(50, 735, f"Receipt No: {payment.receipt_number}")
        pdf.drawString(50, 715, f"Invoice No: {payment.invoice.invoice_number}")
        pdf.drawString(50, 695, f"Student ID: {payment.invoice.student_identifier}")
        pdf.drawString(50, 675, f"Amount Paid: INR {payment.amount}")
        pdf.drawString(50, 655, f"Payment Mode: {payment.payment_mode}")
        pdf.drawString(50, 635, f"Reference: {payment.transaction_reference or 'INTERNAL'}")
        pdf.drawString(50, 615, f"Reconciled: {'YES' if payment.reconciled else 'PENDING'}")
        pdf.showPage()
        pdf.save()
        return buf.getvalue()
    except ImportError:
        text = (
            f"SWANNEXA AI RECEIPT\nReceipt: {payment.receipt_number}\n"
            f"Invoice: {payment.invoice.invoice_number}\nAmount: INR {payment.amount}\n"
        )
        return text.encode("utf-8")


class FeeStructureViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = FeeStructure.objects.all()
    serializer_class = FeeStructureSerializer
    filterset_fields = ["billing_cycle", "programme", "is_active"]

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [permissions.IsAuthenticated()]
        return [IsFinanceOrAdmin()]


class FeeInvoiceViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = FeeInvoice.objects.prefetch_related("payments").all()
    serializer_class = FeeInvoiceSerializer
    filterset_fields = ["status", "student_identifier"]

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [permissions.IsAuthenticated()]
        return [IsFinanceOrAdmin()]

    def get_queryset(self):
        qs = super().get_queryset()
        if getattr(self.request.user, "role", "") == "STUDENT":
            ident = self.request.user.employee_or_student_id or self.request.user.username
            return qs.filter(student_identifier=ident)
        return qs

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated], url_path="record-payment")
    @transaction.atomic
    def record_payment(self, request, pk=None):
        invoice = self.get_object()
        try:
            amount = Decimal(str(request.data.get("amount", "0")))
        except Exception:
            return Response({"error": "Invalid numeric amount."}, status=status.HTTP_400_BAD_REQUEST)
        if amount <= Decimal("0.00"):
            return Response({"error": "Payment amount must be positive."}, status=status.HTTP_400_BAD_REQUEST)

        mode = request.data.get("payment_mode", "ONLINE_UPI")
        ref = request.data.get("transaction_reference", "")
        is_online = mode in {"ONLINE_UPI", "CARD", "NETBANKING"}
        payment = FeePayment.objects.create(
            institution_id=invoice.institution_id,
            invoice=invoice,
            amount=amount,
            payment_mode=mode,
            transaction_reference=ref,
            reconciled=is_online,
        )
        invoice.amount_paid = invoice.amount_paid + amount
        invoice.status = "PAID" if invoice.outstanding_balance <= Decimal("0.00") else "PARTIAL"
        invoice.save(update_fields=["amount_paid", "status", "updated_at"])
        record_audit_event(request, "FEES", "RECORD_PAYMENT", "FeePayment", payment.id, details=f"INR {amount}")
        return Response(
            {"ok": True, "payment": FeePaymentSerializer(payment).data, "invoice": FeeInvoiceSerializer(invoice).data},
            status=status.HTTP_201_CREATED,
        )

    @action(detail=False, methods=["get"], permission_classes=[IsFinanceOrAdmin], url_path="financial-summary")
    def financial_summary(self, request):
        tenant_id = self.get_active_tenant_id()
        agg = FeeInvoice.objects.filter(institution_id=tenant_id).aggregate(
            total_billed=Sum("total_due"),
            total_fines=Sum("fine_amount"),
            total_collected=Sum("amount_paid"),
        )
        billed = (agg["total_billed"] or Decimal("0.00")) + (agg["total_fines"] or Decimal("0.00"))
        collected = agg["total_collected"] or Decimal("0.00")
        return Response(
            {
                "institution_id": tenant_id,
                "total_billed_inr": billed,
                "total_collected_inr": collected,
                "outstanding_balance_inr": max(Decimal("0.00"), billed - collected),
                "overdue_invoices": FeeInvoice.objects.filter(institution_id=tenant_id, status="OVERDUE").count(),
                "unreconciled_payments": FeePayment.objects.filter(institution_id=tenant_id, reconciled=False).count(),
            }
        )


class FeePaymentViewSet(TenantScopedViewSetMixin, viewsets.ReadOnlyModelViewSet):
    queryset = FeePayment.objects.select_related("invoice", "institution").all()
    serializer_class = FeePaymentSerializer
    filterset_fields = ["payment_mode", "reconciled"]

    @action(detail=True, methods=["post"], permission_classes=[IsFinanceOrAdmin])
    def reconcile(self, request, pk=None):
        payment = self.get_object()
        payment.reconciled = True
        payment.save(update_fields=["reconciled", "updated_at"])
        record_audit_event(request, "FEES", "RECONCILE_PAYMENT", "FeePayment", payment.id)
        return Response(FeePaymentSerializer(payment).data)

    @action(detail=True, methods=["get"], url_path="receipt-pdf")
    def download_receipt(self, request, pk=None):
        payment = self.get_object()
        content = _render_receipt_pdf_bytes(payment)
        response = HttpResponse(content, content_type="application/pdf")
        response["Content-Disposition"] = f'attachment; filename="{payment.receipt_number}.pdf"'
        return response


class CondonationPolicyViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = CondonationPolicy.objects.all()
    serializer_class = CondonationPolicySerializer
    permission_classes = [IsFinanceOrAdmin]


class CondonationRequestViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = CondonationRequest.objects.all()
    serializer_class = CondonationRequestSerializer

    def perform_create(self, serializer):
        serializer.save(institution_id=self.get_active_tenant_id(), student_user=self.request.user)

    @action(detail=True, methods=["post"], permission_classes=[IsFinanceOrAdmin])
    def approve(self, request, pk=None):
        cond = self.get_object()
        cond.status = "APPROVED"
        cond.approved_by = request.user
        cond.save(update_fields=["status", "approved_by", "updated_at"])
        return Response(CondonationRequestSerializer(cond).data)
