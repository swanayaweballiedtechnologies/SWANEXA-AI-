"""URL routes for LMS module."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import LmsAssignmentViewSet, LmsCourseViewSet, LmsSubmissionViewSet

router = DefaultRouter()
router.register("courses", LmsCourseViewSet, basename="lms-course")
router.register("assignments", LmsAssignmentViewSet, basename="lms-assignment")
router.register("submissions", LmsSubmissionViewSet, basename="lms-submission")

urlpatterns = [path("", include(router.urls))]
