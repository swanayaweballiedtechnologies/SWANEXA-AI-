"""Campus Navigation Dijkstra shortest-path route solver, QR anchor lookup & Events API."""
import heapq
from rest_framework import permissions, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsInstitutionAdminOrSuperAdmin, TenantScopedViewSetMixin
from .models import CampusNavEdge, CampusNavNode, InstitutionalEvent


class CampusNavNodeSerializer(serializers.ModelSerializer):
    class Meta:
        model = CampusNavNode
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class CampusNavEdgeSerializer(serializers.ModelSerializer):
    class Meta:
        model = CampusNavEdge
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class InstitutionalEventSerializer(serializers.ModelSerializer):
    class Meta:
        model = InstitutionalEvent
        fields = "__all__"
        read_only_fields = ["id", "institution", "created_at", "updated_at"]


class CampusNavNodeViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = CampusNavNode.objects.all()
    serializer_class = CampusNavNodeSerializer
    filterset_fields = ["building_name", "floor_label", "node_type"]

    def get_permissions(self):
        if self.action in ["list", "retrieve", "qr_lookup"]:
            return [permissions.IsAuthenticated()]
        return [IsInstitutionAdminOrSuperAdmin()]

    @action(detail=False, methods=["get"], url_path="qr/(?P<slug>[^/.]+)")
    def qr_lookup(self, request, slug=None):
        tenant_id = self.get_active_tenant_id()
        node = CampusNavNode.objects.filter(institution_id=tenant_id, qr_code_slug=slug).first()
        if not node:
            return Response({"error": "QR navigation point not found."}, status=status.HTTP_404_NOT_FOUND)
        return Response(CampusNavNodeSerializer(node).data)


class CampusNavEdgeViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = CampusNavEdge.objects.all()
    serializer_class = CampusNavEdgeSerializer

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [permissions.IsAuthenticated()]
        return [IsInstitutionAdminOrSuperAdmin()]


class ComputeCampusRouteView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        tenant_id = getattr(request, "tenant_id", None) or getattr(request.user, "institution_id", None)
        from_id = request.data.get("from_node_id")
        to_id = request.data.get("to_node_id")
        accessible_only = bool(request.data.get("accessible_only", False))
        if not from_id or not to_id:
            return Response({"error": "from_node_id and to_node_id are required."}, status=status.HTTP_400_BAD_REQUEST)

        edges = CampusNavEdge.objects.filter(institution_id=tenant_id)
        if accessible_only:
            edges = edges.filter(is_accessible=True)

        graph: dict[str, list[tuple[str, float]]] = {}
        for edge in edges:
            dist = float(edge.distance_meters)
            graph.setdefault(edge.from_node_id, []).append((edge.to_node_id, dist))
            graph.setdefault(edge.to_node_id, []).append((edge.from_node_id, dist))

        pq: list[tuple[float, str]] = [(0.0, from_id)]
        distances: dict[str, float] = {from_id: 0.0}
        previous: dict[str, str | None] = {from_id: None}

        while pq:
            cur_dist, cur = heapq.heappop(pq)
            if cur == to_id:
                break
            if cur_dist > distances.get(cur, float("inf")):
                continue
            for nxt, weight in graph.get(cur, []):
                cand = cur_dist + weight
                if cand < distances.get(nxt, float("inf")):
                    distances[nxt] = cand
                    previous[nxt] = cur
                    heapq.heappush(pq, (cand, nxt))

        if to_id not in distances:
            return Response({"ok": False, "error": "No walkable path found between selected campus nodes."}, status=status.HTTP_404_NOT_FOUND)

        path_ids: list[str] = []
        cursor: str | None = to_id
        while cursor is not None:
            path_ids.append(cursor)
            cursor = previous.get(cursor)
        path_ids.reverse()
        nodes_map = {n.id: CampusNavNodeSerializer(n).data for n in CampusNavNode.objects.filter(id__in=path_ids)}
        return Response(
            {
                "ok": True,
                "total_distance_meters": round(distances[to_id], 2),
                "path": [nodes_map[nid] for nid in path_ids if nid in nodes_map],
            }
        )


class InstitutionalEventViewSet(TenantScopedViewSetMixin, viewsets.ModelViewSet):
    queryset = InstitutionalEvent.objects.all()
    serializer_class = InstitutionalEventSerializer
    filterset_fields = ["category", "approval_status"]

    def get_permissions(self):
        if self.action in ["list", "retrieve"]:
            return [permissions.IsAuthenticated()]
        return [IsInstitutionAdminOrSuperAdmin()]
