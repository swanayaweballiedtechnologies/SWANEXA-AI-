"""Authentication, RBAC User directory, and JWT lifecycle endpoints."""
from rest_framework import permissions, status, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from apps.audit_ops.services import record_audit_event
from .models import SwanexaUser
from .permissions import IsInstitutionAdminOrSuperAdmin, TenantScopedViewSetMixin
from .serializers import ChangePasswordSerializer, LoginSerializer, RegisterUserSerializer, UserProfileSerializer


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth_login"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        record_audit_event(request, "ACCOUNTS", "LOGIN_SUCCESS", "SwanexaUser", str(user.id), actor_override=user)
        return Response(
            {
                "ok": True,
                "token": serializer.validated_data["access"],
                "refresh": serializer.validated_data["refresh"],
                "user": UserProfileSerializer(user).data,
            }
        )


class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth_login"

    def post(self, request):
        serializer = RegisterUserSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        refresh = RefreshToken.for_user(user)
        refresh["role"] = user.role
        refresh["tenant_id"] = user.institution_id or ""
        return Response(
            {
                "ok": True,
                "token": str(refresh.access_token),
                "refresh": str(refresh),
                "user": UserProfileSerializer(user).data,
            },
            status=status.HTTP_201_CREATED,
        )


class MeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response({"authenticated": True, "user": UserProfileSerializer(request.user).data})


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get("refresh")
        if refresh_token:
            try:
                RefreshToken(refresh_token).blacklist()
            except Exception:
                pass
        return Response({"ok": True})


class ChangePasswordView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = ChangePasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        if not request.user.check_password(serializer.validated_data["current_password"]):
            return Response({"ok": False, "error": "Current password is incorrect."}, status=status.HTTP_400_BAD_REQUEST)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        record_audit_event(request, "ACCOUNTS", "PASSWORD_CHANGED", "SwanexaUser", str(request.user.id))
        return Response({"ok": True})


class UserDirectoryViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    """Institutional admin / SuperAdmin user management directory."""

    queryset = SwanexaUser.objects.select_related("institution", "campus").all()
    serializer_class = UserProfileSerializer
    permission_classes = [IsInstitutionAdminOrSuperAdmin]
    filterset_fields = ["role", "status", "is_demo", "department_code"]
    search_fields = ["username", "email", "full_name", "employee_or_student_id"]
