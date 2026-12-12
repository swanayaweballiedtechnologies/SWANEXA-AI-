"""Root URL router for SWANNEXA AI Django backend."""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularRedocView, SpectacularSwaggerView

admin.site.site_header = "SWANNEXA AI — Multi-Institution ERP Console"
admin.site.site_title = "SWANNEXA AI Admin"
admin.site.index_title = "Swanaya Web Allied Technologies · Platform Administration"


def health_check(_request):
    return JsonResponse(
        {
            "ok": True,
            "service": "swanexa-django-erp",
            "version": "2.0.0",
            "organization": "Swanaya Media Enterprises",
        }
    )


urlpatterns = [
    path("health/", health_check, name="health-check"),
    path("admin/", admin.site.urls),
    # OpenAPI / Swagger / ReDoc
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),
    # Versioned REST API Modules
    path("api/v1/tenancy/", include("apps.tenancy.urls")),
    path("api/v1/accounts/", include("apps.accounts.urls")),
    path("api/v1/academics/", include("apps.academics.urls")),
    path("api/v1/facultyos/", include("apps.facultyos.urls")),
    path("api/v1/attendance/", include("apps.attendance.urls")),
    path("api/v1/fees/", include("apps.fees.urls")),
    path("api/v1/examinations/", include("apps.examinations.urls")),
    path("api/v1/lms/", include("apps.lms.urls")),
    path("api/v1/campus/", include("apps.campus.urls")),
    path("api/v1/ai-analytics/", include("apps.ai_analytics.urls")),
    path("api/v1/audit-ops/", include("apps.audit_ops.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
