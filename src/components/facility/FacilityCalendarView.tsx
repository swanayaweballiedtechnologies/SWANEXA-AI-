/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  GripVertical,
  MapPin,
  Users,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Ban,
  X,
  Plus,
} from 'lucide-react';
import {
  facilityApi,
  type Facility,
  type FacilityBooking,
  type MaintenanceBlock,
} from '../../services/facilityApi';
import {
  createGoogleCalendarEvent,
  getGoogleCalendarAccessToken,
  googleCalendarSignIn,
} from '../../services/googleCalendarAuth';
import { GoogleSignInButton } from '../GoogleCalendarSyncPanel';

interface FacilityCalendarViewProps {
  facilities: Facility[];
  bookings: FacilityBooking[];
  maintenanceBlocks: MaintenanceBlock[];
  organizationId: string;
  canManage: boolean;
  onRefresh: () => Promise<void>;
  onQuickCreateAt?: (facilityId: string, startIso: string, endIso: string) => void;
}

type CalendarMode = 'DAY' | 'WEEK' | 'MONTH';

const HOURS = Array.from({ length: 14 }, (_, i) => i + 7); // 07:00 to 20:00

function toLocalDateStr(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function startOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day; // Monday start
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatTimeRange(startIso: string, endIso: string): string {
  const s = new Date(startIso);
  const e = new Date(endIso);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return '';
  return `${s.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – ${e.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
}

function getStatusVisual(status: FacilityBooking['status']) {
  switch (status) {
    case 'CONFIRMED':
      return {
        dot: 'bg-emerald-500',
        card: 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-100',
        label: 'Confirmed',
        Icon: CheckCircle2,
      };
    case 'PENDING_APPROVAL':
      return {
        dot: 'bg-amber-500',
        card: 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-100',
        label: 'Pending Approval',
        Icon: Clock,
      };
    case 'REJECTED':
      return {
        dot: 'bg-rose-500',
        card: 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/70 text-rose-900 dark:text-rose-100',
        label: 'Rejected',
        Icon: XCircle,
      };
    case 'CANCELLED':
      return {
        dot: 'bg-slate-400',
        card: 'bg-slate-100 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 line-through',
        label: 'Cancelled',
        Icon: Ban,
      };
    default:
      return {
        dot: 'bg-blue-500',
        card: 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-100',
        label: status,
        Icon: CheckCircle2,
      };
  }
}

export const FacilityCalendarView: React.FC<FacilityCalendarViewProps> = ({
  facilities,
  bookings,
  maintenanceBlocks,
  organizationId,
  canManage,
  onRefresh,
  onQuickCreateAt,
}) => {
  const [viewMode, setViewMode] = useState<CalendarMode>('WEEK');
  const [cursorDate, setCursorDate] = useState<Date>(() => new Date());
  const [facilityFilter, setFacilityFilter] = useState<string>('ALL');
  const [showCancelled, setShowCancelled] = useState<boolean>(false);
  const [draggingBookingId, setDraggingBookingId] = useState<string | null>(null);
  const [dropTargetKey, setDropTargetKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<FacilityBooking | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [gcalConfirmBooking, setGcalConfirmBooking] = useState<FacilityBooking | null>(null);
  const [gcalSyncBusy, setGcalSyncBusy] = useState(false);

  const visibleBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (facilityFilter !== 'ALL' && b.facilityId !== facilityFilter) return false;
      if (!showCancelled && (b.status === 'CANCELLED' || b.status === 'REJECTED')) return false;
      return true;
    });
  }, [bookings, facilityFilter, showCancelled]);

  const activeMaintenance = useMemo(() => {
    return maintenanceBlocks.filter((m) => {
      if (facilityFilter !== 'ALL' && m.facilityId !== facilityFilter) return false;
      return m.status === 'SCHEDULED' || m.status === 'IN_PROGRESS';
    });
  }, [maintenanceBlocks, facilityFilter]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(cursorDate);
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [cursorDate]);

  const monthCells = useMemo(() => {
    const first = new Date(cursorDate.getFullYear(), cursorDate.getMonth(), 1);
    const start = startOfWeek(first);
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [cursorDate]);

  const navigate = (dir: -1 | 1) => {
    if (viewMode === 'DAY') setCursorDate((d) => addDays(d, dir));
    else if (viewMode === 'WEEK') setCursorDate((d) => addDays(d, dir * 7));
    else setCursorDate((d) => new Date(d.getFullYear(), d.getMonth() + dir, 1));
  };

  const handleDropBooking = async (
    targetDate: Date,
    targetHour?: number,
    targetFacilityId?: string
  ) => {
    setDropTargetKey(null);
    if (!draggingBookingId) return;
    const booking = bookings.find((b) => b.id === draggingBookingId);
    setDraggingBookingId(null);
    if (!booking) return;

    const origStart = new Date(booking.startTime);
    const origEnd = new Date(booking.endTime);
    const durationMs = Math.max(30 * 60_000, origEnd.getTime() - origStart.getTime());

    const nextStart = new Date(targetDate);
    nextStart.setHours(
      targetHour !== undefined ? targetHour : origStart.getHours(),
      targetHour !== undefined ? 0 : origStart.getMinutes(),
      0,
      0
    );
    const nextEnd = new Date(nextStart.getTime() + durationMs);
    const nextFacilityId = targetFacilityId || booking.facilityId;

    setBusyId(booking.id);
    setFeedback(null);
    try {
      await facilityApi.updateBooking(
        booking.id,
        {
          facilityId: nextFacilityId,
          startTime: nextStart.toISOString(),
          endTime: nextEnd.toISOString(),
        },
        organizationId
      );
      setFeedback({
        type: 'success',
        text: `Rescheduled "${booking.title}" to ${nextStart.toLocaleDateString()} ${nextStart.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`,
      });
      await onRefresh();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Unable to move booking due to a facility or resource conflict.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelBooking = async () => {
    if (!selectedBooking) return;
    setBusyId(selectedBooking.id);
    setFeedback(null);
    try {
      await facilityApi.cancelBooking(
        selectedBooking.id,
        cancelReason.trim() || 'Cancelled via facility calendar',
        organizationId
      );
      setSelectedBooking(null);
      setCancelReason('');
      setFeedback({ type: 'success', text: 'Reservation cancelled and facility slot released.' });
      await onRefresh();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Cancellation blocked by policy cutoff.' });
    } finally {
      setBusyId(null);
    }
  };

  const renderHeaderLabel = () => {
    if (viewMode === 'DAY') {
      return cursorDate.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    }
    if (viewMode === 'WEEK') {
      const s = weekDays[0];
      const e = weekDays[6];
      return `${s.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${e.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
    }
    return cursorDate.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Previous period"
            className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setCursorDate(new Date())}
            className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => navigate(1)}
            aria-label="Next period"
            className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <div className="ml-2 flex items-center gap-2">
            <CalendarIcon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
              {renderHeaderLabel()}
            </h3>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={facilityFilter}
            onChange={(e) => setFacilityFilter(e.target.value)}
            aria-label="Filter by facility"
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">All Facilities ({facilities.length})</option>
            {facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.code} — {f.name}
              </option>
            ))}
          </select>

          <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none px-2">
            <input
              type="checkbox"
              checked={showCancelled}
              onChange={(e) => setShowCancelled(e.target.checked)}
              className="rounded border-slate-300 dark:border-slate-700"
            />
            Show Cancelled
          </label>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 p-0.5">
            {(['DAY', 'WEEK', 'MONTH'] as CalendarMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  viewMode === mode
                    ? 'bg-white dark:bg-blue-600 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {mode === 'DAY' ? 'Daily' : mode === 'WEEK' ? 'Weekly' : 'Monthly'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Drag-and-drop guidance & feedback */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 px-1">
        <span>Drag any active booking card to another time slot, day, or room to reschedule with automatic server conflict checking.</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500" /> Confirmed</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-500" /> Pending Approval</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-500" /> Maintenance Block</span>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium ${
            feedback.type === 'success'
              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertTriangle className="h-4 w-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss notification">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* DAILY VIEW: Facilities x Hours matrix */}
      {viewMode === 'DAY' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B]">
          <div className="min-w-[820px]">
            <div className="grid grid-cols-[180px_repeat(14,minmax(56px,1fr))] border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
              <div className="p-3 text-xs font-semibold text-slate-600 dark:text-slate-300">Facility / Room</div>
              {HOURS.map((h) => (
                <div key={h} className="border-l border-slate-200 dark:border-slate-800 py-2.5 text-center text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                  {String(h).padStart(2, '0')}:00
                </div>
              ))}
            </div>

            {facilities
              .filter((f) => facilityFilter === 'ALL' || f.id === facilityFilter)
              .map((fac) => {
                const dayStr = toLocalDateStr(cursorDate);
                return (
                  <div
                    key={fac.id}
                    className="grid grid-cols-[180px_repeat(14,minmax(56px,1fr))] border-b border-slate-100 dark:border-slate-800/80 last:border-b-0"
                  >
                    <div className="p-3 flex flex-col justify-center bg-slate-50/50 dark:bg-slate-900/20">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{fac.name}</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {fac.code} · {fac.capacity} seats
                      </span>
                    </div>
                    {HOURS.map((h) => {
                      const slotKey = `day-${fac.id}-${h}`;
                      const slotStart = new Date(cursorDate);
                      slotStart.setHours(h, 0, 0, 0);
                      const slotEnd = new Date(cursorDate);
                      slotEnd.setHours(h + 1, 0, 0, 0);

                      const hourBookings = visibleBookings.filter((b) => {
                        if (b.facilityId !== fac.id) return false;
                        const s = new Date(b.startTime);
                        return toLocalDateStr(s) === dayStr && s.getHours() === h;
                      });

                      const hasMaint = activeMaintenance.some((m) => {
                        if (m.facilityId !== fac.id) return false;
                        const ms = new Date(m.startTime).getTime();
                        const me = new Date(m.endTime).getTime();
                        return ms < slotEnd.getTime() && me > slotStart.getTime();
                      });

                      return (
                        <div
                          key={slotKey}
                          onDragOver={(e) => {
                            e.preventDefault();
                            setDropTargetKey(slotKey);
                          }}
                          onDragLeave={() => setDropTargetKey(null)}
                          onDrop={(e) => {
                            e.preventDefault();
                            void handleDropBooking(cursorDate, h, fac.id);
                          }}
                          className={`group relative min-h-[64px] border-l border-slate-100 dark:border-slate-800/80 p-1 transition-colors ${
                            dropTargetKey === slotKey
                              ? 'bg-blue-50 dark:bg-blue-900/30 ring-1 ring-inset ring-blue-500'
                              : hasMaint
                              ? 'bg-rose-50/70 dark:bg-rose-950/25'
                              : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                          }`}
                        >
                          {hasMaint && hourBookings.length === 0 && (
                            <span className="block truncate rounded bg-rose-100 dark:bg-rose-900/50 px-1 py-0.5 text-[10px] font-medium text-rose-700 dark:text-rose-200">
                              Maint.
                            </span>
                          )}
                          {hourBookings.map((b) => {
                            const vis = getStatusVisual(b.status);
                            const draggable = b.status === 'CONFIRMED' || b.status === 'PENDING_APPROVAL';
                            return (
                              <button
                                key={b.id}
                                type="button"
                                draggable={draggable}
                                onDragStart={() => setDraggingBookingId(b.id)}
                                onDragEnd={() => {
                                  setDraggingBookingId(null);
                                  setDropTargetKey(null);
                                }}
                                onClick={() => setSelectedBooking(b)}
                                title={`${b.title} (${formatTimeRange(b.startTime, b.endTime)})`}
                                className={`w-full text-left rounded-md border px-1.5 py-1 text-[10px] font-medium leading-tight mb-1 transition-opacity ${vis.card} ${
                                  busyId === b.id ? 'opacity-50' : ''
                                }`}
                              >
                                <div className="flex items-center gap-1 truncate">
                                  {draggable && <GripVertical className="h-2.5 w-2.5 shrink-0 opacity-60" />}
                                  <span className="truncate font-semibold">{b.title}</span>
                                </div>
                              </button>
                            );
                          })}
                          {onQuickCreateAt && !hasMaint && hourBookings.length === 0 && (
                            <button
                              type="button"
                              onClick={() => onQuickCreateAt(fac.id, slotStart.toISOString(), slotEnd.toISOString())}
                              title="Create booking in this slot"
                              className="opacity-0 group-hover:opacity-100 absolute inset-0 flex items-center justify-center text-blue-600 dark:text-blue-400 transition-opacity"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* WEEKLY VIEW: 7 Days x Hours grid */}
      {viewMode === 'WEEK' && (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B]">
          <div className="min-w-[820px]">
            <div className="grid grid-cols-[72px_repeat(7,minmax(0,1fr))] border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
              <div className="p-3 text-[11px] font-semibold text-slate-500 dark:text-slate-400">Time</div>
              {weekDays.map((day) => {
                const isToday = toLocalDateStr(day) === toLocalDateStr(new Date());
                return (
                  <div
                    key={day.toISOString()}
                    className={`border-l border-slate-200 dark:border-slate-800 p-2.5 text-center ${
                      isToday ? 'bg-blue-50/70 dark:bg-blue-950/30' : ''
                    }`}
                  >
                    <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {day.toLocaleDateString(undefined, { weekday: 'short' })}
                    </div>
                    <div className={`text-sm font-bold tabular-nums ${isToday ? 'text-blue-600 dark:text-blue-400' : 'text-slate-900 dark:text-slate-100'}`}>
                      {day.getDate()}
                    </div>
                  </div>
                );
              })}
            </div>

            {HOURS.map((h) => (
              <div
                key={h}
                className="grid grid-cols-[72px_repeat(7,minmax(0,1fr))] border-b border-slate-100 dark:border-slate-800/80 last:border-b-0"
              >
                <div className="p-2 text-right pr-3 text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                  {String(h).padStart(2, '0')}:00
                </div>
                {weekDays.map((day) => {
                  const dayStr = toLocalDateStr(day);
                  const slotKey = `week-${dayStr}-${h}`;
                  const slotStart = new Date(day);
                  slotStart.setHours(h, 0, 0, 0);
                  const slotEnd = new Date(day);
                  slotEnd.setHours(h + 1, 0, 0, 0);

                  const cellBookings = visibleBookings.filter((b) => {
                    const s = new Date(b.startTime);
                    return toLocalDateStr(s) === dayStr && s.getHours() === h;
                  });
                  const cellMaint = activeMaintenance.filter((m) => {
                    const ms = new Date(m.startTime).getTime();
                    const me = new Date(m.endTime).getTime();
                    return ms < slotEnd.getTime() && me > slotStart.getTime();
                  });

                  return (
                    <div
                      key={slotKey}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDropTargetKey(slotKey);
                      }}
                      onDragLeave={() => setDropTargetKey(null)}
                      onDrop={(e) => {
                        e.preventDefault();
                        void handleDropBooking(day, h);
                      }}
                      className={`group relative min-h-[56px] border-l border-slate-100 dark:border-slate-800/80 p-1 space-y-1 transition-colors ${
                        dropTargetKey === slotKey
                          ? 'bg-blue-50 dark:bg-blue-900/30 ring-1 ring-inset ring-blue-500'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-900/30'
                      }`}
                    >
                      {cellMaint.slice(0, 1).map((m) => (
                        <div
                          key={m.id}
                          className="rounded border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-1.5 py-0.5 text-[10px] font-medium text-rose-800 dark:text-rose-200 truncate"
                        >
                          Maint: {m.facilityCode || m.title}
                        </div>
                      ))}
                      {cellBookings.map((b) => {
                        const vis = getStatusVisual(b.status);
                        const draggable = b.status === 'CONFIRMED' || b.status === 'PENDING_APPROVAL';
                        return (
                          <button
                            key={b.id}
                            type="button"
                            draggable={draggable}
                            onDragStart={() => setDraggingBookingId(b.id)}
                            onDragEnd={() => {
                              setDraggingBookingId(null);
                              setDropTargetKey(null);
                            }}
                            onClick={() => setSelectedBooking(b)}
                            className={`w-full text-left rounded-md border px-2 py-1 text-[11px] transition-all ${vis.card} ${
                              busyId === b.id ? 'opacity-50' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-semibold truncate">{b.title}</span>
                              {draggable && <GripVertical className="h-3 w-3 shrink-0 opacity-50" />}
                            </div>
                            <div className="text-[10px] opacity-80 truncate tabular-nums">
                              {b.facilityCode} · {formatTimeRange(b.startTime, b.endTime)}
                            </div>
                          </button>
                        );
                      })}
                      {onQuickCreateAt && cellBookings.length === 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onQuickCreateAt(
                              facilityFilter !== 'ALL' ? facilityFilter : facilities[0]?.id || '',
                              slotStart.toISOString(),
                              slotEnd.toISOString()
                            )
                          }
                          title="Book this time slot"
                          className="opacity-0 group-hover:opacity-100 absolute right-1 bottom-1 rounded bg-white/90 dark:bg-slate-800 p-0.5 text-blue-600 dark:text-blue-400 border border-slate-200 dark:border-slate-700"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MONTHLY VIEW */}
      {viewMode === 'MONTH' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] overflow-hidden">
          <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d} className="py-2.5 text-center text-xs font-semibold text-slate-600 dark:text-slate-300">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {monthCells.map((day) => {
              const dayStr = toLocalDateStr(day);
              const isCurrentMonth = day.getMonth() === cursorDate.getMonth();
              const isToday = dayStr === toLocalDateStr(new Date());
              const dayBookings = visibleBookings.filter((b) => toLocalDateStr(new Date(b.startTime)) === dayStr);
              const slotKey = `month-${dayStr}`;

              return (
                <div
                  key={slotKey}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDropTargetKey(slotKey);
                  }}
                  onDragLeave={() => setDropTargetKey(null)}
                  onDrop={(e) => {
                    e.preventDefault();
                    void handleDropBooking(day);
                  }}
                  className={`min-h-[112px] border-r border-b border-slate-100 dark:border-slate-800/80 p-2 space-y-1 transition-colors ${
                    !isCurrentMonth ? 'bg-slate-50/70 dark:bg-slate-950/40 text-slate-400' : ''
                  } ${
                    dropTargetKey === slotKey ? 'bg-blue-50 dark:bg-blue-900/30 ring-1 ring-inset ring-blue-500' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                        isToday ? 'bg-blue-600 text-white' : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {day.getDate()}
                    </span>
                    {dayBookings.length > 0 && (
                      <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                        {dayBookings.length}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1">
                    {dayBookings.slice(0, 3).map((b) => {
                      const vis = getStatusVisual(b.status);
                      const draggable = b.status === 'CONFIRMED' || b.status === 'PENDING_APPROVAL';
                      return (
                        <button
                          key={b.id}
                          type="button"
                          draggable={draggable}
                          onDragStart={() => setDraggingBookingId(b.id)}
                          onDragEnd={() => {
                            setDraggingBookingId(null);
                            setDropTargetKey(null);
                          }}
                          onClick={() => setSelectedBooking(b)}
                          className={`w-full text-left rounded border px-1.5 py-0.5 text-[10px] truncate ${vis.card}`}
                        >
                          {b.facilityCode} · {b.title}
                        </button>
                      );
                    })}
                    {dayBookings.length > 3 && (
                      <div className="text-[10px] font-medium text-blue-600 dark:text-blue-400 pl-1">
                        +{dayBookings.length - 3} more
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Booking Inspection Modal */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B132B] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono text-blue-600 dark:text-blue-400">
                  {selectedBooking.referenceCode}
                </div>
                <h4 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {selectedBooking.title}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                aria-label="Close booking details"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3.5 text-xs">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                <span>{selectedBooking.facilityName} ({selectedBooking.facilityCode})</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 tabular-nums">
                <Users className="h-3.5 w-3.5 text-slate-400" />
                <span>{selectedBooking.participantCount} participants · {selectedBooking.priority}</span>
              </div>
              <div className="col-span-2 flex items-center gap-2 text-slate-700 dark:text-slate-200 tabular-nums">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                <span>
                  {new Date(selectedBooking.startTime).toLocaleDateString()} · {formatTimeRange(selectedBooking.startTime, selectedBooking.endTime)}
                </span>
              </div>
            </div>

            {selectedBooking.description && (
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {selectedBooking.description}
              </p>
            )}

            {selectedBooking.resources.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">Allocated Equipment</div>
                <div className="flex flex-wrap gap-2">
                  {selectedBooking.resources.map((r, idx) => (
                    <span
                      key={idx}
                      className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200 tabular-nums"
                    >
                      {r.name} × {r.quantity}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void facilityApi.downloadBookingIcs(selectedBooking.id, `${selectedBooking.referenceCode}.ics`, organizationId)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  Export .ICS
                </button>
                <button
                  type="button"
                  onClick={() => setGcalConfirmBooking(selectedBooking)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 cursor-pointer"
                >
                  <CalendarIcon className="h-3.5 w-3.5" />
                  Sync to Google Calendar
                </button>
              </div>

              {(selectedBooking.status === 'CONFIRMED' || selectedBooking.status === 'PENDING_APPROVAL') && (
                <div className="flex items-center gap-2">
                  {canManage && selectedBooking.status === 'PENDING_APPROVAL' && (
                    <button
                      type="button"
                      disabled={busyId === selectedBooking.id}
                      onClick={async () => {
                        setBusyId(selectedBooking.id);
                        try {
                          await facilityApi.approveBooking(selectedBooking.id, { remarks: 'Approved from calendar' }, organizationId);
                          setSelectedBooking(null);
                          await onRefresh();
                        } catch (err: any) {
                          setFeedback({ type: 'error', text: err?.message || 'Approval failed.' });
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Approve
                    </button>
                  )}
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Cancellation reason..."
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    disabled={busyId === selectedBooking.id}
                    onClick={() => void handleCancelBooking()}
                    className="rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Cancel Booking
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Explicit User Confirmation Dialog for Pushing Facility Booking to Google Calendar */}
      {gcalConfirmBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B132B] p-6 shadow-2xl space-y-4">
            <h4 className="text-base font-bold text-slate-900 dark:text-white">
              Confirm Sync to Google Calendar
            </h4>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Add booking <strong>{gcalConfirmBooking.title}</strong> ({gcalConfirmBooking.facilityName} ·{' '}
              {new Date(gcalConfirmBooking.startTime).toLocaleDateString()}{' '}
              {formatTimeRange(gcalConfirmBooking.startTime, gcalConfirmBooking.endTime)}) to your primary Google Calendar?
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={gcalSyncBusy}
                onClick={() => setGcalConfirmBooking(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <GoogleSignInButton
                loading={gcalSyncBusy}
                label={gcalSyncBusy ? 'Syncing...' : 'Confirm & Sync Event'}
                onClick={async () => {
                  setGcalSyncBusy(true);
                  try {
                    const existingToken = await getGoogleCalendarAccessToken();
                    if (!existingToken) {
                      await googleCalendarSignIn();
                    }
                    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
                    await createGoogleCalendarEvent('primary', {
                      summary: `${gcalConfirmBooking.title} (${gcalConfirmBooking.facilityCode})`,
                      location: `${gcalConfirmBooking.facilityName} (${gcalConfirmBooking.facilityCode})`,
                      description: `SWANEXA Facility Ref: ${gcalConfirmBooking.referenceCode}\n${gcalConfirmBooking.description || ''}`.trim(),
                      start: { dateTime: new Date(gcalConfirmBooking.startTime).toISOString(), timeZone: tz },
                      end: { dateTime: new Date(gcalConfirmBooking.endTime).toISOString(), timeZone: tz },
                    });
                    setFeedback({
                      type: 'success',
                      text: `Synced "${gcalConfirmBooking.title}" to your Google Calendar.`,
                    });
                    setGcalConfirmBooking(null);
                  } catch (err: any) {
                    setFeedback({
                      type: 'error',
                      text: err?.message || 'Unable to sync event to Google Calendar.',
                    });
                    setGcalConfirmBooking(null);
                  } finally {
                    setGcalSyncBusy(false);
                  }
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
