"""Serializers for authentication, registration, profile lookup, and password management."""
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from rest_framework import serializers
from rest_framework_simplejwt.tokens import RefreshToken

from apps.tenancy.models import Institution
from .models import SwanexaUser, UserRole


class UserProfileSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(source="institution.name", read_only=True)

    class Meta:
        model = SwanexaUser
        fields = [
            "id",
            "legacy_id",
            "username",
            "email",
            "full_name",
            "role",
            "institution",
            "institution_name",
            "campus",
            "department_code",
            "employee_or_student_id",
            "phone",
            "whatsapp_phone",
            "preferred_course_id",
            "is_demo",
            "email_verified",
            "status",
            "date_joined",
        ]
        read_only_fields = ["id", "legacy_id", "email_verified", "date_joined"]


class RegisterUserSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    full_name = serializers.CharField(max_length=255)
    role = serializers.ChoiceField(
        choices=[
            (UserRole.STUDENT, "Student"),
            (UserRole.ALUMNI, "Alumni"),
            (UserRole.PARENT, "Parent"),
            (UserRole.EMPLOYER, "Employer"),
        ],
        default=UserRole.STUDENT,
    )
    tenant_id = serializers.CharField(required=False, allow_blank=True)
    phone = serializers.CharField(required=False, allow_blank=True, default="")

    def validate_password(self, value: str) -> str:
        validate_password(value)
        return value

    def create(self, validated_data: dict) -> SwanexaUser:
        tenant_id = validated_data.pop("tenant_id", "")
        institution = Institution.objects.filter(id=tenant_id).first() if tenant_id else Institution.objects.first()
        user = SwanexaUser.objects.create_user(
            username=validated_data["username"],
            email=validated_data["email"],
            password=validated_data["password"],
            full_name=validated_data["full_name"],
            role=validated_data["role"],
            institution=institution,
            phone=validated_data.get("phone", ""),
        )
        return user


class LoginSerializer(serializers.Serializer):
    username_or_email = serializers.CharField()
    password = serializers.CharField(write_only=True)
    tenant_id = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs: dict) -> dict:
        identifier = attrs["username_or_email"].strip()
        password = attrs["password"]
        tenant_id = (attrs.get("tenant_id") or "").strip()

        candidate = SwanexaUser.objects.filter(username__iexact=identifier).first()
        if candidate is None:
            candidate = SwanexaUser.objects.filter(email__iexact=identifier).first()

        if candidate is None:
            raise serializers.ValidationError("Invalid username/email or password.")

        user = authenticate(username=candidate.username, password=password)
        if user is None or not user.is_active or user.status != "ACTIVE":
            raise serializers.ValidationError("Invalid credentials or inactive account.")

        if tenant_id and user.role != UserRole.SUPER_ADMIN and user.institution_id != tenant_id:
            raise serializers.ValidationError("Account does not belong to the selected institution.")

        refresh = RefreshToken.for_user(user)
        refresh["role"] = user.role
        refresh["tenant_id"] = user.institution_id or ""
        return {
            "user": user,
            "access": str(refresh.access_token),
            "refresh": str(refresh),
        }


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_new_password(self, value: str) -> str:
        validate_password(value)
        return value
