"""URL routes for Examinations."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    ExaminationCentreViewSet,
    ExaminationRoomViewSet,
    ExaminationSessionViewSet,
    MarksEntryViewSet,
    RevaluationRequestViewSet,
    SeatAllocationViewSet,
)

router = DefaultRouter()
router.register("centres", ExaminationCentreViewSet, basename="exam-centre")
router.register("sessions", ExaminationSessionViewSet, basename="exam-session")
router.register("rooms", ExaminationRoomViewSet, basename="exam-room")
router.register("seats", SeatAllocationViewSet, basename="seat-allocation")
router.register("marks", MarksEntryViewSet, basename="marks-entry")
router.register("revaluations", RevaluationRequestViewSet, basename="revaluation")

urlpatterns = [path("", include(router.urls))]
