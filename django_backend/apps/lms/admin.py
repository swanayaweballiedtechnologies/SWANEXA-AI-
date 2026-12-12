"""Django Admin registration for LMS."""
from django.contrib import admin
from .models import LmsAssignment, LmsCourse, LmsSubmission

admin.site.register(LmsCourse)
admin.site.register(LmsAssignment)
admin.site.register(LmsSubmission)
