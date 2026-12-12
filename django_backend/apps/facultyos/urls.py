"""URL routes for FacultyOS module."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import FacultyProfileViewSet, LeaveRequestViewSet, StaffAttendanceLogViewSet, StaffProfileViewSet

router = DefaultRouter()
router.register("faculty", FacultyProfileViewSet, basename="faculty-profile")
router.register("staff", StaffProfileViewSet, basename="staff-profile")
router.register("staff-attendance", StaffAttendanceLogViewSet, basename="staff-attendance")
router.register("leaves", LeaveRequestViewSet, basename="leave-request")

urlpatterns = [path("", include(router.urls))]
