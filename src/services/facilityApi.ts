/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getAuthHeaders, getAuthToken } from '../utils/authSession';

export class FacilityApiError extends Error {
  status: number;
  details?: any;
  constructor(message: string, status: number, details?: any) {
    super(message);
    this.name = 'FacilityApiError';
    this.status = status;
    this.details = details;
  }
}

export interface Building {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  address: string;
  totalFloors: number;
  description: string;
  isActive: boolean;
  createdAt?: string;
}

export interface Floor {
  id: string;
  organizationId?: string;
  buildingId: string;
  buildingName?: string;
  floorNumber: number;
  name: string;
  notes?: string;
}

export interface FacilityFeature {
  id: string;
  featureKey: string;
  featureLabel: string;
  featureValue: string;
}

export interface AvailabilityRule {
  id: string;
  dayOfWeek: number;
  openTime: string;
  closeTime: string;
  maxBookingMinutes: number;
  minNoticeMinutes: number;
  cancellationCutoffMinutes: number;
  isActive: boolean;
}

export interface Facility {
  id: string;
  organizationId: string;
  buildingId: string;
  buildingName: string;
  buildingCode: string;
  floorId: string;
  floorName: string;
  floorNumber: number;
  code: string;
  name: string;
  facilityType: string;
  capacity: number;
  areaSqft: number;
  bufferBeforeMins: number;
  bufferAfterMins: number;
  requiresApproval: boolean;
  hourlyCostInr: number;
  status: 'AVAILABLE' | 'MAINTENANCE' | 'UNAVAILABLE';
  description: string;
  accessibilityNotes: string;
  isActive: boolean;
  features: FacilityFeature[];
  availabilityRules: AvailabilityRule[];
  createdAt?: string;
  updatedAt?: string;
}

export interface EquipmentResource {
  id: string;
  organizationId?: string;
  code: string;
  name: string;
  category: string;
  totalQuantity: number;
  allocatedQuantity?: number;
  availableQuantity?: number;
  unitLabel: string;
  isPortable: boolean;
  defaultFacilityId?: string;
  status: 'AVAILABLE' | 'MAINTENANCE' | 'RETIRED';
  notes?: string;
}

export interface FacilityBookingResource {
  id?: string;
  resourceId: string;
  quantity: number;
  name?: string;
  code?: string;
  category?: string;
  unitLabel?: string;
}

export interface FacilityApprovalStep {
  id: string;
  stepOrder: number;
  approverId: string;
  approverName: string;
  approverRole: string;
  decision: string;
  remarks: string;
  decidedAt?: string;
  createdAt?: string;
}

export interface FacilityAttachment {
  id: string;
  organizationId?: string;
  entityType?: string;
  entityId?: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  storageProvider: 'S3' | 'LOCAL_VAULT';
  uploadedBy?: string;
  createdAt?: string;
}

export interface FacilityBooking {
  id: string;
  organizationId: string;
  referenceCode: string;
  seriesId?: string;
  facilityId: string;
  facilityName: string;
  facilityCode: string;
  facilityType: string;
  buildingName: string;
  requestingUserId: string;
  requestingUserName: string;
  requestingUserEmail: string;
  title: string;
  description: string;
  startTime: string;
  endTime: string;
  bufferBeforeMins: number;
  bufferAfterMins: number;
  participantCount: number;
  priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  allocationMode: 'AI' | 'MANUAL' | 'ADMIN_OVERRIDE';
  overrideReason?: string;
  status: 'CONFIRMED' | 'PENDING_APPROVAL' | 'REJECTED' | 'CANCELLED' | 'COMPLETED';
  recurrenceRule?: {
    frequency?: 'NONE' | 'DAILY' | 'WEEKLY' | 'BIWEEKLY';
    occurrences?: number;
  };
  aiSuggestionId?: string;
  cancellationReason?: string;
  cancelledBy?: string;
  cancelledAt?: string;
  resources: FacilityBookingResource[];
  approvalHistory: FacilityApprovalStep[];
  attachments: FacilityAttachment[];
  createdAt?: string;
  updatedAt?: string;
}

export interface AvailabilitySlotItem {
  facilityId: string;
  facilityCode: string;
  facilityName: string;
  facilityType: string;
  capacity: number;
  buildingName: string;
  available: boolean;
  conflicts: string[];
  bufferBeforeMins: number;
  bufferAfterMins: number;
}

export interface AiRecommendationItem {
  facility: Facility;
  score: number;
  available: boolean;
  breakdown: Record<string, number>;
  reasons: string[];
  conflicts: string[];
}

export interface AiSuggestionResponse {
  ok: boolean;
  suggestionId: string;
  recommendations: AiRecommendationItem[];
  alternativeSlots: Array<{
    facilityId: string;
    facilityName: string;
    facilityCode: string;
    startTime: string;
    endTime: string;
  }>;
  conflictExplanations?: string[];
  parsedConstraints?: {
    facilityType?: string;
    minCapacity?: number;
    equipmentKeywords?: string[];
    timeHint?: string;
    confidence?: string;
  } | null;
  aiNarrative?: {
    summary: string;
    topPickReason: string;
    alternativeGuidance: string;
    poweredBy?: string;
  };
  advisoryOnlyNotice?: string;
}

export interface MaintenanceBlock {
  id: string;
  organizationId: string;
  facilityId: string;
  facilityName?: string;
  facilityCode?: string;
  title: string;
  maintenanceType: 'PREVENTIVE' | 'REPAIR' | 'UPGRADE' | 'INSPECTION' | 'EMERGENCY';
  startTime: string;
  endTime: string;
  assignedTo: string;
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  notes: string;
  createdBy?: string;
  createdAt?: string;
}

export interface UtilizationAnalytics {
  totalFacilities: number;
  totalBookings: number;
  totalBookedHours: number;
  averageUtilizationPct: number;
  activeMaintenanceBlocks: number;
  statusBreakdown: Record<string, number>;
  allocationModeBreakdown: Record<string, number>;
  facilityBreakdown: Array<{
    facilityId: string;
    code: string;
    name: string;
    facilityType: string;
    capacity: number;
    status: string;
    bookedHours: number;
    utilizationPct: number;
  }>;
  peakHours: Array<{ hour: string; bookings: number }>;
  equipmentBreakdown: Array<{
    resourceId: string;
    name: string;
    category: string;
    totalQuantity: number;
    bookingsCount: number;
    unitsAllocated: number;
  }>;
}

export interface FacilityNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  read: boolean;
  createdAt: string;
}

export interface FacilityAuditEntry {
  id: string;
  event: string;
  actorId: string;
  actorRole: string;
  organizationId: string;
  resourceType: string;
  resourceId: string;
  ipAddress?: string;
  details: Record<string, any>;
  createdAt: string;
}

export interface FacilitySettings {
  organizationId: string;
  scoringWeights: {
    capacityFit: number;
    equipmentMatch: number;
    availability: number;
    buildingProximity: number;
    utilizationBalance: number;
  };
  defaultBufferBeforeMins: number;
  defaultBufferAfterMins: number;
  defaultCancellationCutoffMins: number;
  requireApprovalForAll: boolean;
  allowAdminOverride: boolean;
  updatedBy?: string;
  updatedAt?: string;
}

export interface FacilityRealtimeEvent {
  type: 'FACILITY_EVENT' | 'AUTH_OK' | 'PONG';
  organizationId?: string;
  event?: string;
  entityType?: string;
  entityId?: string;
  facilityId?: string;
  title?: string;
  message?: string;
  timestamp?: string;
}

function withOrgQuery(params: Record<string, string | number | undefined>, orgId?: string): string {
  const qs = new URLSearchParams();
  if (orgId) qs.set('organizationId', orgId);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      qs.set(k, String(v));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

async function apiJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = {
    ...getAuthHeaders(),
    ...(init.headers && !(init.headers instanceof Headers) && !Array.isArray(init.headers)
      ? (init.headers as Record<string, string>)
      : {}),
  };
  const res = await fetch(url, { ...init, headers });
  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text || 'Unexpected response format' };
  }
  if (!res.ok) {
    throw new FacilityApiError(
      data?.error || data?.message || `Request failed (${res.status})`,
      res.status,
      data
    );
  }
  return data as T;
}

export const facilityApi = {
  // Buildings & Floors
  listBuildings(orgId?: string) {
    return apiJson<{ ok: boolean; items: Building[] }>(`/api/buildings${withOrgQuery({}, orgId)}`);
  },
  createBuilding(payload: Partial<Building>, orgId?: string) {
    return apiJson<{ ok: boolean; building: Building }>(`/api/buildings`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, organizationId: orgId }),
    });
  },
  updateBuilding(id: string, payload: Partial<Building>, orgId?: string) {
    return apiJson<{ ok: boolean }>(`/api/buildings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...payload, organizationId: orgId }),
    });
  },
  listFloors(buildingId?: string, orgId?: string) {
    return apiJson<{ ok: boolean; items: Floor[] }>(`/api/floors${withOrgQuery({ buildingId }, orgId)}`);
  },
  createFloor(payload: { buildingId: string; floorNumber: number; name: string; notes?: string }, orgId?: string) {
    return apiJson<{ ok: boolean; floor: Floor }>(`/api/floors`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, organizationId: orgId }),
    });
  },

  // Facilities
  listFacilities(
    filters: { q?: string; type?: string; status?: string; buildingId?: string; minCapacity?: number; sortBy?: string; page?: number; limit?: number } = {},
    orgId?: string
  ) {
    return apiJson<{ ok: boolean; items: Facility[]; total: number; page: number; limit: number }>(
      `/api/facilities${withOrgQuery(filters, orgId)}`
    );
  },
  getFacility(id: string, orgId?: string) {
    return apiJson<{ ok: boolean; facility: Facility }>(`/api/facilities/${encodeURIComponent(id)}${withOrgQuery({}, orgId)}`);
  },
  createFacility(payload: Record<string, any>, orgId?: string) {
    return apiJson<{ ok: boolean; facility: Facility }>(`/api/facilities`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, organizationId: orgId }),
    });
  },
  updateFacility(id: string, payload: Record<string, any>, orgId?: string) {
    return apiJson<{ ok: boolean; facility: Facility }>(`/api/facilities/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...payload, organizationId: orgId }),
    });
  },

  // Availability
  checkAvailability(params: { facilityId?: string; startTime: string; endTime: string }, orgId?: string) {
    return apiJson<{ ok: boolean; available?: boolean; conflicts?: string[]; items?: AvailabilitySlotItem[] }>(
      `/api/availability${withOrgQuery(params, orgId)}`
    );
  },

  // Bookings
  listBookings(
    filters: { facilityId?: string; status?: string; userId?: string; q?: string; from?: string; to?: string; page?: number; limit?: number } = {},
    orgId?: string
  ) {
    return apiJson<{ ok: boolean; items: FacilityBooking[]; total: number }>(
      `/api/bookings${withOrgQuery(filters, orgId)}`
    );
  },
  createBooking(payload: Record<string, any>, orgId?: string) {
    const idempotencyKey = `bk-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    return apiJson<{ ok: boolean; booking: FacilityBooking; occurrencesCreated?: number; seriesId?: string }>(`/api/bookings`, {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ ...payload, organizationId: orgId, idempotencyKey }),
    });
  },
  updateBooking(id: string, payload: Record<string, any>, orgId?: string) {
    return apiJson<{ ok: boolean; booking: FacilityBooking }>(`/api/bookings/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...payload, organizationId: orgId }),
    });
  },
  approveBooking(id: string, payload: { remarks?: string; overridePolicy?: boolean; overrideReason?: string } = {}, orgId?: string) {
    return apiJson<{ ok: boolean; booking: FacilityBooking }>(`/api/bookings/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, organizationId: orgId }),
    });
  },
  rejectBooking(id: string, remarks: string, orgId?: string) {
    return apiJson<{ ok: boolean; booking: FacilityBooking }>(`/api/bookings/${encodeURIComponent(id)}/reject`, {
      method: 'POST',
      body: JSON.stringify({ remarks, organizationId: orgId }),
    });
  },
  cancelBooking(id: string, reason: string, orgId?: string) {
    return apiJson<{ ok: boolean; booking: FacilityBooking }>(`/api/bookings/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason, organizationId: orgId }),
    });
  },
  async downloadBookingIcs(id: string, filename = 'booking.ics', orgId?: string) {
    const res = await fetch(`/api/bookings/${encodeURIComponent(id)}/ics${withOrgQuery({}, orgId)}`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok) throw new FacilityApiError('Unable to export calendar invite.', res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // AI Recommendations & NL Search
  getAiSuggestions(payload: {
    startTime: string;
    endTime: string;
    participantCount?: number;
    facilityType?: string;
    requiredResources?: Array<{ resourceId: string; quantity: number }>;
    preferredBuildingId?: string;
    promptText?: string;
  }, orgId?: string) {
    return apiJson<AiSuggestionResponse>(`/api/ai/suggestions`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, organizationId: orgId }),
    });
  },
  nlSearch(query: string, orgId?: string) {
    return apiJson<{ ok: boolean; parsed: any }>(`/api/ai/nl-search`, {
      method: 'POST',
      body: JSON.stringify({ query, organizationId: orgId }),
    });
  },

  // Equipment / Resources
  listResources(filters: { q?: string; category?: string; startTime?: string; endTime?: string } = {}, orgId?: string) {
    return apiJson<{ ok: boolean; items: EquipmentResource[] }>(`/api/resources${withOrgQuery(filters, orgId)}`);
  },
  createResource(payload: Record<string, any>, orgId?: string) {
    return apiJson<{ ok: boolean; resource: EquipmentResource }>(`/api/resources`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, organizationId: orgId }),
    });
  },
  updateResource(id: string, payload: Record<string, any>, orgId?: string) {
    return apiJson<{ ok: boolean }>(`/api/resources/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...payload, organizationId: orgId }),
    });
  },

  // Maintenance
  listMaintenance(orgId?: string) {
    return apiJson<{ ok: boolean; items: MaintenanceBlock[] }>(`/api/maintenance${withOrgQuery({}, orgId)}`);
  },
  createMaintenance(payload: Record<string, any>, orgId?: string) {
    return apiJson<{ ok: boolean; blockId: string; impactedBookings: any[] }>(`/api/maintenance`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, organizationId: orgId }),
    });
  },
  updateMaintenance(id: string, payload: { status: string; notes?: string }, orgId?: string) {
    return apiJson<{ ok: boolean }>(`/api/maintenance/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...payload, organizationId: orgId }),
    });
  },

  // Analytics
  getUtilizationAnalytics(orgId?: string) {
    return apiJson<{
      ok: boolean;
      analytics: UtilizationAnalytics;
      aiInsights?: { headline: string; observations: string[]; recommendation: string };
    }>(`/api/analytics/utilization${withOrgQuery({}, orgId)}`);
  },

  // Attachments (S3 / Private Vault + Signed Expiring Download URLs)
  listAttachments(entityType?: string, entityId?: string, orgId?: string) {
    return apiJson<{ ok: boolean; items: FacilityAttachment[]; s3Configured: boolean }>(
      `/api/facility-attachments${withOrgQuery({ entityType, entityId }, orgId)}`
    );
  },
  uploadAttachment(payload: { entityType: string; entityId: string; originalFilename: string; dataBase64: string }, orgId?: string) {
    return apiJson<{ ok: boolean; attachment: FacilityAttachment }>(`/api/facility-attachments`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, organizationId: orgId }),
    });
  },
  getSignedAttachmentUrl(id: string, orgId?: string) {
    return apiJson<{ ok: boolean; url: string; storageProvider: string; expiresInSeconds: number; originalFilename: string }>(
      `/api/facility-attachments/${encodeURIComponent(id)}/signed-url${withOrgQuery({}, orgId)}`
    );
  },
  deleteAttachment(id: string, orgId?: string) {
    return apiJson<{ ok: boolean }>(`/api/facility-attachments/${encodeURIComponent(id)}${withOrgQuery({}, orgId)}`, {
      method: 'DELETE',
    });
  },

  // Notifications, Audit, Settings
  listNotifications(orgId?: string) {
    return apiJson<{ ok: boolean; items: FacilityNotification[] }>(`/api/facility-notifications${withOrgQuery({}, orgId)}`);
  },
  markNotificationRead(id: string) {
    return apiJson<{ ok: boolean }>(`/api/facility-notifications/${encodeURIComponent(id)}/read`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    });
  },
  listAuditLogs(q?: string, orgId?: string) {
    return apiJson<{ ok: boolean; items: FacilityAuditEntry[] }>(`/api/facility-audit-logs${withOrgQuery({ q }, orgId)}`);
  },
  getSettings(orgId?: string) {
    return apiJson<{
      ok: boolean;
      settings: FacilitySettings;
      s3StorageStatus: { configured: boolean; bucket: string; region: string };
    }>(`/api/facility-settings${withOrgQuery({}, orgId)}`);
  },
  updateSettings(payload: Partial<FacilitySettings>, orgId?: string) {
    return apiJson<{ ok: boolean }>(`/api/facility-settings`, {
      method: 'PATCH',
      body: JSON.stringify({ ...payload, organizationId: orgId }),
    });
  },
};

export function connectFacilityRealtime(
  onEvent: (event: FacilityRealtimeEvent) => void,
  onStatusChange?: (status: 'CONNECTED' | 'RECONNECTING' | 'DISCONNECTED') => void
): () => void {
  let closedByCaller = false;
  let socket: WebSocket | null = null;
  let pingTimer: number | null = null;
  let reconnectTimer: number | null = null;

  const connect = () => {
    if (closedByCaller || typeof window === 'undefined') return;
    const token = getAuthToken();
    if (!token) {
      onStatusChange?.('DISCONNECTED');
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/facilities`;
    try {
      socket = new WebSocket(wsUrl);
    } catch {
      onStatusChange?.('DISCONNECTED');
      return;
    }

    socket.onopen = () => {
      socket?.send(JSON.stringify({ type: 'AUTH', token }));
      if (pingTimer) window.clearInterval(pingTimer);
      pingTimer = window.setInterval(() => {
        if (socket?.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'PING' }));
        }
      }, 25_000);
    };

    socket.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data) as FacilityRealtimeEvent;
        if (msg.type === 'AUTH_OK') {
          onStatusChange?.('CONNECTED');
        } else if (msg.type === 'FACILITY_EVENT') {
          onEvent(msg);
        }
      } catch {
        // Ignore malformed frames
      }
    };

    socket.onclose = () => {
      if (pingTimer) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
      if (!closedByCaller) {
        onStatusChange?.('RECONNECTING');
        reconnectTimer = window.setTimeout(connect, 4000);
      } else {
        onStatusChange?.('DISCONNECTED');
      }
    };

    socket.onerror = () => {
      socket?.close();
    };
  };

  connect();

  return () => {
    closedByCaller = true;
    if (pingTimer) window.clearInterval(pingTimer);
    if (reconnectTimer) window.clearTimeout(reconnectTimer);
    socket?.close();
  };
}
