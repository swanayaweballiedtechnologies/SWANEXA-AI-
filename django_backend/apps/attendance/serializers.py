"""Serializers for QR attendance sessions, scans, and correction requests."""
from rest_framework import serializers
from .models import AttendanceCorrectionRequest, AttendanceRecord, AttendanceSession


class AttendanceSessionSerializer(serializers.ModelSerializer):
    subject_title = serializers.CharField(source="subject.title", read_only=True)
    batch_name = serializers.CharField(source="batch.name", read_only=True)

    class Meta:
        model = AttendanceSession
        fields = "__all__"
        read_only_fields = ["id", "institution", "active_qr_nonce", "nonce_expires_at", "created_at", "updated_at"]


class AttendanceRecordSerializer(serializers.ModelSerializer):
    class Meta:
        model = AttendanceRecord
        fields = "__all__"
        read_only_fields = ["id", "institution", "marked_at", "created_at", "updated_at"]


class AttendanceCorrectionSerializer(serializers.ModelSerializer):
    class Meta:
        model = AttendanceCorrectionRequest
        fields = "__all__"
        read_only_fields = ["id", "institution", "approval_status", "reviewed_by_user", "created_at", "updated_at"]
