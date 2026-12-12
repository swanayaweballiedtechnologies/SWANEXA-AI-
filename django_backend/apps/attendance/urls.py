"""URL routes for QR Attendance."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import AttendanceCorrectionViewSet, AttendanceSessionViewSet

router = DefaultRouter()
router.register("sessions", AttendanceSessionViewSet, basename="attendance-session")
router.register("corrections", AttendanceCorrectionViewSet, basename="attendance-correction")

urlpatterns = [path("", include(router.urls))]
