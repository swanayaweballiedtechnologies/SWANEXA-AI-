"""Fees, invoicing, payments, reconciliation, and condonation models."""
from decimal import Decimal
import uuid
from django.conf import settings
from django.db import models
from apps.academics.models import AcademicProgramme
from apps.tenancy.models import BaseTenantModel


def _code(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:8].upper()}"


class BillingCycle(models.TextChoices):
    MONTHLY = "MONTHLY", "Monthly"
    SEMESTER = "SEMESTER", "Semester"
    ANNUAL = "ANNUAL", "Annual"


class PaymentMode(models.TextChoices):
    ONLINE_UPI = "ONLINE_UPI", "Online UPI"
    CARD = "CARD", "Debit/Credit Card"
    NETBANKING = "NETBANKING", "Net Banking"
    CASH = "CASH", "Offline Cash"
    CHEQUE = "CHEQUE", "Cheque"
    DD = "DD", "Demand Draft"


class FeeStructure(BaseTenantModel):
    programme = models.ForeignKey(AcademicProgramme, null=True, blank=True, on_delete=models.SET_NULL, related_name="fee_structures")
    title = models.CharField(max_length=255)
    billing_cycle = models.CharField(max_length=24, choices=BillingCycle.choices, default=BillingCycle.SEMESTER)
    tuition_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    exam_fee_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    lab_fee_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    due_day_of_cycle = models.PositiveIntegerField(default=10)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "fee_structures"

    def save(self, *args, **kwargs):
        self.total_amount = self.tuition_amount + self.exam_fee_amount + self.lab_fee_amount
        super().save(*args, **kwargs)


class FeeInvoice(BaseTenantModel):
    fee_structure = models.ForeignKey(FeeStructure, null=True, blank=True, on_delete=models.SET_NULL, related_name="invoices")
    student_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="fee_invoices"
    )
    student_identifier = models.CharField(max_length=80)
    invoice_number = models.CharField(max_length=64, unique=True, default=lambda: _code("INV"))
    total_due = models.DecimalField(max_digits=12, decimal_places=2)
    amount_paid = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    fine_amount = models.DecimalField(max_digits=12, decimal_places=2, default=Decimal("0.00"))
    due_date = models.DateField()
    status = models.CharField(max_length=24, default="PENDING")  # PENDING, PARTIAL, PAID, OVERDUE, WAIVED

    class Meta:
        db_table = "fee_invoices"
        ordering = ["-created_at"]

    @property
    def outstanding_balance(self) -> Decimal:
        return max(Decimal("0.00"), (self.total_due + self.fine_amount) - self.amount_paid)


class FeePayment(BaseTenantModel):
    invoice = models.ForeignKey(FeeInvoice, on_delete=models.CASCADE, related_name="payments")
    receipt_number = models.CharField(max_length=64, unique=True, default=lambda: _code("RCPT"))
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    payment_mode = models.CharField(max_length=24, choices=PaymentMode.choices, default=PaymentMode.ONLINE_UPI)
    transaction_reference = models.CharField(max_length=120, blank=True, default="")
    reconciled = models.BooleanField(default=False)
    receipt_pdf_path = models.TextField(blank=True, default="")
    paid_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "fee_payments"
        ordering = ["-paid_at"]


class CondonationPolicy(BaseTenantModel):
    title = models.CharField(max_length=255)
    min_attendance_percent = models.DecimalField(max_digits=5, decimal_places=2, default=Decimal("65.00"))
    condonation_fee = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal("500.00"))
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "condonation_policies"


class CondonationRequest(BaseTenantModel):
    policy = models.ForeignKey(CondonationPolicy, null=True, blank=True, on_delete=models.SET_NULL)
    student_user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="condonation_requests"
    )
    student_identifier = models.CharField(max_length=80)
    attendance_percentage = models.DecimalField(max_digits=5, decimal_places=2)
    reason = models.TextField()
    status = models.CharField(max_length=24, default="PENDING")  # PENDING, APPROVED, REJECTED
    approved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="approved_condonations"
    )

    class Meta:
        db_table = "condonation_requests"
        ordering = ["-created_at"]
