"""Serializers for Examinations, Centres, Rooms, Seat Allocation, and Marks."""
from rest_framework import serializers
from .models import (
    ExaminationCentre,
    ExaminationRoom,
    ExaminationSession,
    MarksEntry,
    RevaluationRequest,
    SeatAllocation,
)


class ExaminationCentreSerializer(serializers.ModelSerializer):
    class Meta:
        model = ExaminationCentre
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class ExaminationSessionSerializer(serializers.ModelSerializer):
    centre_name = serializers.CharField(source="centre.name", read_only=True)

    class Meta:
        model = ExaminationSession
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class ExaminationRoomSerializer(serializers.ModelSerializer):
    capacity = serializers.SerializerMethodField()

    class Meta:
        model = ExaminationRoom
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]

    def get_capacity(self, obj: ExaminationRoom) -> int:
        return obj.rows_count * obj.cols_count


class SeatAllocationSerializer(serializers.ModelSerializer):
    room_name = serializers.CharField(source="room.name", read_only=True)
    exam_title = serializers.CharField(source="exam_session.title", read_only=True)

    class Meta:
        model = SeatAllocation
        fields = "__all__"
        read_only_fields = ["id", "institution", "hall_ticket_code", "qr_verified", "verified_at", "created_at", "updated_at"]


class MarksEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = MarksEntry
        fields = "__all__"
        read_only_fields = ["id", "institution", "total_marks", "created_at", "updated_at"]


class RevaluationRequestSerializer(serializers.ModelSerializer):
    class Meta:
        model = RevaluationRequest
        fields = "__all__"
        read_only_fields = ["id", "institution", "status", "updated_marks", "created_at", "updated_at"]
