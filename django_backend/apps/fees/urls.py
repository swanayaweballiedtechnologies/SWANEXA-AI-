"""URL routes for Fees module."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    CondonationPolicyViewSet,
    CondonationRequestViewSet,
    FeeInvoiceViewSet,
    FeePaymentViewSet,
    FeeStructureViewSet,
)

router = DefaultRouter()
router.register("structures", FeeStructureViewSet, basename="fee-structure")
router.register("invoices", FeeInvoiceViewSet, basename="fee-invoice")
router.register("payments", FeePaymentViewSet, basename="fee-payment")
router.register("condonation-policies", CondonationPolicyViewSet, basename="condonation-policy")
router.register("condonation-requests", CondonationRequestViewSet, basename="condonation-request")

urlpatterns = [path("", include(router.urls))]
