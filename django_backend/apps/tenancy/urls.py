"""URL routes for tenancy & SaaS packages."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    CampusViewSet,
    CommercialPackagesView,
    InstitutionViewSet,
    PublicInstitutionDirectoryView,
    QuoteEnquiryCreateView,
    TrialRequestCreateView,
)

router = DefaultRouter()
router.register("institutions", InstitutionViewSet, basename="institution")
router.register("campuses", CampusViewSet, basename="campus")

urlpatterns = [
    path("public-institutions/", PublicInstitutionDirectoryView.as_view(), name="public-institutions"),
    path("packages/", CommercialPackagesView.as_view(), name="commercial-packages"),
    path("trial-requests/", TrialRequestCreateView.as_view(), name="trial-request-create"),
    path("quote-enquiries/", QuoteEnquiryCreateView.as_view(), name="quote-enquiry-create"),
    path("", include(router.urls)),
]
