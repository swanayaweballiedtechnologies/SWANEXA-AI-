"""DRF serializers for FacultyOS."""
from rest_framework import serializers
from .models import FacultyProfile, LeaveRequest, StaffAttendanceLog, StaffProfile


class FacultyProfileSerializer(serializers.ModelSerializer):
    department_name = serializers.CharField(source="primary_department.name", read_only=True)

    class Meta:
        model = FacultyProfile
        fields = "__all__"
        read_only_fields = ["id", "institution", "qr_badge_code", "created_at", "updated_at"]


class StaffProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = StaffProfile
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class StaffAttendanceLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = StaffAttendanceLog
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class LeaveRequestSerializer(serializers.ModelSerializer):
    class Meta:
        model = LeaveRequest
        fields = "__all__"
        read_only_fields = ["id", "institution", "workflow_status", "created_at", "updated_at"]
