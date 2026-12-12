/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  Sparkles,
  SlidersHorizontal,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  CalendarPlus,
  ShieldAlert,
  Paperclip,
  Building2,
  Users,
  ArrowRight,
  Loader2,
  Repeat,
} from 'lucide-react';
import {
  facilityApi,
  type AiRecommendationItem,
  type AiSuggestionResponse,
  type Building,
  type EquipmentResource,
  type Facility,
} from '../../services/facilityApi';

export interface BookingPrefillDraft {
  facilityId?: string;
  startTime?: string;
  endTime?: string;
  participantCount?: number;
  allocationMode?: 'AI' | 'MANUAL' | 'ADMIN_OVERRIDE';
  aiSuggestionId?: string;
  requiredResources?: Array<{ resourceId: string; quantity: number }>;
  title?: string;
}

function toDateInputValue(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function combineDateAndTime(dateStr: string, timeStr: string): string {
  const dt = new Date(`${dateStr}T${timeStr}:00`);
  return Number.isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString();
}

function extractDateAndTime(iso?: string): { date: string; time: string } {
  if (!iso) {
    const tmrw = new Date(Date.now() + 86400_000);
    return { date: toDateInputValue(tmrw), time: '10:00' };
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    const tmrw = new Date(Date.now() + 86400_000);
    return { date: toDateInputValue(tmrw), time: '10:00' };
  }
  return {
    date: toDateInputValue(d),
    time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
  };
}

// =============================================================================
// 1. AI ALLOCATION ASSISTANT VIEW
// =============================================================================
interface AiAssistantProps {
  buildings: Building[];
  resources: EquipmentResource[];
  organizationId: string;
  onSelectForBooking: (draft: BookingPrefillDraft) => void;
}

export const AiAllocationAssistantView: React.FC<AiAssistantProps> = ({
  buildings,
  resources,
  organizationId,
  onSelectForBooking,
}) => {
  const tmrw = new Date(Date.now() + 86400_000);
  const [nlQuery, setNlQuery] = useState('');
  const [dateStr, setDateStr] = useState(toDateInputValue(tmrw));
  const [startHour, setStartHour] = useState('10:00');
  const [endHour, setEndHour] = useState('12:00');
  const [participantCount, setParticipantCount] = useState(40);
  const [facilityType, setFacilityType] = useState('ALL');
  const [preferredBuildingId, setPreferredBuildingId] = useState('');
  const [selectedResources, setSelectedResources] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [parsingNl, setParsingNl] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiSuggestionResponse | null>(null);

  const handleNlParse = async () => {
    if (!nlQuery.trim()) return;
    setParsingNl(true);
    setError(null);
    try {
      const res = await facilityApi.nlSearch(nlQuery.trim(), organizationId);
      const parsed = res.parsed || {};
      if (parsed.facilityType) setFacilityType(parsed.facilityType);
      if (parsed.minCapacity && Number(parsed.minCapacity) > 0) {
        setParticipantCount(Number(parsed.minCapacity));
      }
      if (Array.isArray(parsed.equipmentKeywords) && parsed.equipmentKeywords.length > 0) {
        const nextRes: Record<string, number> = { ...selectedResources };
        for (const kw of parsed.equipmentKeywords) {
          const match = resources.find(
            (r) =>
              r.name.toLowerCase().includes(String(kw).toLowerCase()) ||
              r.category.toLowerCase().includes(String(kw).toLowerCase())
          );
          if (match && !nextRes[match.id]) nextRes[match.id] = 1;
        }
        setSelectedResources(nextRes);
      }
      await runSuggestions(parsed.facilityType || facilityType, Number(parsed.minCapacity || participantCount));
    } catch (err: any) {
      setError(err?.message || 'Unable to parse natural language requirement.');
    } finally {
      setParsingNl(false);
    }
  };

  const runSuggestions = async (overrideType?: string, overrideCap?: number) => {
    setLoading(true);
    setError(null);
    try {
      const startTime = combineDateAndTime(dateStr, startHour);
      const endTime = combineDateAndTime(dateStr, endHour);
      if (new Date(endTime) <= new Date(startTime)) {
        setError('End time must be after start time.');
        setLoading(false);
        return;
      }
      const reqList = Object.entries(selectedResources)
        .filter(([, qty]) => qty > 0)
        .map(([resourceId, quantity]) => ({ resourceId, quantity }));
      const data = await facilityApi.getAiSuggestions(
        {
          startTime,
          endTime,
          participantCount: overrideCap ?? participantCount,
          facilityType: overrideType ?? facilityType,
          requiredResources: reqList,
          preferredBuildingId: preferredBuildingId || undefined,
          promptText: nlQuery.trim() || undefined,
        },
        organizationId
      );
      setResult(data);
    } catch (err: any) {
      setError(err?.message || 'Failed to compute facility recommendations.');
    } finally {
      setLoading(false);
    }
  };

  const chooseRecommendation = (rec: AiRecommendationItem, slotStart?: string, slotEnd?: string) => {
    const reqList = Object.entries(selectedResources)
      .filter(([, qty]) => qty > 0)
      .map(([resourceId, quantity]) => ({ resourceId, quantity }));
    onSelectForBooking({
      facilityId: rec.facility.id,
      startTime: slotStart || combineDateAndTime(dateStr, startHour),
      endTime: slotEnd || combineDateAndTime(dateStr, endHour),
      participantCount,
      allocationMode: 'AI',
      aiSuggestionId: result?.suggestionId,
      requiredResources: reqList,
      title: nlQuery.trim() ? nlQuery.trim().slice(0, 80) : `${rec.facility.name} Session`,
    });
  };

  return (
    <div className="space-y-5">
      {/* NL Query Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-600 dark:text-violet-400" />
              AI Allocation Assistant
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Describe room size, facility type, and equipment in plain English or refine constraints below. AI ranks spaces deterministically and never reserves without server authorization.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={nlQuery}
              onChange={(e) => setNlQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleNlParse();
              }}
              placeholder="e.g., Need an auditorium for 200 students with 4K projector and wireless microphones"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-9 pr-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-violet-500"
            />
          </div>
          <button
            type="button"
            disabled={parsingNl || loading}
            onClick={() => void handleNlParse()}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-violet-600 hover:bg-violet-700 disabled:opacity-60 px-4 py-2.5 text-xs font-semibold text-white transition-colors"
          >
            {parsingNl ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            Analyze & Rank
          </button>
        </div>

        {/* Structured Constraints */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Date</label>
            <input
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Start Time</label>
            <input
              type="time"
              value={startHour}
              onChange={(e) => setStartHour(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">End Time</label>
            <input
              type="time"
              value={endHour}
              onChange={(e) => setEndHour(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Participants</label>
            <input
              type="number"
              min={1}
              max={5000}
              value={participantCount}
              onChange={(e) => setParticipantCount(Math.max(1, Number(e.target.value || 1)))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100 tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Facility Type</label>
            <select
              value={facilityType}
              onChange={(e) => setFacilityType(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="ALL">Any Type</option>
              <option value="CLASSROOM">Classroom</option>
              <option value="LABORATORY">Laboratory</option>
              <option value="MEETING_ROOM">Meeting Room</option>
              <option value="AUDITORIUM">Auditorium</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">Preferred Building</label>
            <select
              value={preferredBuildingId}
              onChange={(e) => setPreferredBuildingId(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="">Any Building</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Required Equipment Checkboxes */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">Required Equipment</div>
          <div className="flex flex-wrap gap-2">
            {resources.map((r) => {
              const qty = selectedResources[r.id] || 0;
              return (
                <div
                  key={r.id}
                  className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                    qty > 0
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedResources((prev) => ({
                        ...prev,
                        [r.id]: prev[r.id] ? 0 : 1,
                      }))
                    }
                    className="font-medium"
                  >
                    {r.name}
                  </button>
                  {qty > 0 && (
                    <input
                      type="number"
                      min={1}
                      max={r.totalQuantity}
                      value={qty}
                      onChange={(e) =>
                        setSelectedResources((prev) => ({
                          ...prev,
                          [r.id]: Math.min(r.totalQuantity, Math.max(1, Number(e.target.value || 1))),
                        }))
                      }
                      aria-label={`${r.name} quantity`}
                      className="w-12 rounded border border-blue-300 dark:border-blue-700 bg-white dark:bg-slate-950 px-1 py-0.5 text-center text-[11px] tabular-nums"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={loading}
            onClick={() => void runSuggestions()}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <SlidersHorizontal className="h-4 w-4" />}
            Compute Facility Rankings
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {result && (
        <div className="space-y-4">
          {result.aiNarrative && (
            <div className="rounded-xl border border-violet-200 dark:border-violet-800/70 bg-violet-50/70 dark:bg-violet-950/30 p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-violet-900 dark:text-violet-200">
                <span className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  Allocation Summary
                </span>
                <span className="text-[11px] font-normal opacity-80">{result.advisoryOnlyNotice}</span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">{result.aiNarrative.summary}</p>
              <p className="text-xs text-slate-600 dark:text-slate-300">{result.aiNarrative.topPickReason}</p>
            </div>
          )}

          {/* Ranked Facilities */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {result.recommendations.map((rec, index) => (
              <div
                key={rec.facility.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono font-bold text-slate-400">#{index + 1}</span>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{rec.facility.name}</h4>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-3 mt-1 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Building2 className="h-3 w-3" />
                          {rec.facility.buildingName} · {rec.facility.code}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Users className="h-3 w-3" />
                          {rec.facility.capacity} seats
                        </span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                        {rec.score.toFixed(1)}
                      </div>
                      <div
                        className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                          rec.available ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {rec.available ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                        {rec.available ? 'Available' : 'Blocked / Conflict'}
                      </div>
                    </div>
                  </div>

                  {/* Factor breakdown bars */}
                  <div className="grid grid-cols-5 gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                    <div>Cap: {rec.breakdown.capacityFit ?? 0}</div>
                    <div>Equip: {rec.breakdown.equipmentMatch ?? 0}</div>
                    <div>Avail: {rec.breakdown.availability ?? 0}</div>
                    <div>Bldg: {rec.breakdown.buildingProximity ?? 0}</div>
                    <div>Bal: {rec.breakdown.utilizationBalance ?? 0}</div>
                  </div>

                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {rec.reasons.map((rsn, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0 mt-0.5" />
                        <span>{rsn}</span>
                      </li>
                    ))}
                    {rec.conflicts.map((cnf, i) => (
                      <li key={`c-${i}`} className="flex items-start gap-1.5 text-rose-700 dark:text-rose-300">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                        <span>{cnf}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex justify-end pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => chooseRecommendation(rec)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                      rec.available
                        ? 'bg-blue-600 hover:bg-blue-700 text-white'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {rec.available ? 'Select into Booking' : 'Inspect Anyway'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Alternative Time Slots */}
          {result.alternativeSlots.length > 0 && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                Recommended Alternative Conflict-Free Time Slots
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {result.alternativeSlots.map((slot, i) => {
                  const rec = result.recommendations.find((r) => r.facility.id === slot.facilityId);
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() =>
                        onSelectForBooking({
                          facilityId: slot.facilityId,
                          startTime: slot.startTime,
                          endTime: slot.endTime,
                          participantCount,
                          allocationMode: 'AI',
                          aiSuggestionId: result.suggestionId,
                          requiredResources: Object.entries(selectedResources)
                            .filter(([, q]) => q > 0)
                            .map(([resourceId, quantity]) => ({ resourceId, quantity })),
                        })
                      }
                      className="text-left rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 hover:border-blue-500 p-3 transition-colors"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {slot.facilityName} ({slot.facilityCode})
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                        {new Date(slot.startTime).toLocaleDateString()} ·{' '}
                        {new Date(slot.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} –{' '}
                        {new Date(slot.endTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                      {rec && (
                        <div className="text-[10px] text-blue-600 dark:text-blue-400 mt-1 font-medium">
                          Use this slot →
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// =============================================================================
// 2. NEW BOOKING FORM VIEW (HYBRID AI + MANUAL + OVERRIDE + S3 ATTACHMENTS)
// =============================================================================
interface NewBookingViewProps {
  facilities: Facility[];
  resources: EquipmentResource[];
  organizationId: string;
  isAdmin: boolean;
  prefill?: BookingPrefillDraft | null;
  onSuccess: () => Promise<void>;
}

export const NewBookingView: React.FC<NewBookingViewProps> = ({
  facilities,
  resources,
  organizationId,
  isAdmin,
  prefill,
  onSuccess,
}) => {
  const initialStart = extractDateAndTime(prefill?.startTime);
  const initialEnd = extractDateAndTime(prefill?.endTime);

  const [allocationMode, setAllocationMode] = useState<'MANUAL' | 'AI' | 'ADMIN_OVERRIDE'>(
    prefill?.allocationMode || 'MANUAL'
  );
  const [facilityId, setFacilityId] = useState<string>(prefill?.facilityId || facilities[0]?.id || '');
  const [title, setTitle] = useState<string>(prefill?.title || '');
  const [description, setDescription] = useState<string>('');
  const [dateStr, setDateStr] = useState<string>(initialStart.date);
  const [startTimeStr, setStartTimeStr] = useState<string>(initialStart.time);
  const [endTimeStr, setEndTimeStr] = useState<string>(
    prefill?.endTime ? initialEnd.time : '12:00'
  );
  const [participantCount, setParticipantCount] = useState<number>(prefill?.participantCount || 25);
  const [priority, setPriority] = useState<'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'>('NORMAL');
  const [recurrenceFreq, setRecurrenceFreq] = useState<'NONE' | 'DAILY' | 'WEEKLY' | 'BIWEEKLY'>('NONE');
  const [occurrences, setOccurrences] = useState<number>(2);
  const [overrideReason, setOverrideReason] = useState<string>('');
  const [selectedResources, setSelectedResources] = useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const item of prefill?.requiredResources || []) {
      map[item.resourceId] = item.quantity;
    }
    return map;
  });
  const [pendingFiles, setPendingFiles] = useState<Array<{ name: string; dataBase64: string }>>([]);
  const [availabilityStatus, setAvailabilityStatus] = useState<{ checked: boolean; available: boolean; conflicts: string[] } | null>(null);
  const [checkingAvail, setCheckingAvail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const selectedFacility = facilities.find((f) => f.id === facilityId);

  const handleCheckAvailability = async () => {
    if (!facilityId) return;
    setCheckingAvail(true);
    setError(null);
    try {
      const startTime = combineDateAndTime(dateStr, startTimeStr);
      const endTime = combineDateAndTime(dateStr, endTimeStr);
      if (new Date(endTime) <= new Date(startTime)) {
        setError('End time must be after start time.');
        setCheckingAvail(false);
        return;
      }
      const res = await facilityApi.checkAvailability({ facilityId, startTime, endTime }, organizationId);
      setAvailabilityStatus({
        checked: true,
        available: Boolean(res.available),
        conflicts: res.conflicts || [],
      });
    } catch (err: any) {
      setError(err?.message || 'Unable to verify availability.');
    } finally {
      setCheckingAvail(false);
    }
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      if (file.size > 10 * 1024 * 1024) {
        setError(`File "${file.name}" exceeds the 10 MB security ceiling.`);
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPendingFiles((prev) => [...prev, { name: file.name, dataBase64: reader.result as string }]);
        }
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!facilityId) {
      setError('Please select a facility.');
      return;
    }
    if (!title.trim()) {
      setError('Please enter a booking title.');
      return;
    }
    const startTime = combineDateAndTime(dateStr, startTimeStr);
    const endTime = combineDateAndTime(dateStr, endTimeStr);
    if (new Date(endTime) <= new Date(startTime)) {
      setError('End time must be strictly after start time.');
      return;
    }
    if (allocationMode === 'ADMIN_OVERRIDE' && !overrideReason.trim()) {
      setError('Administrator policy override requires an explicit audit justification.');
      return;
    }

    setSubmitting(true);
    try {
      const reqResources = Object.entries(selectedResources)
        .filter(([, qty]) => qty > 0)
        .map(([resourceId, quantity]) => ({ resourceId, quantity }));

      const res = await facilityApi.createBooking(
        {
          facilityId,
          title: title.trim(),
          description: description.trim(),
          startTime,
          endTime,
          participantCount,
          priority,
          allocationMode,
          overrideReason: allocationMode === 'ADMIN_OVERRIDE' ? overrideReason.trim() : '',
          aiSuggestionId: prefill?.aiSuggestionId || '',
          resources: reqResources,
          recurrenceRule:
            recurrenceFreq === 'NONE'
              ? { frequency: 'NONE', occurrences: 1 }
              : { frequency: recurrenceFreq, occurrences },
        },
        organizationId
      );

      for (const file of pendingFiles) {
        await facilityApi.uploadAttachment(
          {
            entityType: 'BOOKING',
            entityId: res.booking.id,
            originalFilename: file.name,
            dataBase64: file.dataBase64,
          },
          organizationId
        );
      }

      setSuccessMsg(
        `Reservation ${res.booking.referenceCode} created with status ${res.booking.status}${
          res.occurrencesCreated && res.occurrencesCreated > 1 ? ` (${res.occurrencesCreated} recurring occurrences)` : ''
        }.`
      );
      setTitle('');
      setDescription('');
      setPendingFiles([]);
      setAvailabilityStatus(null);
      await onSuccess();
    } catch (err: any) {
      setError(err?.message || 'Reservation rejected by server validation.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <div className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <CalendarPlus className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              New Facility Reservation
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Atomic concurrency-locked reservation with equipment quantity checks and buffer verification.
            </p>
          </div>

          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 p-0.5">
            {(['MANUAL', 'AI', ...(isAdmin ? ['ADMIN_OVERRIDE'] : [])] as Array<'MANUAL' | 'AI' | 'ADMIN_OVERRIDE'>).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setAllocationMode(m)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  allocationMode === m
                    ? 'bg-white dark:bg-blue-600 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {m === 'MANUAL' ? 'Manual Mode' : m === 'AI' ? 'AI Assisted' : 'Admin Override'}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3.5 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-3.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Booking Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Inter-Department Robotics Workshop"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
              Target Facility *
            </label>
            <select
              value={facilityId}
              onChange={(e) => {
                setFacilityId(e.target.value);
                setAvailabilityStatus(null);
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            >
              {facilities.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.code} — {f.name} ({f.facilityType} · {f.capacity} cap · {f.status})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Date *</label>
            <input
              type="date"
              required
              value={dateStr}
              onChange={(e) => {
                setDateStr(e.target.value);
                setAvailabilityStatus(null);
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Start *</label>
              <input
                type="time"
                required
                value={startTimeStr}
                onChange={(e) => {
                  setStartTimeStr(e.target.value);
                  setAvailabilityStatus(null);
                }}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">End *</label>
              <input
                type="time"
                required
                value={endTimeStr}
                onChange={(e) => {
                  setEndTimeStr(e.target.value);
                  setAvailabilityStatus(null);
                }}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Participant Count *</label>
            <input
              type="number"
              min={1}
              max={5000}
              value={participantCount}
              onChange={(e) => setParticipantCount(Math.max(1, Number(e.target.value || 1)))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as any)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="LOW">Low</option>
              <option value="NORMAL">Normal</option>
              <option value="HIGH">High</option>
              <option value="URGENT">Urgent (Institutional Priority)</option>
            </select>
          </div>

          {/* Recurring Series */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1 flex items-center gap-1.5">
              <Repeat className="h-3.5 w-3.5 text-slate-400" />
              Recurrence
            </label>
            <select
              value={recurrenceFreq}
              onChange={(e) => setRecurrenceFreq(e.target.value as any)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="NONE">Single Occurrence</option>
              <option value="DAILY">Daily Series</option>
              <option value="WEEKLY">Weekly Series</option>
              <option value="BIWEEKLY">Biweekly Series</option>
            </select>
          </div>

          {recurrenceFreq !== 'NONE' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Total Occurrences (2–12)
              </label>
              <input
                type="number"
                min={2}
                max={12}
                value={occurrences}
                onChange={(e) => setOccurrences(Math.min(12, Math.max(2, Number(e.target.value || 2))))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>
          )}

          {allocationMode === 'ADMIN_OVERRIDE' && (
            <div className="sm:col-span-2 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-900 dark:text-amber-200">
                <ShieldAlert className="h-4 w-4" />
                Authorized Policy Override Workflow
              </div>
              <input
                type="text"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                placeholder="Required audit justification (e.g., Accreditation inspection override)"
                className="w-full rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">Description / Agenda</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Purpose, setup notes, or safety requirements..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          {/* Equipment allocation */}
          <div className="sm:col-span-2 space-y-2">
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">Reserve Shared Equipment</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {resources.map((r) => {
                const qty = selectedResources[r.id] || 0;
                return (
                  <div
                    key={r.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-800 dark:text-slate-100">{r.name}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {r.category} · Pool: {r.totalQuantity} {r.unitLabel}
                      </div>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={r.totalQuantity}
                      value={qty}
                      onChange={(e) =>
                        setSelectedResources((prev) => ({
                          ...prev,
                          [r.id]: Math.min(r.totalQuantity, Math.max(0, Number(e.target.value || 0))),
                        }))
                      }
                      aria-label={`Quantity for ${r.name}`}
                      className="w-16 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-center text-xs tabular-nums"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Attachments */}
          <div className="sm:col-span-2 space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">
              Supporting Documents (PDF, PNG, JPEG, WEBP — max 10 MB, encrypted private storage)
            </label>
            <label className="inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:border-blue-500 cursor-pointer">
              <Paperclip className="h-3.5 w-3.5" />
              Attach Approval Memo / Floor Plan
              <input
                type="file"
                accept=".pdf,image/png,image/jpeg,image/webp"
                multiple
                onChange={handleFilePick}
                className="hidden"
              />
            </label>
            {pendingFiles.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {pendingFiles.map((f, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-2 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1 text-xs"
                  >
                    {f.name}
                    <button
                      type="button"
                      onClick={() => setPendingFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-500 font-bold"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            disabled={checkingAvail}
            onClick={() => void handleCheckAvailability()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {checkingAvail ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clock className="h-4 w-4" />}
            Verify Live Availability
          </button>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 px-5 py-2.5 text-xs font-semibold text-white"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
            Confirm Reservation
          </button>
        </div>
      </div>

      {/* Right Column: Live Space Policy & Availability Inspector */}
      <div className="space-y-4">
        {selectedFacility && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-5 space-y-3">
            <div className="text-xs font-mono text-blue-600 dark:text-blue-400">{selectedFacility.code}</div>
            <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{selectedFacility.name}</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400">{selectedFacility.description || 'Managed institutional space.'}</p>

            <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-slate-100 dark:border-slate-800 tabular-nums">
              <div>
                <div className="text-slate-400 text-[11px]">Capacity</div>
                <div className="font-semibold text-slate-800 dark:text-slate-100">{selectedFacility.capacity} seats</div>
              </div>
              <div>
                <div className="text-slate-400 text-[11px]">Approval Policy</div>
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  {selectedFacility.requiresApproval ? 'Admin Approval' : 'Instant Confirm'}
                </div>
              </div>
              <div>
                <div className="text-slate-400 text-[11px]">Setup Buffer</div>
                <div className="font-semibold text-slate-800 dark:text-slate-100">{selectedFacility.bufferBeforeMins} min</div>
              </div>
              <div>
                <div className="text-slate-400 text-[11px]">Cleanup Buffer</div>
                <div className="font-semibold text-slate-800 dark:text-slate-100">{selectedFacility.bufferAfterMins} min</div>
              </div>
            </div>

            {selectedFacility.features.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Built-In Features</div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedFacility.features.map((ft) => (
                    <span
                      key={ft.id}
                      className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-0.5 text-[11px] text-slate-700 dark:text-slate-200"
                    >
                      {ft.featureLabel}: {ft.featureValue}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {availabilityStatus && (
          <div
            className={`rounded-xl border p-4 space-y-2 text-xs ${
              availabilityStatus.available
                ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-100'
                : 'border-rose-200 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/30 text-rose-900 dark:text-rose-100'
            }`}
          >
            <div className="flex items-center gap-2 font-bold">
              {availabilityStatus.available ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              )}
              {availabilityStatus.available ? 'Slot Verified Available' : 'Slot Conflict Detected'}
            </div>
            {availabilityStatus.conflicts.map((c, idx) => (
              <div key={idx} className="leading-relaxed">
                • {c}
              </div>
            ))}
          </div>
        )}
      </div>
    </form>
  );
};
