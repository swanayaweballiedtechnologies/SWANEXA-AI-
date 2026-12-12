"""Django Admin registration for FacultyOS."""
from django.contrib import admin
from .models import FacultyProfile, LeaveRequest, StaffAttendanceLog, StaffProfile

admin.site.register(FacultyProfile)
admin.site.register(StaffProfile)
admin.site.register(StaffAttendanceLog)
admin.site.register(LeaveRequest)
