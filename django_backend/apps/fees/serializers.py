"""Serializers for Fees, Payments, Reconciliation, and Condonation."""
from rest_framework import serializers
from .models import CondonationPolicy, CondonationRequest, FeeInvoice, FeePayment, FeeStructure


class FeeStructureSerializer(serializers.ModelSerializer):
    class Meta:
        model = FeeStructure
        fields = "__all__"
        read_only_fields = ["id", "institution", "total_amount", "created_at", "updated_at"]


class FeePaymentSerializer(serializers.ModelSerializer):
    class Meta:
        model = FeePayment
        fields = "__all__"
        read_only_fields = ["id", "institution", "receipt_number", "paid_at", "created_at", "updated_at"]


class FeeInvoiceSerializer(serializers.ModelSerializer):
    outstanding_balance = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    payments = FeePaymentSerializer(many=True, read_only=True)

    class Meta:
        model = FeeInvoice
        fields = "__all__"
        read_only_fields = ["id", "institution", "invoice_number", "amount_paid", "created_at", "updated_at"]


class CondonationPolicySerializer(serializers.ModelSerializer):
    class Meta:
        model = CondonationPolicy
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class CondonationRequestSerializer(serializers.ModelSerializer):
    class Meta:
        model = CondonationRequest
        fields = "__all__"
        read_only_fields = ["id", "institution", "status", "approved_by", "created_at", "updated_at"]
