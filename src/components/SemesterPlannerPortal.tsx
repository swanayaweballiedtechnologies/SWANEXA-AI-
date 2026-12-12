/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarRange,
  CheckCircle2,
  Circle,
  Plus,
  RefreshCw,
  AlertTriangle,
  Award,
  Clock,
} from 'lucide-react';
import type { User } from '../db/mockDb';
import type {
  AcademicCalendarEvent,
  AcademicCalendarEventType,
  AcademicYearRecord,
  SemesterPlan,
} from '../types/erpModules';
import { erpMutate, fetchErpWorkspace } from '../utils/erpApi';

interface SemesterPlannerPortalProps {
  currentUser: User;
  institutionId: string;
  isDemoSandbox?: boolean;
  onRefreshAllData?: () => void;
}

const EVENT_TYPE_BADGE: Record<AcademicCalendarEventType, string> = {
  COMMENCEMENT: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  HOLIDAY: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  EXAM: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  ASSIGNMENT_DEADLINE: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  PROJECT_SUBMISSION: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
  INTERNSHIP: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  MILESTONE: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
};

export default function SemesterPlannerPortal({
  currentUser,
  institutionId,
  isDemoSandbox = false,
  onRefreshAllData,
}: SemesterPlannerPortalProps) {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [years, setYears] = useState<AcademicYearRecord[]>([]);
  const [plans, setPlans] = useState<SemesterPlan[]>([]);
  const [events, setEvents] = useState<AcademicCalendarEvent[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');

  const [planForm, setPlanForm] = useState({
    title: '',
    departmentName: 'Computer Science & Engineering',
    semesterNumber: 4,
    commencementDate: '2026-07-15',
    instructionEndDate: '2026-11-10',
    examStartDate: '2026-11-18',
    examEndDate: '2026-12-05',
    workingDaysTarget: 90,
  });

  const [eventForm, setEventForm] = useState({
    title: '',
    eventType: 'MILESTONE' as AcademicCalendarEventType,
    startDate: '2026-11-01',
    endDate: '2026-11-01',
    departmentName: 'Computer Science & Engineering',
    description: '',
  });

  const role = (currentUser.role || '').toUpperCase();
  const canEdit =
    isDemoSandbox ||
    ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'COURSE_DIRECTOR', 'TUTOR', 'INSTRUCTOR', 'ADMIN', 'ACADEMIC_ADMIN'].includes(role);
  const canApprove =
    isDemoSandbox ||
    ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'ACADEMIC_ADMIN', 'HOD'].includes(role);

  const loadData = async () => {
    setLoading(true);
    try {
      const ws = await fetchErpWorkspace({ institutionId, isDemo: isDemoSandbox });
      setYears(ws.academicYears || []);
      setPlans(ws.semesterPlans || []);
      setEvents(ws.calendarEvents || []);
      if (ws.semesterPlans?.length) {
        setSelectedPlanId((prev) => prev || ws.semesterPlans[0].id);
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to load semester planner.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [institutionId, isDemoSandbox]);

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await erpMutate<{ semesterPlan: SemesterPlan }>(
        '/api/erp/semester-plans',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        {
          ...planForm,
          academicYearId: years[0]?.id,
          approvalStatus: 'SUBMITTED',
        }
      );
      setPlans((prev) => [res.semesterPlan, ...prev]);
      setSelectedPlanId(res.semesterPlan.id);
      setPlanForm((p) => ({ ...p, title: '' }));
      setNotice({ type: 'ok', text: `Semester plan "${res.semesterPlan.title}" saved.` });
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to save semester plan.' });
    } finally {
      setBusy(false);
    }
  };

  const handleApprovePlan = async (planId: string, approvalStatus: SemesterPlan['approvalStatus']) => {
    setBusy(true);
    try {
      const res = await erpMutate<{ semesterPlan: SemesterPlan }>(
        `/api/erp/semester-plans/${planId}/transition`,
        'PATCH',
        { institutionId, isDemo: isDemoSandbox },
        { approvalStatus }
      );
      setPlans((prev) => prev.map((p) => (p.id === planId ? res.semesterPlan : p)));
      setNotice({ type: 'ok', text: `Plan marked ${approvalStatus}.` });
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to update plan approval.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCalendarEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await erpMutate<{ calendarEvent: AcademicCalendarEvent }>(
        '/api/erp/calendar-events',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        {
          ...eventForm,
          semesterPlanId: selectedPlanId || plans[0]?.id || '',
        }
      );
      setEvents((prev) => [...prev, res.calendarEvent]);
      setEventForm((p) => ({ ...p, title: '', description: '' }));
      setNotice({ type: 'ok', text: `Milestone "${res.calendarEvent.title}" added to academic calendar.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to add calendar milestone.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleEvent = async (ev: AcademicCalendarEvent) => {
    if (!canEdit) return;
    setBusy(true);
    try {
      const res = await erpMutate<{ calendarEvent: AcademicCalendarEvent }>(
        `/api/erp/calendar-events/${ev.id}/toggle`,
        'PATCH',
        { institutionId, isDemo: isDemoSandbox },
        {}
      );
      setEvents((prev) => prev.map((item) => (item.id === ev.id ? res.calendarEvent : item)));
      loadData();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to toggle milestone status.' });
    } finally {
      setBusy(false);
    }
  };

  const visibleEvents = useMemo(() => {
    return events
      .filter((e) => (!selectedPlanId || !e.semesterPlanId || e.semesterPlanId === selectedPlanId))
      .filter((e) => typeFilter === 'ALL' || e.eventType === typeFilter)
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [events, selectedPlanId, typeFilter]);

  return (
    <div className="space-y-6">
      <div className="bg-[#060b1d] border border-blue-500/20 rounded-xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <CalendarRange className="w-5 h-5 text-blue-400" />
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-blue-300">
              MODULE 04 · ACADEMIC GOVERNANCE
            </span>
          </div>
          <h2 className="text-xl font-serif font-bold text-white">Semester &amp; Academic Planner</h2>
          <p className="text-xs text-slate-400">
            Configure academic terms, examination windows, holidays, assignment deadlines, and milestone progress tracking.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {years.map((y) => (
            <span key={y.id} className="px-3 py-1 bg-blue-500/15 border border-blue-400/30 rounded-lg text-xs font-mono text-blue-200">
              AY {y.label} · {y.status}
            </span>
          ))}
          <button
            type="button"
            onClick={loadData}
            className="p-2 bg-[#0b132b] border border-slate-700 rounded-lg text-slate-300 hover:text-white cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center justify-between ${
            notice.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            {notice.text}
          </span>
          <button type="button" onClick={() => setNotice(null)} className="text-[10px] font-mono underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Semester Plans Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {plans.map((p) => (
          <div
            key={p.id}
            onClick={() => setSelectedPlanId(p.id)}
            className={`bg-[#060b1d] border rounded-xl p-5 space-y-3 cursor-pointer transition-all ${
              selectedPlanId === p.id ? 'border-blue-400/60 ring-1 ring-blue-500/30' : 'border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-mono text-amber-300 uppercase">
                  Semester {p.semesterNumber} · {p.departmentName}
                </p>
                <h3 className="text-base font-bold text-white mt-0.5">{p.title}</h3>
              </div>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                  p.approvalStatus === 'APPROVED'
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                }`}
              >
                {p.approvalStatus}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] font-mono text-slate-300">
              <div className="p-2 bg-[#0b132b] rounded border border-slate-800">
                <span className="text-[9px] text-slate-500 block">COMMENCEMENT</span>
                {p.commencementDate}
              </div>
              <div className="p-2 bg-[#0b132b] rounded border border-slate-800">
                <span className="text-[9px] text-slate-500 block">EXAMS WINDOW</span>
                {p.examStartDate}
              </div>
              <div className="p-2 bg-[#0b132b] rounded border border-slate-800">
                <span className="text-[9px] text-slate-500 block">WORKING DAYS</span>
                {p.workingDaysTarget} Days
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] font-mono">
                <span className="text-slate-400">Milestone Completion</span>
                <span className="text-blue-300 font-bold">{p.progressPercentage}%</span>
              </div>
              <progress
                value={Math.min(100, Math.max(0, p.progressPercentage))}
                max={100}
                className="w-full h-2 rounded-full overflow-hidden accent-blue-500 bg-[#0b132b]"
              />
            </div>

            {canApprove && p.approvalStatus !== 'APPROVED' && (
              <div className="flex gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  disabled={busy}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleApprovePlan(p.id, 'APPROVED');
                  }}
                  className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-bold cursor-pointer"
                >
                  Approve Plan
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleApprovePlan(p.id, 'RETURNED');
                  }}
                  className="px-3 py-1 bg-orange-500/15 border border-orange-500/30 text-orange-300 rounded text-xs cursor-pointer"
                >
                  Return
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Calendar Milestones & Creation Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#060b1d] border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-400" />
              Academic Calendar &amp; Milestones ({visibleEvents.length})
            </h3>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="bg-[#0b132b] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
            >
              <option value="ALL">All Types</option>
              <option value="COMMENCEMENT">Commencement</option>
              <option value="EXAM">Examinations</option>
              <option value="HOLIDAY">Holidays</option>
              <option value="ASSIGNMENT_DEADLINE">Assignment Deadlines</option>
              <option value="PROJECT_SUBMISSION">Project Reviews</option>
              <option value="INTERNSHIP">Internships</option>
              <option value="MILESTONE">Milestones</option>
            </select>
          </div>

          <div className="space-y-2.5">
            {visibleEvents.map((ev) => (
              <div
                key={ev.id}
                className="p-3.5 bg-[#0b132b] border border-slate-800 rounded-xl flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    disabled={!canEdit || busy}
                    onClick={() => handleToggleEvent(ev)}
                    className="mt-0.5 text-slate-300 hover:text-emerald-400 cursor-pointer shrink-0"
                    title="Toggle completion"
                  >
                    {ev.completed ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-500" />
                    )}
                  </button>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2 py-0.5 rounded text-[9px] font-mono uppercase border ${EVENT_TYPE_BADGE[ev.eventType]}`}>
                        {ev.eventType.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">
                        {ev.startDate}{ev.endDate !== ev.startDate ? ` → ${ev.endDate}` : ''}
                      </span>
                    </div>
                    <h4 className={`text-sm font-semibold ${ev.completed ? 'text-slate-400 line-through' : 'text-white'}`}>
                      {ev.title}
                    </h4>
                    {ev.description && <p className="text-xs text-slate-400">{ev.description}</p>}
                  </div>
                </div>
              </div>
            ))}
            {visibleEvents.length === 0 && (
              <p className="text-xs text-slate-500 italic py-6 text-center">No calendar milestones in this view.</p>
            )}
          </div>
        </div>

        {canEdit && (
          <div className="lg:col-span-5 space-y-5">
            <form onSubmit={handleCreateCalendarEvent} className="bg-[#060b1d] border border-slate-800 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-400" />
                Add Calendar Milestone / Exam / Holiday
              </h3>
              <input
                type="text"
                required
                placeholder="Milestone Title (e.g. Internal Test II)"
                value={eventForm.title}
                onChange={(e) => setEventForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={eventForm.eventType}
                  onChange={(e) => setEventForm((p) => ({ ...p, eventType: e.target.value as AcademicCalendarEventType }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                >
                  <option value="MILESTONE">Milestone</option>
                  <option value="EXAM">Examination</option>
                  <option value="HOLIDAY">Holiday</option>
                  <option value="ASSIGNMENT_DEADLINE">Assignment Deadline</option>
                  <option value="PROJECT_SUBMISSION">Project Review</option>
                  <option value="INTERNSHIP">Internship</option>
                  <option value="COMMENCEMENT">Commencement</option>
                </select>
                <input
                  type="date"
                  required
                  value={eventForm.startDate}
                  onChange={(e) => setEventForm((p) => ({ ...p, startDate: e.target.value, endDate: e.target.value }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                />
              </div>
              <textarea
                rows={2}
                placeholder="Instructions or scope..."
                value={eventForm.description}
                onChange={(e) => setEventForm((p) => ({ ...p, description: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
              />
              <button type="submit" disabled={busy} className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg cursor-pointer">
                Add to Academic Calendar
              </button>
            </form>

            <form onSubmit={handleCreatePlan} className="bg-[#060b1d] border border-slate-800 rounded-xl p-5 space-y-3 text-xs">
              <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-400" />
                Create Semester Plan
              </h3>
              <input
                type="text"
                required
                placeholder="Plan Title (e.g. Even Semester 2027)"
                value={planForm.title}
                onChange={(e) => setPlanForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={planForm.departmentName}
                  onChange={(e) => setPlanForm((p) => ({ ...p, departmentName: e.target.value }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
                />
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={planForm.semesterNumber}
                  onChange={(e) => setPlanForm((p) => ({ ...p, semesterNumber: Number(e.target.value) }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                />
                <input
                  type="date"
                  value={planForm.commencementDate}
                  onChange={(e) => setPlanForm((p) => ({ ...p, commencementDate: e.target.value }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                />
                <input
                  type="date"
                  value={planForm.examStartDate}
                  onChange={(e) => setPlanForm((p) => ({ ...p, examStartDate: e.target.value }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                />
              </div>
              <button type="submit" disabled={busy} className="w-full py-2 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg cursor-pointer">
                Save &amp; Submit Plan
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
