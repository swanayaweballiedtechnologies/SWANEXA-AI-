"""Strict tenant isolation middleware binding requests to the authenticated user's institution."""
from contextvars import ContextVar
from django.http import JsonResponse

_active_tenant_id: ContextVar[str | None] = ContextVar("active_tenant_id", default=None)


def get_current_tenant_id() -> str | None:
    return _active_tenant_id.get()


class TenantIsolationMiddleware:
    """
    Resolves and enforces strict tenant context on every API call.
    - Non-SUPER_ADMIN authenticated users are locked to user.institution_id and cannot spoof X-Tenant-ID.
    - SUPER_ADMIN may inspect any tenant explicitly via X-Tenant-ID or ?tenant_id=.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        token = None
        requested_tenant = request.headers.get("X-Tenant-ID") or request.GET.get("tenant_id")
        user = getattr(request, "user", None)

        if user is not None and user.is_authenticated:
            user_role = getattr(user, "role", "")
            user_tenant_id = getattr(user, "institution_id", None)
            if user_role == "SUPER_ADMIN":
                resolved_tenant = requested_tenant or user_tenant_id
            else:
                if requested_tenant and user_tenant_id and requested_tenant != user_tenant_id:
                    return JsonResponse(
                        {
                            "ok": False,
                            "error": "Cross-tenant access denied by SWANNEXA TenantIsolationMiddleware.",
                        },
                        status=403,
                    )
                resolved_tenant = user_tenant_id
        else:
            resolved_tenant = requested_tenant

        request.tenant_id = resolved_tenant
        token = _active_tenant_id.set(resolved_tenant)
        try:
            response = self.get_response(request)
        finally:
            if token is not None:
                _active_tenant_id.reset(token)
        return response
