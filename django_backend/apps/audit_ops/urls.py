"""URL routes for audit logs and backup management."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import AuditLogViewSet, DatabaseBackupViewSet

router = DefaultRouter()
router.register("logs", AuditLogViewSet, basename="audit-log")
router.register("backups", DatabaseBackupViewSet, basename="database-backup")

urlpatterns = [
    path("", include(router.urls)),
]
