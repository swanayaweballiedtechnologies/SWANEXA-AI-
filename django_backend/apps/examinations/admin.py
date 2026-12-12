"""Django Admin registration for Examinations."""
from django.contrib import admin
from .models import (
    ExaminationCentre,
    ExaminationRoom,
    ExaminationSession,
    MarksEntry,
    RevaluationRequest,
    SeatAllocation,
)

admin.site.register(ExaminationCentre)
admin.site.register(ExaminationSession)
admin.site.register(ExaminationRoom)
admin.site.register(SeatAllocation)
admin.site.register(MarksEntry)
admin.site.register(RevaluationRequest)
