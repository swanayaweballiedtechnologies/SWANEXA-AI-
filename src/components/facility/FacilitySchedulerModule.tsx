/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  Eye,
  FileText,
  History,
  LayoutDashboard,
  Loader2,
  Menu,
  Moon,
  Package,
  Paperclip,
  Plus,
  Radio,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import {
  connectFacilityRealtime,
  facilityApi,
  type Building,
  type EquipmentResource,
  type Facility,
  type FacilityAttachment,
  type FacilityAuditEntry,
  type FacilityBooking,
  type FacilityNotification,
  type FacilityRealtimeEvent,
  type FacilitySettings,
  type Floor,
  type MaintenanceBlock,
  type UtilizationAnalytics,
} from '../../services/facilityApi';
import { FacilityCalendarView } from './FacilityCalendarView';
import {
  AiAllocationAssistantView,
  NewBookingView,
  type BookingPrefillDraft,
} from './FacilityAiAndBookingViews';

export type FacilityPageId =
  | 'dashboard'
  | 'smart-scheduler'
  | 'calendar'
  | 'directory'
  | 'buildings'
  | 'equipment'
  | 'new-booking'
  | 'ai-assistant'
  | 'approvals'
  | 'maintenance'
  | 'analytics'
  | 'notifications'
  | 'audit'
  | 'settings';

interface FacilitySchedulerModuleProps {
  organizationId: string;
  userRole: string;
  userName: string;
  isDarkTheme?: boolean;
  onToggleTheme?: () => void;
}

const ADMIN_ROLES = new Set(['SUPER_ADMIN', 'ADMIN', 'MD', 'PRINCIPAL', 'ACADEMIC_ADMIN']);
const MANAGER_ROLES = new Set([
  ...ADMIN_ROLES,
  'STAFF',
  'COURSE_MANAGER',
  'COURSE_DIRECTOR',
  'HOD',
  'EVENT_COORDINATOR',
  'OFFICE_STAFF',
  'EXAM_CONTROLLER',
]);

const NAV_ITEMS: Array<{ id: FacilityPageId; label: string; Icon: React.ComponentType<{ className?: string }>; managerOnly?: boolean }> = [
  { id: 'dashboard', label: 'Facility Dashboard', Icon: LayoutDashboard },
  { id: 'smart-scheduler', label: 'Smart Scheduler', Icon: Activity },
  { id: 'calendar', label: 'Calendar', Icon: Calendar },
  { id: 'directory', label: 'Facility Directory', Icon: Building2 },
  { id: 'buildings', label: 'Buildings & Floors', Icon: Building2, managerOnly: true },
  { id: 'equipment', label: 'Equipment Inventory', Icon: Package },
  { id: 'new-booking', label: 'New Booking', Icon: CalendarPlus },
  { id: 'ai-assistant', label: 'AI Allocation Assistant', Icon: Sparkles },
  { id: 'approvals', label: 'Booking Approvals', Icon: ShieldCheck, managerOnly: true },
  { id: 'maintenance', label: 'Maintenance Management', Icon: Wrench, managerOnly: true },
  { id: 'analytics', label: 'Utilization Analytics', Icon: BarChart3 },
  { id: 'notifications', label: 'Notifications', Icon: Bell },
  { id: 'audit', label: 'Audit History', Icon: History, managerOnly: true },
  { id: 'settings', label: 'System Settings', Icon: Settings, managerOnly: true },
];

export const FacilitySchedulerModule: React.FC<FacilitySchedulerModuleProps> = ({
  organizationId,
  userRole,
  userName,
  isDarkTheme,
  onToggleTheme,
}) => {
  const roleUpper = (userRole || 'STUDENT').toUpperCase();
  const isAdmin = ADMIN_ROLES.has(roleUpper);
  const canManage = MANAGER_ROLES.has(roleUpper);

  const [activePage, setActivePage] = useState<FacilityPageId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [localDark, setLocalDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : true
  );
  const effectiveDark = isDarkTheme !== undefined ? isDarkTheme : localDark;

  const toggleTheme = () => {
    if (onToggleTheme) {
      onToggleTheme();
      return;
    }
    const next = !localDark;
    setLocalDark(next);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', next);
    }
  };

  // Core Data State
  const [loading, setLoading] = useState(true);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<'CONNECTED' | 'RECONNECTING' | 'DISCONNECTED'>('DISCONNECTED');
  const [liveToast, setLiveToast] = useState<string | null>(null);

  const [buildings, setBuildings] = useState<Building[]>([]);
  const [floors, setFloors] = useState<Floor[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [resources, setResources] = useState<EquipmentResource[]>([]);
  const [bookings, setBookings] = useState<FacilityBooking[]>([]);
  const [maintenanceBlocks, setMaintenanceBlocks] = useState<MaintenanceBlock[]>([]);
  const [analytics, setAnalytics] = useState<UtilizationAnalytics | null>(null);
  const [aiInsights, setAiInsights] = useState<{ headline: string; observations: string[]; recommendation: string } | null>(null);
  const [notifications, setNotifications] = useState<FacilityNotification[]>([]);
  const [auditLogs, setAuditLogs] = useState<FacilityAuditEntry[]>([]);
  const [settings, setSettings] = useState<FacilitySettings | null>(null);
  const [s3Status, setS3Status] = useState<{ configured: boolean; bucket: string; region: string } | null>(null);

  // Booking Prefill for Smart Scheduler / AI -> New Booking handoff
  const [bookingPrefill, setBookingPrefill] = useState<BookingPrefillDraft | null>(null);

  // Directory filters
  const [dirSearch, setDirSearch] = useState('');
  const [dirType, setDirType] = useState('ALL');
  const [dirStatus, setDirStatus] = useState('ALL');
  const [dirSort, setDirSort] = useState('name');
  const [dirBuildingFilter, setDirBuildingFilter] = useState('ALL');

  // Modals & forms
  const [facilityModalOpen, setFacilityModalOpen] = useState(false);
  const [editingFacility, setEditingFacility] = useState<Facility | null>(null);
  const [facForm, setFacForm] = useState({
    buildingId: '',
    floorId: '',
    code: '',
    name: '',
    facilityType: 'CLASSROOM',
    capacity: 40,
    areaSqft: 750,
    bufferBeforeMins: 10,
    bufferAfterMins: 10,
    requiresApproval: false,
    status: 'AVAILABLE',
    description: '',
    accessibilityNotes: '',
  });

  // Building / Floor form
  const [newBldgForm, setNewBldgForm] = useState({ code: '', name: '', address: '', totalFloors: 3, description: '' });
  const [newFloorForm, setNewFloorForm] = useState({ buildingId: '', floorNumber: 1, name: '' });

  // Equipment form
  const [newEquipForm, setNewEquipForm] = useState({ code: '', name: '', category: 'AV', totalQuantity: 4, unitLabel: 'units', isPortable: true, notes: '' });
  const [equipFilter, setEquipFilter] = useState('');

  // Maintenance form
  const [maintForm, setMaintForm] = useState({
    facilityId: '',
    title: '',
    maintenanceType: 'PREVENTIVE',
    date: new Date(Date.now() + 86400_000).toISOString().slice(0, 10),
    startTime: '08:00',
    endTime: '11:00',
    assignedTo: 'Campus Engineering',
    notes: '',
  });

  // Smart Scheduler timeline date & slot window
  const [schedulerDate, setSchedulerDate] = useState(new Date().toISOString().slice(0, 10));
  const [schedulerStart, setSchedulerStart] = useState('09:00');
  const [schedulerEnd, setSchedulerEnd] = useState('11:00');

  // Audit search
  const [auditQuery, setAuditQuery] = useState('');

  // Signed attachment preview modal
  const [previewAttachment, setPreviewAttachment] = useState<{
    url: string;
    filename: string;
    mimeType: string;
    provider: string;
    expiresIn: number;
  } | null>(null);
  const [facilityAttachments, setFacilityAttachments] = useState<FacilityAttachment[]>([]);
  const [selectedFacilityForDocs, setSelectedFacilityForDocs] = useState<Facility | null>(null);

  // Approvals remarks
  const [approvalRemarks, setApprovalRemarks] = useState<Record<string, string>>({});

  // Settings draft
  const [settingsDraft, setSettingsDraft] = useState<FacilitySettings | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  const [actionMsg, setActionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadCoreData = useCallback(async () => {
    setLoading(true);
    setErrorBanner(null);
    try {
      const [bRes, fRes, facRes, rRes, bkRes, mRes, nRes, setRes] = await Promise.all([
        facilityApi.listBuildings(organizationId),
        facilityApi.listFloors(undefined, organizationId),
        facilityApi.listFacilities({ limit: 100 }, organizationId),
        facilityApi.listResources({}, organizationId),
        facilityApi.listBookings({ limit: 150 }, organizationId),
        facilityApi.listMaintenance(organizationId),
        facilityApi.listNotifications(organizationId),
        facilityApi.getSettings(organizationId),
      ]);
      setBuildings(bRes.items || []);
      setFloors(fRes.items || []);
      setFacilities(facRes.items || []);
      setResources(rRes.items || []);
      setBookings(bkRes.items || []);
      setMaintenanceBlocks(mRes.items || []);
      setNotifications(nRes.items || []);
      setSettings(setRes.settings || null);
      setSettingsDraft(setRes.settings || null);
      setS3Status(setRes.s3StorageStatus || null);

      if ((bRes.items || []).length > 0 && !newFloorForm.buildingId) {
        setNewFloorForm((p) => ({ ...p, buildingId: bRes.items[0].id }));
      }
      if ((facRes.items || []).length > 0 && !maintForm.facilityId) {
        setMaintForm((p) => ({ ...p, facilityId: facRes.items[0].id }));
      }
    } catch (err: any) {
      setErrorBanner(err?.message || 'Unable to load facility scheduler data.');
    } finally {
      setLoading(false);
    }
  }, [organizationId]);

  const loadAnalytics = useCallback(async () => {
    try {
      const res = await facilityApi.getUtilizationAnalytics(organizationId);
      setAnalytics(res.analytics);
      setAiInsights(res.aiInsights || null);
    } catch {
      // Handled gracefully
    }
  }, [organizationId]);

  const loadAuditLogs = useCallback(async () => {
    if (!canManage) return;
    try {
      const res = await facilityApi.listAuditLogs(auditQuery, organizationId);
      setAuditLogs(res.items || []);
    } catch {
      // Handled gracefully
    }
  }, [organizationId, canManage, auditQuery]);

  useEffect(() => {
    void loadCoreData();
  }, [loadCoreData]);

  useEffect(() => {
    if (activePage === 'analytics' || activePage === 'dashboard') {
      void loadAnalytics();
    }
    if (activePage === 'audit') {
      void loadAuditLogs();
    }
  }, [activePage, loadAnalytics, loadAuditLogs]);

  // Real-time WebSocket updates
  useEffect(() => {
    const disconnect = connectFacilityRealtime(
      (evt: FacilityRealtimeEvent) => {
        if (evt.message) {
          setLiveToast(evt.message);
          window.setTimeout(() => setLiveToast((prev) => (prev === evt.message ? null : prev)), 5000);
        }
        void loadCoreData();
      },
      (status) => setRealtimeStatus(status)
    );
    return disconnect;
  }, [loadCoreData]);

  const handleOpenAttachment = async (att: FacilityAttachment) => {
    try {
      const res = await facilityApi.getSignedAttachmentUrl(att.id, organizationId);
      setPreviewAttachment({
        url: res.url,
        filename: res.originalFilename || att.originalFilename,
        mimeType: att.mimeType,
        provider: res.storageProvider,
        expiresIn: res.expiresInSeconds,
      });
    } catch (err: any) {
      setActionMsg({ type: 'error', text: err?.message || 'Unable to generate expiring download URL.' });
    }
  };

  const openFacilityModal = (fac?: Facility) => {
    if (fac) {
      setEditingFacility(fac);
      setFacForm({
        buildingId: fac.buildingId,
        floorId: fac.floorId,
        code: fac.code,
        name: fac.name,
        facilityType: fac.facilityType,
        capacity: fac.capacity,
        areaSqft: fac.areaSqft,
        bufferBeforeMins: fac.bufferBeforeMins,
        bufferAfterMins: fac.bufferAfterMins,
        requiresApproval: fac.requiresApproval,
        status: fac.status,
        description: fac.description,
        accessibilityNotes: fac.accessibilityNotes,
      });
    } else {
      const defaultBldg = buildings[0]?.id || '';
      const defaultFloor = floors.find((f) => f.buildingId === defaultBldg)?.id || floors[0]?.id || '';
      setEditingFacility(null);
      setFacForm({
        buildingId: defaultBldg,
        floorId: defaultFloor,
        code: '',
        name: '',
        facilityType: 'CLASSROOM',
        capacity: 40,
        areaSqft: 800,
        bufferBeforeMins: settings?.defaultBufferBeforeMins ?? 10,
        bufferAfterMins: settings?.defaultBufferAfterMins ?? 10,
        requiresApproval: false,
        status: 'AVAILABLE',
        description: '',
        accessibilityNotes: '',
      });
    }
    setFacilityModalOpen(true);
  };

  const saveFacilityModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionMsg(null);
    try {
      if (editingFacility) {
        await facilityApi.updateFacility(editingFacility.id, facForm, organizationId);
        setActionMsg({ type: 'success', text: `Updated facility ${facForm.name}.` });
      } else {
        await facilityApi.createFacility(facForm, organizationId);
        setActionMsg({ type: 'success', text: `Created facility ${facForm.name}.` });
      }
      setFacilityModalOpen(false);
      await loadCoreData();
    } catch (err: any) {
      setActionMsg({ type: 'error', text: err?.message || 'Unable to save facility.' });
    }
  };

  const filteredDirectory = useMemo(() => {
    return facilities
      .filter((f) => {
        if (dirType !== 'ALL' && f.facilityType !== dirType) return false;
        if (dirStatus !== 'ALL' && f.status !== dirStatus) return false;
        if (dirBuildingFilter !== 'ALL' && f.buildingId !== dirBuildingFilter) return false;
        if (dirSearch.trim()) {
          const q = dirSearch.trim().toLowerCase();
          return (
            f.name.toLowerCase().includes(q) ||
            f.code.toLowerCase().includes(q) ||
            f.buildingName.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (dirSort === 'capacity_desc') return b.capacity - a.capacity;
        if (dirSort === 'capacity_asc') return a.capacity - b.capacity;
        if (dirSort === 'code') return a.code.localeCompare(b.code);
        return a.name.localeCompare(b.name);
      });
  }, [facilities, dirType, dirStatus, dirBuildingFilter, dirSearch, dirSort]);

  const pendingApprovals = useMemo(
    () => bookings.filter((b) => b.status === 'PENDING_APPROVAL'),
    [bookings]
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const visibleNav = useMemo(
    () => NAV_ITEMS.filter((item) => !item.managerOnly || canManage),
    [canManage]
  );

  const jumpToBooking = (draft: BookingPrefillDraft) => {
    setBookingPrefill(draft);
    setActivePage('new-booking');
  };

  const loadFacilityDocs = async (fac: Facility) => {
    setSelectedFacilityForDocs(fac);
    try {
      const res = await facilityApi.listAttachments('FACILITY', fac.id, organizationId);
      setFacilityAttachments(res.items || []);
    } catch {
      setFacilityAttachments([]);
    }
  };

  const handleUploadFacilityDoc = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!selectedFacilityForDocs) return;
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setActionMsg({ type: 'error', text: 'File exceeds 10 MB limit.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        try {
          await facilityApi.uploadAttachment(
            {
              entityType: 'FACILITY',
              entityId: selectedFacilityForDocs.id,
              originalFilename: file.name,
              dataBase64: reader.result,
            },
            organizationId
          );
          await loadFacilityDocs(selectedFacilityForDocs);
          setActionMsg({ type: 'success', text: `Uploaded ${file.name} securely.` });
        } catch (err: any) {
          setActionMsg({ type: 'error', text: err?.message || 'Upload failed.' });
        }
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Smart Scheduler availability computation from loaded bookings + maintenance blocks
  const smartSchedulerRows = useMemo(() => {
    const startMs = new Date(`${schedulerDate}T${schedulerStart}:00`).getTime();
    const endMs = new Date(`${schedulerDate}T${schedulerEnd}:00`).getTime();
    return facilities.map((fac) => {
      const conflicts: string[] = [];
      if (fac.status !== 'AVAILABLE') {
        conflicts.push(`Status: ${fac.status}`);
      }
      for (const m of maintenanceBlocks) {
        if (m.facilityId !== fac.id || m.status === 'COMPLETED' || m.status === 'CANCELLED') continue;
        const ms = new Date(m.startTime).getTime();
        const me = new Date(m.endTime).getTime();
        if (ms < endMs && me > startMs) conflicts.push(`Maintenance: ${m.title}`);
      }
      for (const b of bookings) {
        if (b.facilityId !== fac.id || b.status === 'CANCELLED' || b.status === 'REJECTED') continue;
        const bs = new Date(b.startTime).getTime() - (b.bufferBeforeMins || 0) * 60_000;
        const be = new Date(b.endTime).getTime() + (b.bufferAfterMins || 0) * 60_000;
        if (bs < endMs && be > startMs) conflicts.push(`${b.title} (${b.referenceCode})`);
      }
      return {
        facility: fac,
        available: conflicts.length === 0 && !Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs > startMs,
        conflicts,
      };
    });
  }, [facilities, bookings, maintenanceBlocks, schedulerDate, schedulerStart, schedulerEnd]);

  const activeTitle = NAV_ITEMS.find((n) => n.id === activePage)?.label || 'Facility Scheduler';

  return (
    <div className="flex min-h-[780px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#050918] text-slate-900 dark:text-slate-100 overflow-hidden shadow-sm">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#080E22] transition-all duration-200 ${
          sidebarCollapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        <div className="flex items-center justify-between px-4 py-4 border-b border-slate-200 dark:border-slate-800">
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <div className="text-[11px] font-mono uppercase tracking-wider text-blue-600 dark:text-blue-400">
                SWANEXA SPACES
              </div>
              <div className="text-sm font-bold truncate">Facility Allocator</div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-2 space-y-1">
          {visibleNav.map((item) => {
            const active = activePage === item.id;
            const badge =
              item.id === 'approvals' && pendingApprovals.length > 0
                ? pendingApprovals.length
                : item.id === 'notifications' && unreadCount > 0
                ? unreadCount
                : 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActivePage(item.id)}
                title={item.label}
                className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <item.Icon className="h-4 w-4 shrink-0" />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!sidebarCollapsed && badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200'
                    }`}
                  >
                    {badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {!sidebarCollapsed && (
          <div className="p-3 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
            <div className="flex items-center justify-between">
              <span>Live Sync</span>
              <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-200">
                <Radio
                  className={`h-3 w-3 ${
                    realtimeStatus === 'CONNECTED'
                      ? 'text-emerald-500'
                      : realtimeStatus === 'RECONNECTING'
                      ? 'text-amber-500'
                      : 'text-slate-400'
                  }`}
                />
                {realtimeStatus === 'CONNECTED' ? 'Online' : realtimeStatus === 'RECONNECTING' ? 'Syncing' : 'Polling'}
              </span>
            </div>
            <div className="truncate">
              Signed in: <span className="font-semibold text-slate-700 dark:text-slate-200">{userName}</span> ({roleUpper})
            </div>
          </div>
        )}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="w-72 bg-white dark:bg-[#080E22] border-r border-slate-200 dark:border-slate-800 p-4 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <span className="text-sm font-bold">Facility Allocator</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-3 space-y-1">
              {visibleNav.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActivePage(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium ${
                    activePage === item.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <item.Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
          </div>
          <div className="flex-1 bg-slate-950/60" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Module Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] px-5 py-3.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="md:hidden rounded-lg border border-slate-200 dark:border-slate-700 p-2"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">{activeTitle}</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Hybrid AI & Manual Campus Space Orchestration · Tenant {organizationId}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle Light/Dark Theme"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {effectiveDark ? <Sun className="h-3.5 w-3.5 text-amber-400" /> : <Moon className="h-3.5 w-3.5 text-slate-600" />}
              <span>{effectiveDark ? 'Light' : 'Dark'}</span>
            </button>
            <button
              type="button"
              onClick={() => void loadCoreData()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => jumpToBooking({ allocationMode: 'MANUAL' })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              New Booking
            </button>
          </div>
        </header>

        {/* Global Real-time Toast & Feedback Banners */}
        <div className="p-5 space-y-5 flex-1 overflow-y-auto">
          {liveToast && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-4 py-2.5 text-xs text-blue-900 dark:text-blue-100">
              <span className="flex items-center gap-2">
                <Radio className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                {liveToast}
              </span>
              <button type="button" onClick={() => setLiveToast(null)}><X className="h-3.5 w-3.5" /></button>
            </div>
          )}

          {errorBanner && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorBanner}</span>
            </div>
          )}

          {actionMsg && (
            <div
              className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-medium ${
                actionMsg.type === 'success'
                  ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                  : 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
              }`}
            >
              <span>{actionMsg.text}</span>
              <button type="button" onClick={() => setActionMsg(null)}><X className="h-4 w-4" /></button>
            </div>
          )}

          {/* Loading Skeleton */}
          {loading && facilities.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-28 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] animate-pulse p-4"
                />
              ))}
            </div>
          ) : (
            <>
              {/* 1. FACILITY DASHBOARD */}
              {activePage === 'dashboard' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4">
                      <div className="text-xs text-slate-500 dark:text-slate-400">Managed Facilities</div>
                      <div className="text-2xl font-bold mt-1 tabular-nums">{facilities.length}</div>
                      <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                        {facilities.filter((f) => f.status === 'AVAILABLE').length} available · {buildings.length} buildings
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4">
                      <div className="text-xs text-slate-500 dark:text-slate-400">Active Reservations</div>
                      <div className="text-2xl font-bold mt-1 tabular-nums">
                        {bookings.filter((b) => b.status === 'CONFIRMED' || b.status === 'PENDING_APPROVAL').length}
                      </div>
                      <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                        {pendingApprovals.length} awaiting approval
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4">
                      <div className="text-xs text-slate-500 dark:text-slate-400">Scheduled Maintenance</div>
                      <div className="text-2xl font-bold mt-1 tabular-nums">
                        {maintenanceBlocks.filter((m) => m.status === 'SCHEDULED' || m.status === 'IN_PROGRESS').length}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Active blackout windows</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4">
                      <div className="text-xs text-slate-500 dark:text-slate-400">Average Utilization</div>
                      <div className="text-2xl font-bold mt-1 tabular-nums">
                        {analytics ? `${analytics.averageUtilizationPct}%` : '—'}
                      </div>
                      <div className="text-[11px] text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
                        {analytics ? `${analytics.totalBookedHours} hrs reserved` : 'Calculating metrics'}
                      </div>
                    </div>
                  </div>

                  {/* Quick Actions & Upcoming Schedule */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                    <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold">Upcoming & Active Bookings</h3>
                        <button
                          type="button"
                          onClick={() => setActivePage('calendar')}
                          className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          Open Interactive Calendar →
                        </button>
                      </div>
                      {bookings.length === 0 ? (
                        <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                          No reservations scheduled yet. Use AI Assistant or New Booking to allocate a room.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {bookings.slice(0, 6).map((bk) => (
                            <div key={bk.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{bk.title}</div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                                  {bk.facilityName} ({bk.facilityCode}) · {new Date(bk.startTime).toLocaleDateString()}{' '}
                                  {new Date(bk.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </div>
                              </div>
                              <div className="flex items-center gap-3 text-xs">
                                <span className="font-mono text-[11px] text-slate-400">{bk.allocationMode}</span>
                                <span
                                  className={`font-semibold ${
                                    bk.status === 'CONFIRMED'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : bk.status === 'PENDING_APPROVAL'
                                      ? 'text-amber-600 dark:text-amber-400'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  {bk.status}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-5 space-y-3">
                      <h3 className="text-sm font-bold">Hybrid Allocation Modes</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        Combine intelligent facility scoring with deterministic manual control.
                      </p>
                      <button
                        type="button"
                        onClick={() => setActivePage('ai-assistant')}
                        className="w-full flex items-center justify-between rounded-xl border border-violet-200 dark:border-violet-800 bg-violet-50/70 dark:bg-violet-950/30 p-3.5 text-left hover:border-violet-500 transition-colors"
                      >
                        <div>
                          <div className="text-xs font-bold text-violet-900 dark:text-violet-100 flex items-center gap-1.5">
                            <Sparkles className="h-3.5 w-3.5" /> AI Mode Assistant
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                            Rank rooms by capacity, equipment & alternative times
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 text-violet-500" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActivePage('smart-scheduler')}
                        className="w-full flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/50 p-3.5 text-left hover:border-blue-500 transition-colors"
                      >
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            <Activity className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" /> Manual Smart Matrix
                          </div>
                          <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                            Inspect live facility availability before booking
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* 2. SMART SCHEDULER */}
              {activePage === 'smart-scheduler' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4 flex flex-wrap items-end gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Date</label>
                      <input
                        type="date"
                        value={schedulerDate}
                        onChange={(e) => setSchedulerDate(e.target.value)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Window Start</label>
                      <input
                        type="time"
                        value={schedulerStart}
                        onChange={(e) => setSchedulerStart(e.target.value)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">Window End</label>
                      <input
                        type="time"
                        value={schedulerEnd}
                        onChange={(e) => setSchedulerEnd(e.target.value)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div className="ml-auto text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {smartSchedulerRows.filter((r) => r.available).length} of {smartSchedulerRows.length} facilities clear for selected window
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {smartSchedulerRows.map(({ facility, available, conflicts }) => (
                      <div
                        key={facility.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-mono text-blue-600 dark:text-blue-400">{facility.code}</span>
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                                available ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {available ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                              {available ? 'Available Now' : 'Occupied / Blocked'}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold mt-1">{facility.name}</h4>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {facility.buildingName} · {facility.facilityType} · {facility.capacity} seats
                          </div>
                          {conflicts.length > 0 && (
                            <div className="mt-2 space-y-1 text-[11px] text-rose-700 dark:text-rose-300">
                              {conflicts.map((c, idx) => (
                                <div key={idx}>• {c}</div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() =>
                              jumpToBooking({
                                facilityId: facility.id,
                                startTime: new Date(`${schedulerDate}T${schedulerStart}:00`).toISOString(),
                                endTime: new Date(`${schedulerDate}T${schedulerEnd}:00`).toISOString(),
                                allocationMode: available ? 'MANUAL' : isAdmin ? 'ADMIN_OVERRIDE' : 'MANUAL',
                              })
                            }
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                              available
                                ? 'bg-blue-600 hover:bg-blue-700 text-white'
                                : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {available ? 'Reserve Slot' : isAdmin ? 'Override / Inspect' : 'Book Alternative'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 3. CALENDAR */}
              {activePage === 'calendar' && (
                <FacilityCalendarView
                  facilities={facilities}
                  bookings={bookings}
                  maintenanceBlocks={maintenanceBlocks}
                  organizationId={organizationId}
                  canManage={canManage}
                  onRefresh={loadCoreData}
                  onQuickCreateAt={(fid, startIso, endIso) =>
                    jumpToBooking({ facilityId: fid, startTime: startIso, endTime: endIso, allocationMode: 'MANUAL' })
                  }
                />
              )}

              {/* 4. FACILITY DIRECTORY */}
              {activePage === 'directory' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                      <div className="relative min-w-[220px] flex-1 max-w-xs">
                        <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={dirSearch}
                          onChange={(e) => setDirSearch(e.target.value)}
                          placeholder="Search name, code, building..."
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs"
                        />
                      </div>
                      <select
                        value={dirBuildingFilter}
                        onChange={(e) => setDirBuildingFilter(e.target.value)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      >
                        <option value="ALL">All Buildings</option>
                        {buildings.map((b) => (
                          <option key={b.id} value={b.id}>{b.name}</option>
                        ))}
                      </select>
                      <select
                        value={dirType}
                        onChange={(e) => setDirType(e.target.value)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      >
                        <option value="ALL">All Types</option>
                        <option value="CLASSROOM">Classroom</option>
                        <option value="LABORATORY">Laboratory</option>
                        <option value="MEETING_ROOM">Meeting Room</option>
                        <option value="AUDITORIUM">Auditorium</option>
                      </select>
                      <select
                        value={dirStatus}
                        onChange={(e) => setDirStatus(e.target.value)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      >
                        <option value="ALL">All Statuses</option>
                        <option value="AVAILABLE">Available</option>
                        <option value="MAINTENANCE">Maintenance</option>
                        <option value="UNAVAILABLE">Unavailable</option>
                      </select>
                      <select
                        value={dirSort}
                        onChange={(e) => setDirSort(e.target.value)}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                      >
                        <option value="name">Sort: Name</option>
                        <option value="code">Sort: Code</option>
                        <option value="capacity_desc">Sort: Capacity (High-Low)</option>
                        <option value="capacity_asc">Sort: Capacity (Low-High)</option>
                      </select>
                    </div>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => openFacilityModal()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Facility
                      </button>
                    )}
                  </div>

                  {filteredDirectory.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-12 text-center text-xs text-slate-500">
                      No facilities matched your active filters.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {filteredDirectory.map((fac) => (
                        <div
                          key={fac.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4 flex flex-col justify-between gap-3"
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-mono text-blue-600 dark:text-blue-400">{fac.code}</span>
                              <span
                                className={`text-[11px] font-semibold ${
                                  fac.status === 'AVAILABLE'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : fac.status === 'MAINTENANCE'
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-rose-600 dark:text-rose-400'
                                }`}
                              >
                                {fac.status}
                              </span>
                            </div>
                            <h4 className="text-sm font-bold">{fac.name}</h4>
                            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {fac.buildingName} · {fac.floorName} · {fac.capacity} seats · {fac.areaSqft} sq ft
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                              Buffers: {fac.bufferBeforeMins}m before / {fac.bufferAfterMins}m after ·{' '}
                              {fac.requiresApproval ? 'Approval Required' : 'Instant Confirm'}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-1.5">
                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => openFacilityModal(fac)}
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  <Edit3 className="h-3 w-3" /> Edit
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void loadFacilityDocs(fac)}
                                className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <Paperclip className="h-3 w-3" /> Docs
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => jumpToBooking({ facilityId: fac.id, allocationMode: 'MANUAL' })}
                              className="rounded-md bg-blue-600 hover:bg-blue-700 px-3 py-1 text-[11px] font-semibold text-white"
                            >
                              Book
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 5. BUILDING & FLOOR MANAGEMENT */}
              {activePage === 'buildings' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <div className="lg:col-span-2 space-y-4">
                    {buildings.map((b) => {
                      const bFloors = floors.filter((fl) => fl.buildingId === b.id);
                      const bFacs = facilities.filter((f) => f.buildingId === b.id);
                      return (
                        <div key={b.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-5 space-y-3">
                          <div className="flex items-start justify-between">
                            <div>
                              <span className="text-xs font-mono text-blue-600 dark:text-blue-400">{b.code}</span>
                              <h4 className="text-sm font-bold">{b.name}</h4>
                              <p className="text-xs text-slate-500 dark:text-slate-400">{b.address || b.description}</p>
                            </div>
                            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              {bFloors.length} floors · {bFacs.length} rooms
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                            {bFloors.map((fl) => (
                              <div
                                key={fl.id}
                                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 px-3 py-2 text-xs flex items-center justify-between"
                              >
                                <span className="font-semibold">{fl.name}</span>
                                <span className="text-slate-400 tabular-nums">Level {fl.floorNumber}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-4">
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          await facilityApi.createBuilding(newBldgForm, organizationId);
                          setNewBldgForm({ code: '', name: '', address: '', totalFloors: 3, description: '' });
                          setActionMsg({ type: 'success', text: 'Building created.' });
                          await loadCoreData();
                        } catch (err: any) {
                          setActionMsg({ type: 'error', text: err?.message || 'Failed to create building.' });
                        }
                      }}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4 space-y-3"
                    >
                      <h4 className="text-sm font-bold">Add Building</h4>
                      <input
                        type="text"
                        required
                        placeholder="Code (e.g., BLD-NORTH)"
                        value={newBldgForm.code}
                        onChange={(e) => setNewBldgForm((p) => ({ ...p, code: e.target.value }))}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Building Name"
                        value={newBldgForm.name}
                        onChange={(e) => setNewBldgForm((p) => ({ ...p, name: e.target.value }))}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Campus Block / Address"
                        value={newBldgForm.address}
                        onChange={(e) => setNewBldgForm((p) => ({ ...p, address: e.target.value }))}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                      />
                      <button type="submit" className="w-full rounded-lg bg-blue-600 hover:bg-blue-700 py-2 text-xs font-semibold text-white">
                        Create Building
                      </button>
                    </form>

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          await facilityApi.createFloor(newFloorForm, organizationId);
                          setNewFloorForm((p) => ({ ...p, name: '' }));
                          setActionMsg({ type: 'success', text: 'Floor added.' });
                          await loadCoreData();
                        } catch (err: any) {
                          setActionMsg({ type: 'error', text: err?.message || 'Failed to add floor.' });
                        }
                      }}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4 space-y-3"
                    >
                      <h4 className="text-sm font-bold">Add Floor</h4>
                      <select
                        value={newFloorForm.buildingId}
                        onChange={(e) => setNewFloorForm((p) => ({ ...p, buildingId: e.target.value }))}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                      >
                        {buildings.map((b) => (
                          <option key={b.id} value={b.id}>{b.name}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        value={newFloorForm.floorNumber}
                        onChange={(e) => setNewFloorForm((p) => ({ ...p, floorNumber: Number(e.target.value || 0) }))}
                        placeholder="Floor Number"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs tabular-nums"
                      />
                      <input
                        type="text"
                        required
                        value={newFloorForm.name}
                        onChange={(e) => setNewFloorForm((p) => ({ ...p, name: e.target.value }))}
                        placeholder="Floor Name (e.g., Third Floor)"
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                      />
                      <button type="submit" className="w-full rounded-lg bg-slate-900 dark:bg-blue-600 py-2 text-xs font-semibold text-white">
                        Add Floor
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {/* 6. EQUIPMENT INVENTORY */}
              {activePage === 'equipment' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <div className="lg:col-span-2 space-y-3">
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4 flex items-center gap-3">
                      <Search className="h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={equipFilter}
                        onChange={(e) => setEquipFilter(e.target.value)}
                        placeholder="Filter shared equipment by name, code, or category..."
                        className="flex-1 bg-transparent text-xs focus:outline-none"
                      />
                    </div>
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] overflow-hidden">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <tr>
                            <th className="px-4 py-3 font-semibold">Item</th>
                            <th className="px-4 py-3 font-semibold">Category</th>
                            <th className="px-4 py-3 font-semibold">Total Pool</th>
                            <th className="px-4 py-3 font-semibold">Portability</th>
                            <th className="px-4 py-3 font-semibold">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {resources
                            .filter((r) => {
                              if (!equipFilter.trim()) return true;
                              const q = equipFilter.toLowerCase();
                              return r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q) || r.category.toLowerCase().includes(q);
                            })
                            .map((r) => (
                              <tr key={r.id}>
                                <td className="px-4 py-3">
                                  <div className="font-semibold text-slate-900 dark:text-slate-100">{r.name}</div>
                                  <div className="text-[11px] font-mono text-slate-400">{r.code}</div>
                                </td>
                                <td className="px-4 py-3">{r.category}</td>
                                <td className="px-4 py-3 tabular-nums font-semibold">
                                  {r.totalQuantity} {r.unitLabel}
                                </td>
                                <td className="px-4 py-3">{r.isPortable ? 'Portable' : 'Fixed'}</td>
                                <td className="px-4 py-3 font-semibold text-emerald-600 dark:text-emerald-400">{r.status}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {canManage && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          await facilityApi.createResource(newEquipForm, organizationId);
                          setNewEquipForm({ code: '', name: '', category: 'AV', totalQuantity: 2, unitLabel: 'units', isPortable: true, notes: '' });
                          setActionMsg({ type: 'success', text: 'Equipment added to inventory.' });
                          await loadCoreData();
                        } catch (err: any) {
                          setActionMsg({ type: 'error', text: err?.message || 'Unable to add equipment.' });
                        }
                      }}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4 space-y-3 h-fit"
                    >
                      <h4 className="text-sm font-bold">Register Equipment</h4>
                      <input
                        type="text"
                        required
                        placeholder="Asset Code (e.g., EQ-CAM-04)"
                        value={newEquipForm.code}
                        onChange={(e) => setNewEquipForm((p) => ({ ...p, code: e.target.value }))}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                      />
                      <input
                        type="text"
                        required
                        placeholder="Equipment Name"
                        value={newEquipForm.name}
                        onChange={(e) => setNewEquipForm((p) => ({ ...p, name: e.target.value }))}
                        className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="Category"
                          value={newEquipForm.category}
                          onChange={(e) => setNewEquipForm((p) => ({ ...p, category: e.target.value }))}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                        />
                        <input
                          type="number"
                          min={1}
                          value={newEquipForm.totalQuantity}
                          onChange={(e) => setNewEquipForm((p) => ({ ...p, totalQuantity: Math.max(1, Number(e.target.value || 1)) }))}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs tabular-nums"
                        />
                      </div>
                      <button type="submit" className="w-full rounded-lg bg-blue-600 hover:bg-blue-700 py-2 text-xs font-semibold text-white">
                        Add Inventory Pool
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* 7. NEW BOOKING */}
              {activePage === 'new-booking' && (
                <NewBookingView
                  facilities={facilities}
                  resources={resources}
                  organizationId={organizationId}
                  isAdmin={isAdmin}
                  prefill={bookingPrefill}
                  onSuccess={loadCoreData}
                />
              )}

              {/* 8. AI ALLOCATION ASSISTANT */}
              {activePage === 'ai-assistant' && (
                <AiAllocationAssistantView
                  buildings={buildings}
                  resources={resources}
                  organizationId={organizationId}
                  onSelectForBooking={jumpToBooking}
                />
              )}

              {/* 9. BOOKING APPROVALS */}
              {activePage === 'approvals' && (
                <div className="space-y-4">
                  {pendingApprovals.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-12 text-center text-xs text-slate-500">
                      All facility booking requests have been reviewed. No pending approvals right now.
                    </div>
                  ) : (
                    pendingApprovals.map((bk) => (
                      <div key={bk.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-5 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="text-xs font-mono text-amber-600 dark:text-amber-400">
                              {bk.referenceCode} · {bk.priority} PRIORITY
                            </div>
                            <h4 className="text-sm font-bold mt-0.5">{bk.title}</h4>
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                              {bk.facilityName} ({bk.facilityCode}) · {new Date(bk.startTime).toLocaleString()} –{' '}
                              {new Date(bk.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · Requested by {bk.requestingUserName}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void facilityApi.downloadBookingIcs(bk.id, `${bk.referenceCode}.ics`, organizationId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs"
                          >
                            <Download className="h-3.5 w-3.5" /> .ICS
                          </button>
                        </div>

                        {bk.attachments.length > 0 && (
                          <div className="flex flex-wrap gap-2">
                            {bk.attachments.map((att) => (
                              <button
                                key={att.id}
                                type="button"
                                onClick={() => void handleOpenAttachment(att)}
                                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-xs hover:border-blue-500"
                              >
                                <Eye className="h-3 w-3 text-blue-500" />
                                {att.originalFilename}
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <input
                            type="text"
                            placeholder="Approval / rejection remarks..."
                            value={approvalRemarks[bk.id] || ''}
                            onChange={(e) => setApprovalRemarks((p) => ({ ...p, [bk.id]: e.target.value }))}
                            className="flex-1 min-w-[200px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await facilityApi.approveBooking(bk.id, { remarks: approvalRemarks[bk.id] || 'Approved' }, organizationId);
                                setActionMsg({ type: 'success', text: `Approved ${bk.referenceCode}.` });
                                await loadCoreData();
                              } catch (err: any) {
                                setActionMsg({ type: 'error', text: err?.message || 'Approval failed due to slot conflict.' });
                              }
                            }}
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white"
                          >
                            Approve
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await facilityApi.approveBooking(
                                    bk.id,
                                    {
                                      remarks: approvalRemarks[bk.id] || 'Policy override approved',
                                      overridePolicy: true,
                                      overrideReason: approvalRemarks[bk.id] || 'Administrator policy override',
                                    },
                                    organizationId
                                  );
                                  setActionMsg({ type: 'success', text: `Override approved ${bk.referenceCode}.` });
                                  await loadCoreData();
                                } catch (err: any) {
                                  setActionMsg({ type: 'error', text: err?.message || 'Override failed.' });
                                }
                              }}
                              className="rounded-lg border border-amber-500 text-amber-700 dark:text-amber-300 px-3 py-1.5 text-xs font-semibold"
                            >
                              Policy Override
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await facilityApi.rejectBooking(bk.id, approvalRemarks[bk.id] || 'Declined by administrator', organizationId);
                                setActionMsg({ type: 'success', text: `Rejected ${bk.referenceCode}.` });
                                await loadCoreData();
                              } catch (err: any) {
                                setActionMsg({ type: 'error', text: err?.message || 'Rejection failed.' });
                              }
                            }}
                            className="rounded-lg bg-rose-600 hover:bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* 10. MAINTENANCE MANAGEMENT */}
              {activePage === 'maintenance' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <div className="lg:col-span-2 space-y-3">
                    {maintenanceBlocks.length === 0 ? (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-10 text-center text-xs text-slate-500">
                        No maintenance schedules recorded.
                      </div>
                    ) : (
                      maintenanceBlocks.map((m) => (
                        <div key={m.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="text-xs font-mono text-rose-600 dark:text-rose-400">
                              {m.maintenanceType} · {m.status}
                            </div>
                            <div className="text-sm font-bold mt-0.5">{m.title}</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                              {m.facilityName} ({m.facilityCode}) · {new Date(m.startTime).toLocaleString()} –{' '}
                              {new Date(m.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </div>
                          {m.status !== 'COMPLETED' && m.status !== 'CANCELLED' && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  await facilityApi.updateMaintenance(m.id, { status: 'COMPLETED' }, organizationId);
                                  await loadCoreData();
                                }}
                                className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                              >
                                Mark Completed
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await facilityApi.updateMaintenance(m.id, { status: 'CANCELLED' }, organizationId);
                                  await loadCoreData();
                                }}
                                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        const startIso = new Date(`${maintForm.date}T${maintForm.startTime}:00`).toISOString();
                        const endIso = new Date(`${maintForm.date}T${maintForm.endTime}:00`).toISOString();
                        const res = await facilityApi.createMaintenance(
                          {
                            facilityId: maintForm.facilityId,
                            title: maintForm.title,
                            maintenanceType: maintForm.maintenanceType,
                            startTime: startIso,
                            endTime: endIso,
                            assignedTo: maintForm.assignedTo,
                            notes: maintForm.notes,
                          },
                          organizationId
                        );
                        setActionMsg({
                          type: 'success',
                          text: `Maintenance scheduled. ${
                            res.impactedBookings?.length ? `${res.impactedBookings.length} booking(s) flagged for reschedule.` : 'Zero bookings impacted.'
                          }`,
                        });
                        setMaintForm((p) => ({ ...p, title: '', notes: '' }));
                        await loadCoreData();
                      } catch (err: any) {
                        setActionMsg({ type: 'error', text: err?.message || 'Failed to schedule maintenance.' });
                      }
                    }}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4 space-y-3 h-fit"
                  >
                    <h4 className="text-sm font-bold">Schedule Maintenance Blackout</h4>
                    <select
                      value={maintForm.facilityId}
                      onChange={(e) => setMaintForm((p) => ({ ...p, facilityId: e.target.value }))}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                    >
                      {facilities.map((f) => (
                        <option key={f.id} value={f.id}>{f.code} — {f.name}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      placeholder="Maintenance Title"
                      value={maintForm.title}
                      onChange={(e) => setMaintForm((p) => ({ ...p, title: e.target.value }))}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                    />
                    <select
                      value={maintForm.maintenanceType}
                      onChange={(e) => setMaintForm((p) => ({ ...p, maintenanceType: e.target.value }))}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                    >
                      <option value="PREVENTIVE">Preventive</option>
                      <option value="REPAIR">Repair</option>
                      <option value="UPGRADE">AV / Hardware Upgrade</option>
                      <option value="INSPECTION">Safety Inspection</option>
                      <option value="EMERGENCY">Emergency Lock</option>
                    </select>
                    <input
                      type="date"
                      value={maintForm.date}
                      onChange={(e) => setMaintForm((p) => ({ ...p, date: e.target.value }))}
                      className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="time"
                        value={maintForm.startTime}
                        onChange={(e) => setMaintForm((p) => ({ ...p, startTime: e.target.value }))}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                      />
                      <input
                        type="time"
                        value={maintForm.endTime}
                        onChange={(e) => setMaintForm((p) => ({ ...p, endTime: e.target.value }))}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs"
                      />
                    </div>
                    <button type="submit" className="w-full rounded-lg bg-rose-600 hover:bg-rose-700 py-2 text-xs font-semibold text-white">
                      Block Facility Window
                    </button>
                  </form>
                </div>
              )}

              {/* 11. UTILIZATION ANALYTICS */}
              {activePage === 'analytics' && (
                <div className="space-y-5">
                  {!analytics ? (
                    <div className="flex items-center justify-center py-12 text-xs text-slate-500">
                      <Loader2 className="h-4 w-4 animate-spin mr-2" /> Loading utilization metrics...
                    </div>
                  ) : (
                    <>
                      {aiInsights && (
                        <div className="rounded-xl border border-violet-200 dark:border-violet-800/70 bg-violet-50/70 dark:bg-violet-950/30 p-4 space-y-1.5">
                          <div className="text-xs font-bold text-violet-900 dark:text-violet-200 flex items-center gap-1.5">
                            <Sparkles className="h-3.5 w-3.5" /> {aiInsights.headline}
                          </div>
                          <ul className="text-xs text-slate-700 dark:text-slate-200 space-y-1">
                            {aiInsights.observations.map((o, i) => (
                              <li key={i}>• {o}</li>
                            ))}
                          </ul>
                          <div className="text-xs font-medium text-blue-700 dark:text-blue-300">
                            Recommendation: {aiInsights.recommendation}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        {/* Facility Utilization Bars */}
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-5 space-y-3">
                          <h4 className="text-sm font-bold">Room Occupancy & Booked Hours</h4>
                          <div className="space-y-3">
                            {analytics.facilityBreakdown.map((f) => (
                              <div key={f.facilityId} className="space-y-1">
                                <div className="flex items-center justify-between text-xs tabular-nums">
                                  <span className="font-medium">{f.name} ({f.code})</span>
                                  <span className="text-slate-500">{f.bookedHours} hrs · {f.utilizationPct}%</span>
                                </div>
                                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                  <div
                                    className="h-full bg-blue-600 rounded-full transition-all"
                                    style={{ width: `${Math.max(3, f.utilizationPct)}%` }}
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Peak Booking Hours */}
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-5 space-y-3">
                          <h4 className="text-sm font-bold">Peak Booking Hours</h4>
                          <div className="flex items-end gap-1.5 h-44 pt-4">
                            {analytics.peakHours.map((ph) => {
                              const max = Math.max(1, ...analytics.peakHours.map((x) => x.bookings));
                              const hPct = Math.round((ph.bookings / max) * 100);
                              return (
                                <div key={ph.hour} className="flex-1 flex flex-col items-center justify-end gap-1 h-full">
                                  <span className="text-[10px] text-slate-500 tabular-nums">{ph.bookings || ''}</span>
                                  <div
                                    className="w-full rounded-t bg-violet-600/85 dark:bg-violet-500 transition-all"
                                    style={{ height: `${Math.max(4, hPct)}%` }}
                                    title={`${ph.hour}: ${ph.bookings} bookings`}
                                  />
                                  <span className="text-[9px] text-slate-400 tabular-nums">{ph.hour.slice(0, 2)}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* 12. NOTIFICATIONS */}
              {activePage === 'notifications' && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] divide-y divide-slate-100 dark:divide-slate-800">
                  {notifications.length === 0 ? (
                    <div className="p-10 text-center text-xs text-slate-500">No facility notifications yet.</div>
                  ) : (
                    notifications.map((n) => (
                      <div key={n.id} className="p-4 flex items-start justify-between gap-3">
                        <div>
                          <div className="text-xs font-bold flex items-center gap-2">
                            {!n.read && <span className="h-2 w-2 rounded-full bg-blue-600" />}
                            {n.title}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{n.message}</p>
                          <div className="text-[11px] text-slate-400 mt-1 tabular-nums">
                            {new Date(n.createdAt).toLocaleString()}
                          </div>
                        </div>
                        {!n.read && (
                          <button
                            type="button"
                            onClick={async () => {
                              await facilityApi.markNotificationRead(n.id);
                              await loadCoreData();
                            }}
                            className="rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium"
                          >
                            Mark Read
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* 13. AUDIT HISTORY */}
              {activePage === 'audit' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4 flex items-center gap-3">
                    <Search className="h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={auditQuery}
                      onChange={(e) => setAuditQuery(e.target.value)}
                      placeholder="Filter audit trail by event, actor, or details..."
                      className="flex-1 bg-transparent text-xs focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void loadAuditLogs()}
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Search
                    </button>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <tr>
                          <th className="px-4 py-3 font-semibold">Timestamp</th>
                          <th className="px-4 py-3 font-semibold">Event</th>
                          <th className="px-4 py-3 font-semibold">Actor</th>
                          <th className="px-4 py-3 font-semibold">Resource</th>
                          <th className="px-4 py-3 font-semibold">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {auditLogs.map((a) => (
                          <tr key={a.id}>
                            <td className="px-4 py-2.5 tabular-nums text-[11px] text-slate-500">
                              {new Date(a.createdAt).toLocaleString()}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-[11px] font-semibold">{a.event}</td>
                            <td className="px-4 py-2.5">{a.actorId || 'System'} ({a.actorRole || 'USER'})</td>
                            <td className="px-4 py-2.5 font-mono text-[11px]">{a.resourceType}:{a.resourceId}</td>
                            <td className="px-4 py-2.5 text-[11px] text-slate-500 max-w-xs truncate">
                              {JSON.stringify(a.details)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* 14. SYSTEM SETTINGS */}
              {activePage === 'settings' && settingsDraft && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-5 space-y-4">
                    <h4 className="text-sm font-bold">AI Scoring Weights & Policy Defaults</h4>
                    {(
                      [
                        ['capacityFit', 'Capacity Fit Weight'],
                        ['equipmentMatch', 'Equipment Match Weight'],
                        ['availability', 'Conflict-Free Availability Weight'],
                        ['buildingProximity', 'Preferred Building Weight'],
                        ['utilizationBalance', 'Load Balancing Weight'],
                      ] as const
                    ).map(([key, label]) => (
                      <div key={key} className="space-y-1">
                        <div className="flex justify-between text-xs tabular-nums">
                          <span>{label}</span>
                          <span className="font-bold">{settingsDraft.scoringWeights[key]}%</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={60}
                          value={settingsDraft.scoringWeights[key]}
                          disabled={!isAdmin}
                          onChange={(e) =>
                            setSettingsDraft((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    scoringWeights: {
                                      ...prev.scoringWeights,
                                      [key]: Number(e.target.value),
                                    },
                                  }
                                : prev
                            )
                          }
                          className="w-full"
                        />
                      </div>
                    ))}

                    <div className="grid grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Buffer Before (m)</label>
                        <input
                          type="number"
                          disabled={!isAdmin}
                          value={settingsDraft.defaultBufferBeforeMins}
                          onChange={(e) =>
                            setSettingsDraft((p) => (p ? { ...p, defaultBufferBeforeMins: Number(e.target.value || 0) } : p))
                          }
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Buffer After (m)</label>
                        <input
                          type="number"
                          disabled={!isAdmin}
                          value={settingsDraft.defaultBufferAfterMins}
                          onChange={(e) =>
                            setSettingsDraft((p) => (p ? { ...p, defaultBufferAfterMins: Number(e.target.value || 0) } : p))
                          }
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">Cancel Cutoff (m)</label>
                        <input
                          type="number"
                          disabled={!isAdmin}
                          value={settingsDraft.defaultCancellationCutoffMins}
                          onChange={(e) =>
                            setSettingsDraft((p) => (p ? { ...p, defaultCancellationCutoffMins: Number(e.target.value || 0) } : p))
                          }
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="space-y-2 text-xs">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!isAdmin}
                          checked={settingsDraft.requireApprovalForAll}
                          onChange={(e) =>
                            setSettingsDraft((p) => (p ? { ...p, requireApprovalForAll: e.target.checked } : p))
                          }
                        />
                        Require explicit approval for all facility reservations
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={!isAdmin}
                          checked={settingsDraft.allowAdminOverride}
                          onChange={(e) =>
                            setSettingsDraft((p) => (p ? { ...p, allowAdminOverride: e.target.checked } : p))
                          }
                        />
                        Allow audited policy overrides by Administrators
                      </label>
                    </div>

                    {isAdmin && (
                      <button
                        type="button"
                        disabled={savingSettings}
                        onClick={async () => {
                          setSavingSettings(true);
                          try {
                            await facilityApi.updateSettings(settingsDraft, organizationId);
                            setActionMsg({ type: 'success', text: 'Scheduler settings saved.' });
                            await loadCoreData();
                          } catch (err: any) {
                            setActionMsg({ type: 'error', text: err?.message || 'Unable to save settings.' });
                          } finally {
                            setSavingSettings(false);
                          }
                        }}
                        className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
                      >
                        {savingSettings ? 'Saving...' : 'Save Policy & Weights'}
                      </button>
                    )}
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-5 space-y-3 h-fit">
                    <h4 className="text-sm font-bold">Private Object Storage Status</h4>
                    <div className="text-xs text-slate-600 dark:text-slate-300 space-y-2">
                      <div>
                        Active Backend:{' '}
                        <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                          {s3Status?.configured ? 'AWS S3 / Compatible Private Bucket' : 'Encrypted Private Server Vault (S3 Env Ready)'}
                        </span>
                      </div>
                      <div>Bucket / Store: {s3Status?.bucket || 'private-server-vault'}</div>
                      <div>Region: {s3Status?.region || 'us-east-1'}</div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed pt-1">
                        All uploads undergo strict PDF/PNG/JPEG/WEBP magic-byte verification, 10 MB ceiling enforcement, and expiring HMAC or S3 SigV4 pre-signed download links.
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Add/Edit Facility Modal */}
      {facilityModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={(e) => void saveFacilityModal(e)}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B132B] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-base font-bold">{editingFacility ? 'Edit Facility' : 'Create Facility'}</h4>
              <button type="button" onClick={() => setFacilityModalOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Building</label>
                <select
                  value={facForm.buildingId}
                  onChange={(e) => {
                    const bid = e.target.value;
                    const firstFloor = floors.find((f) => f.buildingId === bid)?.id || '';
                    setFacForm((p) => ({ ...p, buildingId: bid, floorId: firstFloor }));
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2"
                >
                  {buildings.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Floor</label>
                <select
                  value={facForm.floorId}
                  onChange={(e) => setFacForm((p) => ({ ...p, floorId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2"
                >
                  {floors
                    .filter((fl) => fl.buildingId === facForm.buildingId)
                    .map((fl) => (
                      <option key={fl.id} value={fl.id}>{fl.name}</option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Facility Code *</label>
                <input
                  type="text"
                  required
                  value={facForm.code}
                  onChange={(e) => setFacForm((p) => ({ ...p, code: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Facility Name *</label>
                <input
                  type="text"
                  required
                  value={facForm.name}
                  onChange={(e) => setFacForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Type</label>
                <select
                  value={facForm.facilityType}
                  onChange={(e) => setFacForm((p) => ({ ...p, facilityType: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2"
                >
                  <option value="CLASSROOM">Classroom</option>
                  <option value="LABORATORY">Laboratory</option>
                  <option value="MEETING_ROOM">Meeting Room</option>
                  <option value="AUDITORIUM">Auditorium</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Capacity *</label>
                <input
                  type="number"
                  min={1}
                  value={facForm.capacity}
                  onChange={(e) => setFacForm((p) => ({ ...p, capacity: Math.max(1, Number(e.target.value || 1)) }))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Status</label>
                <select
                  value={facForm.status}
                  onChange={(e) => setFacForm((p) => ({ ...p, status: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2"
                >
                  <option value="AVAILABLE">Available</option>
                  <option value="MAINTENANCE">Maintenance</option>
                  <option value="UNAVAILABLE">Unavailable</option>
                </select>
              </div>
              <div className="flex items-center pt-5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={facForm.requiresApproval}
                    onChange={(e) => setFacForm((p) => ({ ...p, requiresApproval: e.target.checked }))}
                  />
                  Requires Approval
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setFacilityModalOpen(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white"
              >
                {editingFacility ? 'Save Changes' : 'Create Facility'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Facility Documents Drawer Modal */}
      {selectedFacilityForDocs && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B132B] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold">
                Documents — {selectedFacilityForDocs.name}
              </h4>
              <button type="button" onClick={() => setSelectedFacilityForDocs(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {facilityAttachments.length === 0 ? (
                <p className="text-xs text-slate-500">No blueprints or safety memos attached yet.</p>
              ) : (
                facilityAttachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs"
                  >
                    <div className="truncate">
                      <div className="font-semibold truncate">{att.originalFilename}</div>
                      <div className="text-[10px] text-slate-400">
                        {att.storageProvider} · {(att.sizeBytes / 1024).toFixed(1)} KB
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleOpenAttachment(att)}
                      className="rounded border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Open Signed URL
                    </button>
                  </div>
                ))
              )}
            </div>
            {canManage && (
              <label className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer">
                <FileText className="h-3.5 w-3.5" />
                Upload PDF / Floor Plan
                <input
                  type="file"
                  accept=".pdf,image/png,image/jpeg,image/webp"
                  onChange={handleUploadFacilityDoc}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </div>
      )}

      {/* Signed URL Preview Modal (no window.open needed) */}
      {previewAttachment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B132B] p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold">{previewAttachment.filename}</h4>
                <div className="text-[11px] text-slate-400">
                  Signed via {previewAttachment.provider} · Expires in {previewAttachment.expiresIn}s
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewAttachment.url}
                  download={previewAttachment.filename}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewAttachment(null)}
                  className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="h-[460px] rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
              {previewAttachment.mimeType.startsWith('image/') ? (
                <img src={previewAttachment.url} alt={previewAttachment.filename} className="max-h-full max-w-full object-contain" />
              ) : (
                <iframe src={previewAttachment.url} title={previewAttachment.filename} className="w-full h-full border-0" />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
