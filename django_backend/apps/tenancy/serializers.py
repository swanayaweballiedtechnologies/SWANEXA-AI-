"""DRF serializers for multi-institution tenancy, campuses, and SaaS onboarding."""
from rest_framework import serializers
from .models import Institution, Campus, TrialRequest, QuoteEnquiry, PACKAGE_PRICES_INR


class CampusSerializer(serializers.ModelSerializer):
    class Meta:
        model = Campus
        fields = ["id", "institution", "campus_code", "name", "address", "city", "is_main_campus", "created_at"]
        read_only_fields = ["id", "created_at"]


class InstitutionSerializer(serializers.ModelSerializer):
    campuses = CampusSerializer(many=True, read_only=True)

    class Meta:
        model = Institution
        fields = [
            "id",
            "institution_code",
            "name",
            "institution_type",
            "package_type",
            "package_price_inr",
            "status",
            "custom_domain",
            "logo_url",
            "branding_json",
            "enabled_modules",
            "official_email",
            "contact_person",
            "phone",
            "city",
            "environment_mode",
            "trial_expires_at",
            "campuses",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "created_at", "updated_at"]

    def validate(self, attrs):
        package_type = attrs.get("package_type")
        if package_type in PACKAGE_PRICES_INR and "package_price_inr" not in attrs:
            attrs["package_price_inr"] = PACKAGE_PRICES_INR[package_type]
        return attrs


class PublicInstitutionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Institution
        fields = ["id", "institution_code", "name", "institution_type", "city", "logo_url", "status"]


class TrialRequestSerializer(serializers.ModelSerializer):
    class Meta:
        model = TrialRequest
        fields = "__all__"
        read_only_fields = ["id", "status", "provisioned_institution", "created_at"]


class QuoteEnquirySerializer(serializers.ModelSerializer):
    class Meta:
        model = QuoteEnquiry
        fields = "__all__"
        read_only_fields = ["id", "status", "created_at"]
