"""Django Admin registrations for Academics."""
from django.contrib import admin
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

admin.site.register(Department)
admin.site.register(AcademicProgramme)
admin.site.register(AcademicCourse)
admin.site.register(Semester)
admin.site.register(Subject)
admin.site.register(Batch)
admin.site.register(Classroom)
admin.site.register(TimetableEntry)
admin.site.register(CalendarEvent)
admin.site.register(CertificateRequest)
