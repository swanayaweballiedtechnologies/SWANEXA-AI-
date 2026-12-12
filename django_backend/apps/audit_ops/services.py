"""Audit logging service helper capturing actor, tenant, IP address, and metadata."""
from .models import AuditLog


def _client_ip(request) -> str | None:
    if request is None:
        return None
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR")


def record_audit_event(
    request,
    module_name: str,
    action: str,
    entity_type: str = "",
    entity_id: str = "",
    details: str = "",
    metadata: dict | None = None,
    actor_override=None,
) -> AuditLog:
    actor = actor_override or getattr(request, "user", None)
    is_auth = bool(actor and getattr(actor, "is_authenticated", False))
    tenant_id = getattr(request, "tenant_id", None) or (getattr(actor, "institution_id", None) if is_auth else None)

    return AuditLog.objects.create(
        institution_id=tenant_id,
        actor_user=actor if is_auth else None,
        actor_name=(getattr(actor, "full_name", "") or getattr(actor, "username", "SYSTEM")) if is_auth else "ANONYMOUS",
        actor_role=getattr(actor, "role", "SYSTEM") if is_auth else "ANONYMOUS",
        module_name=module_name,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        ip_address=_client_ip(request),
        details=details,
        metadata_json=metadata or {},
    )
