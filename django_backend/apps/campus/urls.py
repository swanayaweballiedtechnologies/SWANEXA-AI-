"""URL routes for Campus Navigation and Events."""
from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import CampusNavEdgeViewSet, CampusNavNodeViewSet, ComputeCampusRouteView, InstitutionalEventViewSet

router = DefaultRouter()
router.register("nodes", CampusNavNodeViewSet, basename="campus-node")
router.register("edges", CampusNavEdgeViewSet, basename="campus-edge")
router.register("events", InstitutionalEventViewSet, basename="institutional-event")

urlpatterns = [
    path("route/", ComputeCampusRouteView.as_view(), name="campus-route"),
    path("", include(router.urls)),
]
