"""API views for Multi-Institution Management, Campuses, and SaaS Packages."""
from datetime import timedelta
from django.utils import timezone
from rest_framework import generics, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsInstitutionAdminOrSuperAdmin, IsSuperAdmin
from apps.audit_ops.services import record_audit_event
from .models import Campus, CommercialPackage, Institution, PACKAGE_PRICES_INR, QuoteEnquiry, TenantStatus, TrialRequest
from .serializers import (
    CampusSerializer,
    InstitutionSerializer,
    PublicInstitutionSerializer,
    QuoteEnquirySerializer,
    TrialRequestSerializer,
)


class PublicInstitutionDirectoryView(generics.ListAPIView):
    """Public directory of active SWANNEXA institutions for sign-in tenant selection."""

    permission_classes = [permissions.AllowAny]
    serializer_class = PublicInstitutionSerializer
    queryset = Institution.objects.filter(status__in=[TenantStatus.ACTIVE, TenantStatus.TRIAL_ACTIVE])


class CommercialPackagesView(APIView):
    """Returns SWANNEXA AI finalized commercial licensing packages."""

    permission_classes = [permissions.AllowAny]

    def get(self, _request):
        return Response(
            {
                "currency": "INR",
                "packages": [
                    {
                        "code": CommercialPackage.MONTHLY_SAAS,
                        "name": "Monthly SaaS Subscription",
                        "price_inr": PACKAGE_PRICES_INR[CommercialPackage.MONTHLY_SAAS],
                        "billing": "per month",
                    },
                    {
                        "code": CommercialPackage.INSTITUTIONAL_SALES,
                        "name": "Institutional Sales Package",
                        "price_inr": PACKAGE_PRICES_INR[CommercialPackage.INSTITUTIONAL_SALES],
                        "billing": "onboarding + deployment license",
                    },
                    {
                        "code": CommercialPackage.ENTERPRISE_WHITELABEL,
                        "name": "Enterprise White-Label License",
                        "price_inr": PACKAGE_PRICES_INR[CommercialPackage.ENTERPRISE_WHITELABEL],
                        "billing": "enterprise dedicated deployment",
                    },
                ],
            }
        )


class TrialRequestCreateView(generics.CreateAPIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "public_enquiry"
    serializer_class = TrialRequestSerializer


class QuoteEnquiryCreateView(generics.CreateAPIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "public_enquiry"
    serializer_class = QuoteEnquirySerializer


class InstitutionViewSet(viewsets.ModelViewSet):
    serializer_class = InstitutionSerializer
    filterset_fields = ["institution_type", "package_type", "status", "environment_mode"]
    search_fields = ["name", "institution_code", "official_email", "city"]

    def get_permissions(self):
        if self.action in ["create", "destroy", "activate", "suspend", "approve_trial"]:
            return [IsSuperAdmin()]
        return [IsInstitutionAdminOrSuperAdmin()]

    def get_queryset(self):
        user = self.request.user
        if getattr(user, "role", "") == "SUPER_ADMIN":
            return Institution.objects.all()
        return Institution.objects.filter(id=user.institution_id)

    @action(detail=True, methods=["post"])
    def activate(self, request, pk=None):
        institution = self.get_object()
        institution.status = TenantStatus.ACTIVE
        institution.save(update_fields=["status", "updated_at"])
        record_audit_event(request, "TENANCY", "ACTIVATE_INSTITUTION", "Institution", institution.id)
        return Response(InstitutionSerializer(institution).data)

    @action(detail=True, methods=["post"])
    def suspend(self, request, pk=None):
        institution = self.get_object()
        institution.status = TenantStatus.SUSPENDED
        institution.save(update_fields=["status", "updated_at"])
        record_audit_event(request, "TENANCY", "SUSPEND_INSTITUTION", "Institution", institution.id)
        return Response(InstitutionSerializer(institution).data)

    @action(detail=False, methods=["post"], url_path="approve-trial/(?P<trial_id>[^/.]+)")
    def approve_trial(self, request, trial_id=None):
        trial = TrialRequest.objects.filter(id=trial_id).first()
        if not trial:
            return Response({"error": "Trial request not found."}, status=status.HTTP_404_NOT_FOUND)
        days = int(request.data.get("trial_days", 14))
        code = (trial.institution_name[:6].upper().replace(" ", "") or "INST") + trial.id[-4:].upper()
        inst = Institution.objects.create(
            institution_code=code,
            name=trial.institution_name,
            institution_type=trial.institution_type,
            package_type=trial.package_type,
            package_price_inr=PACKAGE_PRICES_INR.get(trial.package_type, 1000),
            status=TenantStatus.TRIAL_ACTIVE,
            official_email=trial.official_email,
            contact_person=trial.contact_person,
            phone=trial.phone,
            city=trial.city,
            trial_expires_at=timezone.now() + timedelta(days=days),
        )
        trial.status = "APPROVED"
        trial.provisioned_institution = inst
        trial.save(update_fields=["status", "provisioned_institution"])
        record_audit_event(request, "TENANCY", "APPROVE_TRIAL_PROVISION", "Institution", inst.id)
        return Response({"ok": True, "institution": InstitutionSerializer(inst).data}, status=status.HTTP_201_CREATED)


class CampusViewSet(viewsets.ModelViewSet):
    serializer_class = CampusSerializer
    permission_classes = [IsInstitutionAdminOrSuperAdmin]
    search_fields = ["name", "campus_code", "city"]

    def get_queryset(self):
        user = self.request.user
        if getattr(user, "role", "") == "SUPER_ADMIN":
            tenant_id = getattr(self.request, "tenant_id", None)
            return Campus.objects.filter(institution_id=tenant_id) if tenant_id else Campus.objects.all()
        return Campus.objects.filter(institution_id=user.institution_id)

    def perform_create(self, serializer):
        tenant_id = getattr(self.request, "tenant_id", None) or self.request.user.institution_id
        serializer.save(institution_id=tenant_id)
