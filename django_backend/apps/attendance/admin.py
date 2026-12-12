"""Django Admin configuration for Attendance."""
from django.contrib import admin
from .models import AttendanceCorrectionRequest, AttendanceRecord, AttendanceSession

admin.site.register(AttendanceSession)
admin.site.register(AttendanceRecord)
admin.site.register(AttendanceCorrectionRequest)
