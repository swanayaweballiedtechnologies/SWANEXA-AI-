"""Serializers, read-only AuditLog views, and backup trigger endpoints."""
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.accounts.permissions import IsInstitutionAdminOrSuperAdmin, IsSuperAdmin
from .models import AuditLog, DatabaseBackupRecord
from .tasks import run_scheduled_backup_manifest


class AuditLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = AuditLog
        fields = "__all__"


class DatabaseBackupSerializer(serializers.ModelSerializer):
    class Meta:
        model = DatabaseBackupRecord
        fields = "__all__"


class AuditLogViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = AuditLogSerializer
    permission_classes = [IsInstitutionAdminOrSuperAdmin]
    filterset_fields = ["module_name", "action", "actor_role"]
    search_fields = ["actor_name", "action", "details", "entity_id"]

    def get_queryset(self):
        user = self.request.user
        if getattr(user, "role", "") == "SUPER_ADMIN":
            tenant_id = getattr(self.request, "tenant_id", None)
            return AuditLog.objects.filter(institution_id=tenant_id) if tenant_id else AuditLog.objects.all()
        return AuditLog.objects.filter(institution_id=user.institution_id)


class DatabaseBackupViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = DatabaseBackupSerializer
    permission_classes = [IsSuperAdmin]
    queryset = DatabaseBackupRecord.objects.all()

    @action(detail=False, methods=["post"], url_path="trigger")
    def trigger_backup(self, request):
        tenant_id = request.data.get("institution_id")
        backup_id = run_scheduled_backup_manifest(
            institution_id=tenant_id,
            triggered_by=request.user.username,
        )
        return Response({"ok": True, "backup_id": backup_id}, status=status.HTTP_201_CREATED)
