"""Serializers with real server-side timetable conflict checks for SWANNEXA AI."""
from rest_framework import serializers
from .models import (
    AcademicCourse,
    AcademicProgramme,
    Batch,
    CalendarEvent,
    CertificateRequest,
    Classroom,
    Department,
    Semester,
    Subject,
    TimetableEntry,
)


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class AcademicProgrammeSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicProgramme
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class AcademicCourseSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicCourse
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class SemesterSerializer(serializers.ModelSerializer):
    class Meta:
        model = Semester
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class SubjectSerializer(serializers.ModelSerializer):
    class Meta:
        model = Subject
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class BatchSerializer(serializers.ModelSerializer):
    class Meta:
        model = Batch
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class ClassroomSerializer(serializers.ModelSerializer):
    class Meta:
        model = Classroom
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class TimetableEntrySerializer(serializers.ModelSerializer):
    faculty_name = serializers.CharField(source="faculty.full_name", read_only=True)
    subject_title = serializers.CharField(source="subject.title", read_only=True)
    room_name = serializers.CharField(source="classroom.name", read_only=True)

    class Meta:
        model = TimetableEntry
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]

    def validate(self, attrs):
        request = self.context.get("request")
        tenant_id = getattr(request, "tenant_id", None) or getattr(getattr(request, "user", None), "institution_id", None)
        day = attrs.get("day_of_week") or getattr(self.instance, "day_of_week", None)
        period = attrs.get("period_number") or getattr(self.instance, "period_number", None)
        faculty = attrs.get("faculty") or getattr(self.instance, "faculty", None)
        classroom = attrs.get("classroom") or getattr(self.instance, "classroom", None)
        batch = attrs.get("batch") or getattr(self.instance, "batch", None)

        if tenant_id and day and period:
            qs = TimetableEntry.objects.filter(institution_id=tenant_id, day_of_week=day, period_number=period)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if faculty and qs.filter(faculty=faculty).exists():
                raise serializers.ValidationError("Timetable clash: Faculty is already scheduled in this slot.")
            if classroom and qs.filter(classroom=classroom).exists():
                raise serializers.ValidationError("Timetable clash: Classroom is already occupied in this slot.")
            if batch and qs.filter(batch=batch).exists():
                raise serializers.ValidationError("Timetable clash: Student batch already has a class in this slot.")
        return attrs


class CalendarEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = CalendarEvent
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class CertificateRequestSerializer(serializers.ModelSerializer):
    class Meta:
        model = CertificateRequest
        fields = "__all__"
        read_only_fields = ["id", "institution", "verification_code", "created_at", "updated_at"]
