"""Role-based access control permissions and tenant-scoped viewset helpers."""
from rest_framework.permissions import BasePermission


ADMIN_ROLES = {"SUPER_ADMIN", "MD", "PRINCIPAL", "ADMIN", "ACADEMIC_ADMIN"}
FACULTY_AND_ADMIN_ROLES = ADMIN_ROLES | {"HOD", "COURSE_DIRECTOR", "INSTRUCTOR", "TRAINER", "TUTOR"}
EXAM_ROLES = {"SUPER_ADMIN", "MD", "PRINCIPAL", "ADMIN", "EXAM_CONTROLLER", "HOD"}
FINANCE_ROLES = {"SUPER_ADMIN", "MD", "PRINCIPAL", "ADMIN", "FINANCE", "OFFICE_STAFF"}


class HasRolePermission(BasePermission):
    allowed_roles: set[str] = set()

    def has_permission(self, request, view) -> bool:
        user = getattr(request, "user", None)
        if not user or not user.is_authenticated:
            return False
        if getattr(user, "role", None) == "SUPER_ADMIN":
            return True
        if not self.allowed_roles:
            return True
        return getattr(user, "role", None) in self.allowed_roles


class IsSuperAdmin(HasRolePermission):
    def has_permission(self, request, view) -> bool:
        user = getattr(request, "user", None)
        return bool(user and user.is_authenticated and getattr(user, "role", None) == "SUPER_ADMIN")


class IsInstitutionAdminOrSuperAdmin(HasRolePermission):
    allowed_roles = ADMIN_ROLES


class IsFacultyOrAdmin(HasRolePermission):
    allowed_roles = FACULTY_AND_ADMIN_ROLES


class IsExamControllerOrAdmin(HasRolePermission):
    allowed_roles = EXAM_ROLES


class IsFinanceOrAdmin(HasRolePermission):
    allowed_roles = FINANCE_ROLES


class TenantScopedViewSetMixin:
    """Restricts every queryset and write operation strictly to the active institutional tenant."""

    def get_active_tenant_id(self) -> str | None:
        return getattr(self.request, "tenant_id", None) or getattr(self.request.user, "institution_id", None)

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user
        tenant_id = self.get_active_tenant_id()
        if getattr(user, "role", None) == "SUPER_ADMIN" and not tenant_id:
            return qs
        if tenant_id:
            return qs.filter(institution_id=tenant_id)
        return qs.none()

    def perform_create(self, serializer):
        tenant_id = self.get_active_tenant_id()
        serializer.save(institution_id=tenant_id)
