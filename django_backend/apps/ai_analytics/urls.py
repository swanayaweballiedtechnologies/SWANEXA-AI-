"""URL routes for AI Analytics & Executive KPI module."""
from django.urls import path
from .views import AiInsightProxyView, InstitutionalKpiDashboardView

urlpatterns = [
    path("kpis/", InstitutionalKpiDashboardView.as_view(), name="institutional-kpis"),
    path("insights/", AiInsightProxyView.as_view(), name="ai-insights"),
]
