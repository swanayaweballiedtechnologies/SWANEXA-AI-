"""URL routes for Academics module."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    AcademicCourseViewSet,
    AcademicProgrammeViewSet,
    BatchViewSet,
    CalendarEventViewSet,
    CertificateRequestViewSet,
    ClassroomViewSet,
    DepartmentViewSet,
    SemesterViewSet,
    SubjectViewSet,
    TimetableEntryViewSet,
)

router = DefaultRouter()
router.register("departments", DepartmentViewSet, basename="department")
router.register("programmes", AcademicProgrammeViewSet, basename="programme")
router.register("courses", AcademicCourseViewSet, basename="course")
router.register("semesters", SemesterViewSet, basename="semester")
router.register("subjects", SubjectViewSet, basename="subject")
router.register("batches", BatchViewSet, basename="batch")
router.register("classrooms", ClassroomViewSet, basename="classroom")
router.register("timetable", TimetableEntryViewSet, basename="timetable")
router.register("calendar", CalendarEventViewSet, basename="calendar-event")
router.register("certificates", CertificateRequestViewSet, basename="certificate")

urlpatterns = [path("", include(router.urls))]
