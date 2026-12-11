/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FileSignature,
  Loader2,
  Megaphone,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { User } from '../db/mockDb';
import type { ErpModulesWorkspacePayload } from '../types/erpModules';
import { erpMutate, fetchErpWorkspace } from '../utils/erpApi';

interface PrincipalApprovalCenterProps {
  currentUser: User;
  institutionId: string;
  institutionName: string;
  isDemoSandbox?: boolean;
  onRefreshAllData?: () => void;
}

type ApprovalFilter =
  | 'ALL'
  | 'LETTERS'
  | 'ANNOUNCEMENTS'
  | 'EVENTS'
  | 'VENUES'
  | 'PLANS'
  | 'CURRICULUM'
  | 'MARKS';

export const PrincipalApprovalCenter: React.FC<PrincipalApprovalCenterProps> = ({
  currentUser,
  institutionId,
  institutionName,
  isDemoSandbox = false,
  onRefreshAllData,
}) => {
  const [workspace, setWorkspace] = useState<ErpModulesWorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [filter, setFilter] = useState<ApprovalFilter>('ALL');
  const [remarkNote, setRemarkNote] = useState('');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const role = String(currentUser.role || '').toUpperCase();
  const isPrincipalTier = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'ACADEMIC_ADMIN'].includes(role);
  const isHodOrLead = isPrincipalTier || role === 'HOD' || role === 'EXAM_CONTROLLER';
  const scope = useMemo(() => ({ institutionId, isDemo: isDemoSandbox }), [institutionId, isDemoSandbox]);

  const loadWorkspace = async () => {
    setLoading(true);
    try {
      const data = await fetchErpWorkspace(scope);
      setWorkspace(data);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to load executive approval queue.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, [institutionId, isDemoSandbox]);

  const runAction = async (
    key: string,
    path: string,
    method: 'POST' | 'PATCH',
    body: Record<string, any>,
    successMsg: string
  ) => {
    setBusyKey(key);
    setNotice(null);
    try {
      await erpMutate(path, method, scope, body);
      setNotice({ type: 'ok', text: successMsg });
      setRemarkNote('');
      await loadWorkspace();
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Approval action failed.' });
    } finally {
      setBusyKey(null);
    }
  };

  const pendingLetters = useMemo(
    () =>
      (workspace?.certificateRequests || []).filter(
        (r) => !['PRINCIPAL_APPROVED', 'REJECTED'].includes(r.workflowStatus)
      ),
    [workspace]
  );

  const pendingAnnouncements = useMemo(
    () =>
      (workspace?.departmentAnnouncements || []).filter((a) =>
        ['PENDING_APPROVAL', 'DRAFT'].includes(a.status)
      ),
    [workspace]
  );

  const pendingEvents = useMemo(
    () =>
      (workspace?.institutionalEvents || []).filter((e) => e.approvalStatus === 'PENDING_PRINCIPAL'),
    [workspace]
  );

  const pendingVenues = useMemo(
    () => (workspace?.venueBookings || []).filter((b) => b.approvalStatus === 'PENDING'),
    [workspace]
  );

  const pendingPlans = useMemo(
    () =>
      (workspace?.semesterPlans || []).filter((p) => ['SUBMITTED', 'DRAFT'].includes(p.approvalStatus)),
    [workspace]
  );

  const pendingCourses = useMemo(
    () =>
      (workspace?.courseBlueprints || []).filter((c) =>
        ['DRAFT', 'HOD_PENDING', 'PRINCIPAL_PENDING'].includes(c.approvalStatus)
      ),
    [workspace]
  );

  const pendingSyllabi = useMemo(
    () =>
      (workspace?.syllabusDocuments || []).filter((s) =>
        ['DRAFT', 'HOD_APPROVED'].includes(s.approvalStatus)
      ),
    [workspace]
  );

  const pendingMarksBatches = useMemo(() => {
    const map = new Map<
      string,
      {
        batchKey: string;
        subjectCode: string;
        subjectName: string;
        semesterNumber: number;
        workflowStatus: string;
        entryIds: string[];
      }
    >();

    for (const entry of workspace?.marksEntries || []) {
      if (!['SUBMITTED_TO_HOD', 'CONTROLLER_LOCKED'].includes(entry.workflowStatus)) continue;
      const key = `${entry.subjectCode}::${entry.semesterNumber}::${entry.workflowStatus}`;
      const existing = map.get(key);
      if (existing) {
        existing.entryIds.push(entry.id);
      } else {
        map.set(key, {
          batchKey: key,
          subjectCode: entry.subjectCode,
          subjectName: entry.subjectName,
          semesterNumber: entry.semesterNumber,
          workflowStatus: entry.workflowStatus,
          entryIds: [entry.id],
        });
      }
    }
    return Array.from(map.values());
  }, [workspace]);

  const pendingRevaluations = useMemo(
    () =>
      (workspace?.revaluationRequests || []).filter((r) =>
        ['REQUESTED', 'UNDER_REVIEW'].includes(r.status)
      ),
    [workspace]
  );

  const totalPending =
    pendingLetters.length +
    pendingAnnouncements.length +
    pendingEvents.length +
    pendingVenues.length +
    pendingPlans.length +
    pendingCourses.length +
    pendingSyllabi.length +
    pendingMarksBatches.length +
    pendingRevaluations.length;

  const filterTabs: { id: ApprovalFilter; label: string; count: number }[] = [
    { id: 'ALL', label: 'All Queues', count: totalPending },
    { id: 'LETTERS', label: 'Request Letters', count: pendingLetters.length },
    { id: 'ANNOUNCEMENTS', label: 'Dept Notices', count: pendingAnnouncements.length },
    { id: 'EVENTS', label: 'Events / IV / LLL', count: pendingEvents.length },
    { id: 'VENUES', label: 'Venue Bookings', count: pendingVenues.length },
    { id: 'PLANS', label: 'Semester Plans', count: pendingPlans.length },
    { id: 'CURRICULUM', label: 'Courses & Syllabi', count: pendingCourses.length + pendingSyllabi.length },
    { id: 'MARKS', label: 'Marks & Revaluation', count: pendingMarksBatches.length + pendingRevaluations.length },
  ];

  const show = (tab: ApprovalFilter) => filter === 'ALL' || filter === tab;

  return (
    <div className="space-y-6">
      <div className="bg-[#0b132b]/85 border border-blue-500/20 rounded-xl p-6 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-amber-400 text-xs font-mono uppercase tracking-wider mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>Unified Principal & Institutional Approval Centre</span>
            </div>
            <h2 className="text-2xl font-serif text-white tracking-tight">
              {institutionName} — Executive Sign-Off Desk
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Consolidates bonafide letters, department notices, IV/LLL events, venue bookings, curriculum approvals, and exam results into one governed queue.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="px-4 py-2 rounded-lg bg-slate-950/70 border border-slate-800 text-right">
              <p className="text-[10px] font-mono uppercase text-slate-500">Pending Sign-Offs</p>
              <p className="text-xl font-bold text-amber-400">{totalPending}</p>
            </div>
            <button
              type="button"
              onClick={loadWorkspace}
              disabled={loading}
              className="px-4 py-2.5 bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-200 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RotateCcw className="w-3.5 h-3.5" />}
              Sync Queue
            </button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3">
          <input
            type="text"
            value={remarkNote}
            onChange={(e) => setRemarkNote(e.target.value)}
            placeholder="Optional executive remark / decision note attached to next action..."
            className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/50"
          />
          <div className="flex flex-wrap gap-1.5 items-center">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-amber-500 text-slate-950 font-bold'
                    : 'bg-slate-900 border border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>
        </div>

        {notice && (
          <div
            className={`mt-4 px-4 py-2.5 rounded-lg border text-xs flex items-center justify-between ${
              notice.type === 'ok'
                ? 'bg-emerald-950/50 border-emerald-500/30 text-emerald-200'
                : 'bg-rose-950/50 border-rose-500/30 text-rose-200'
            }`}
          >
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-[11px] underline ml-3 cursor-pointer">
              Dismiss
            </button>
          </div>
        )}
      </div>

      {!isHodOrLead && (
        <div className="p-4 rounded-xl bg-amber-950/30 border border-amber-500/30 text-xs text-amber-200">
          Read-only view: Only Principal, Managing Director, HOD, Exam Controller, or Admin roles can finalize executive sign-offs.
        </div>
      )}

      {loading && !workspace ? (
        <div className="p-12 text-center text-slate-400 text-sm bg-[#0b132b]/60 border border-slate-800 rounded-xl">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-400" />
          Loading pending institutional workflows...
        </div>
      ) : totalPending === 0 ? (
        <div className="p-12 text-center bg-[#0b132b]/60 border border-slate-800 rounded-xl">
          <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto mb-3" />
          <h3 className="text-lg font-serif text-white">All Executive Approval Queues Are Clear</h3>
          <p className="text-xs text-slate-400 mt-1">
            Zero pending letters, department notices, events, venue bookings, plans, syllabi, or marks batches.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* 1. REQUEST LETTERS */}
          {show('LETTERS') && pendingLetters.length > 0 && (
            <section className="bg-[#0b132b]/75 border border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <FileSignature className="w-4 h-4 text-amber-400" />
                  Request Letters & Certificates ({pendingLetters.length})
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingLetters.map((req) => (
                  <div key={req.id} className="p-4 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-mono text-amber-400">{req.requestNo} · {req.category}</p>
                        <p className="text-sm font-semibold text-white">{req.studentName} ({req.registerNumber})</p>
                        <p className="text-[11px] text-slate-400">{req.departmentName} · {req.courseName}</p>
                      </div>
                      <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-blue-500/15 text-blue-300 border border-blue-500/30">
                        {req.workflowStatus}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{req.purpose}</p>
                    {isHodOrLead && (
                      <div className="flex flex-wrap gap-2 pt-2">
                        {isPrincipalTier ? (
                          <button
                            type="button"
                            disabled={busyKey === req.id}
                            onClick={() =>
                              runAction(
                                req.id,
                                `/api/erp/letters/requests/${req.id}/transition`,
                                'PATCH',
                                { workflowStatus: 'PRINCIPAL_APPROVED', remarks: remarkNote || 'Principal Digital Seal Applied' },
                                `Signed & sealed letter ${req.requestNo}.`
                              )
                            }
                            className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Issue Final Seal
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busyKey === req.id}
                            onClick={() =>
                              runAction(
                                req.id,
                                `/api/erp/letters/requests/${req.id}/transition`,
                                'PATCH',
                                { workflowStatus: 'HOD_VERIFIED', remarks: remarkNote || 'HOD Endorsed' },
                                `Endorsed letter ${req.requestNo} for Principal seal.`
                              )
                            }
                            className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            HOD Verify
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyKey === req.id}
                          onClick={() =>
                            runAction(
                              req.id,
                              `/api/erp/letters/requests/${req.id}/transition`,
                              'PATCH',
                              { workflowStatus: 'RETURNED', remarks: remarkNote || 'Returned for additional details' },
                              `Returned ${req.requestNo} to applicant.`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                        >
                          Return
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === req.id}
                          onClick={() =>
                            runAction(
                              req.id,
                              `/api/erp/letters/requests/${req.id}/transition`,
                              'PATCH',
                              { workflowStatus: 'REJECTED', remarks: remarkNote || 'Declined by executive desk' },
                              `Declined request ${req.requestNo}.`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-rose-900/50 hover:bg-rose-800/60 text-rose-200 text-[11px] flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 2. DEPARTMENT EVENT ANNOUNCEMENTS */}
          {show('ANNOUNCEMENTS') && pendingAnnouncements.length > 0 && (
            <section className="bg-[#0b132b]/75 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-blue-400" />
                Department Event Announcements ({pendingAnnouncements.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingAnnouncements.map((ann) => (
                  <div key={ann.id} className="p-4 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-mono text-blue-400">{ann.departmentName} · {ann.eventType}</p>
                        <p className="text-sm font-semibold text-white">{ann.title}</p>
                        <p className="text-[11px] text-slate-400">{ann.eventDate} · {ann.venue} · Target: {ann.targetAudience}</p>
                      </div>
                      <span className="px-2 py-0.5 text-[10px] font-mono rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                        {ann.priority}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{ann.summary}</p>
                    {isHodOrLead && (
                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          disabled={busyKey === ann.id}
                          onClick={() =>
                            runAction(
                              ann.id,
                              `/api/erp/department-announcements/${ann.id}/transition`,
                              'PATCH',
                              { status: 'PUBLISHED' },
                              `Published announcement "${ann.title}".`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Approve & Publish Notice
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === ann.id}
                          onClick={() =>
                            runAction(
                              ann.id,
                              `/api/erp/department-announcements/${ann.id}/transition`,
                              'PATCH',
                              { status: 'ARCHIVED' },
                              `Archived announcement "${ann.title}".`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] cursor-pointer"
                        >
                          Archive
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 3. INSTITUTIONAL EVENTS, INDUSTRIAL VISITS & LLL */}
          {show('EVENTS') && pendingEvents.length > 0 && (
            <section className="bg-[#0b132b]/75 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                Events, Industrial Visits (IV) & LLL Approvals ({pendingEvents.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingEvents.map((ev) => (
                  <div key={ev.id} className="p-4 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-xs font-mono text-emerald-400">{ev.category} · {ev.departmentName}</p>
                        <p className="text-sm font-semibold text-white">{ev.title}</p>
                        <p className="text-[11px] text-slate-400">
                          {ev.eventDate} ({ev.startTime}–{ev.endTime}) · {ev.venueName}
                        </p>
                      </div>
                      <span className="text-xs font-mono text-amber-300">
                        ₹{ev.budgetAllocated.toLocaleString()}
                      </span>
                    </div>
                    {(ev.industryPartner || ev.destinationCity || ev.lllCredits) && (
                      <p className="text-[11px] text-slate-300 bg-slate-900/90 px-2.5 py-1.5 rounded border border-slate-800">
                        {ev.industryPartner ? `Partner: ${ev.industryPartner}` : ''}{' '}
                        {ev.destinationCity ? `· City: ${ev.destinationCity}` : ''}{' '}
                        {ev.lllCredits ? `· LLL Credits: ${ev.lllCredits}` : ''}
                      </p>
                    )}
                    {isHodOrLead && (
                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          disabled={busyKey === ev.id}
                          onClick={() =>
                            runAction(
                              ev.id,
                              `/api/erp/events/${ev.id}/transition`,
                              'PATCH',
                              { approvalStatus: 'APPROVED' },
                              `Approved ${ev.title}.`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Approve Event / Budget
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === ev.id}
                          onClick={() =>
                            runAction(
                              ev.id,
                              `/api/erp/events/${ev.id}/transition`,
                              'PATCH',
                              { approvalStatus: 'REJECTED' },
                              `Rejected ${ev.title}.`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-rose-900/50 hover:bg-rose-800/60 text-rose-200 text-[11px] cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 4. VENUE BOOKINGS */}
          {show('VENUES') && pendingVenues.length > 0 && (
            <section className="bg-[#0b132b]/75 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-violet-400" />
                Venue & Resource Reservations ({pendingVenues.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingVenues.map((bk) => (
                  <div key={bk.id} className="p-4 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2">
                    <p className="text-xs font-mono text-violet-400">{bk.resourceName} · {bk.departmentName}</p>
                    <p className="text-sm font-semibold text-white">{bk.purpose}</p>
                    <p className="text-[11px] text-slate-400">
                      {bk.bookingDate} · {bk.startTime}–{bk.endTime} · Requested by {bk.requestedBy}
                    </p>
                    {isHodOrLead && (
                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          disabled={busyKey === bk.id}
                          onClick={() =>
                            runAction(
                              bk.id,
                              `/api/erp/venue-bookings/${bk.id}/transition`,
                              'PATCH',
                              { approvalStatus: 'APPROVED', remarks: remarkNote },
                              `Approved venue booking for ${bk.resourceName}.`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Approve Slot
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === bk.id}
                          onClick={() =>
                            runAction(
                              bk.id,
                              `/api/erp/venue-bookings/${bk.id}/transition`,
                              'PATCH',
                              { approvalStatus: 'REJECTED', remarks: remarkNote },
                              `Declined booking for ${bk.resourceName}.`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-rose-900/50 hover:bg-rose-800/60 text-rose-200 text-[11px] cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 5. SEMESTER PLANS */}
          {show('PLANS') && pendingPlans.length > 0 && (
            <section className="bg-[#0b132b]/75 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-sky-400" />
                Semester Plans ({pendingPlans.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingPlans.map((plan) => (
                  <div key={plan.id} className="p-4 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2">
                    <p className="text-xs font-mono text-sky-400">{plan.departmentName} · Sem {plan.semesterNumber}</p>
                    <p className="text-sm font-semibold text-white">{plan.title}</p>
                    <p className="text-[11px] text-slate-400">
                      {plan.commencementDate} to {plan.instructionEndDate} · Exams {plan.examStartDate}
                    </p>
                    {isHodOrLead && (
                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          disabled={busyKey === plan.id}
                          onClick={() =>
                            runAction(
                              plan.id,
                              `/api/erp/semester-plans/${plan.id}/transition`,
                              'PATCH',
                              { approvalStatus: 'APPROVED' },
                              `Approved semester plan "${plan.title}".`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Approve Plan
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === plan.id}
                          onClick={() =>
                            runAction(
                              plan.id,
                              `/api/erp/semester-plans/${plan.id}/transition`,
                              'PATCH',
                              { approvalStatus: 'RETURNED' },
                              `Returned semester plan "${plan.title}".`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                        >
                          Return
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 6. COURSES & SYLLABI */}
          {show('CURRICULUM') && (pendingCourses.length > 0 || pendingSyllabi.length > 0) && (
            <section className="bg-[#0b132b]/75 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-amber-400" />
                Programme Blueprints & Syllabi ({pendingCourses.length + pendingSyllabi.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingCourses.map((course) => (
                  <div key={course.id} className="p-4 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2">
                    <p className="text-xs font-mono text-amber-400">PROGRAMME · {course.code} · {course.approvalStatus}</p>
                    <p className="text-sm font-semibold text-white">{course.title}</p>
                    <p className="text-[11px] text-slate-400">
                      {course.departmentName} · {course.totalSemesters} Semesters · {course.totalCredits} Credits
                    </p>
                    {isHodOrLead && (
                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          disabled={busyKey === course.id}
                          onClick={() =>
                            runAction(
                              course.id,
                              `/api/erp/courses-blueprint/${course.id}/transition`,
                              'PATCH',
                              {
                                approvalStatus: isPrincipalTier ? 'PUBLISHED' : 'PRINCIPAL_PENDING',
                                approvalNote: remarkNote,
                                publishedToStudents: isPrincipalTier,
                              },
                              isPrincipalTier
                                ? `Published programme ${course.code} to Student Catalog.`
                                : `Forwarded ${course.code} to Principal approval.`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          {isPrincipalTier ? 'Approve & Publish' : 'Recommend to Principal'}
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === course.id}
                          onClick={() =>
                            runAction(
                              course.id,
                              `/api/erp/courses-blueprint/${course.id}/transition`,
                              'PATCH',
                              { approvalStatus: 'RETURNED', approvalNote: remarkNote || 'Needs revision' },
                              `Returned ${course.code} for revision.`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                        >
                          Return
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {pendingSyllabi.map((syl) => (
                  <div key={syl.id} className="p-4 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2">
                    <p className="text-xs font-mono text-blue-400">SYLLABUS v{syl.versionNumber} · {syl.subjectCode} · {syl.approvalStatus}</p>
                    <p className="text-sm font-semibold text-white">{syl.subjectTitle}</p>
                    <p className="text-[11px] text-slate-400">
                      {syl.courseTitle} · Sem {syl.semesterNumber} · {syl.units.length} Units · Author: {syl.authoredBy}
                    </p>
                    {isHodOrLead && (
                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          disabled={busyKey === syl.id}
                          onClick={() =>
                            runAction(
                              syl.id,
                              `/api/erp/syllabi/${syl.id}/transition`,
                              'PATCH',
                              { approvalStatus: isPrincipalTier ? 'PUBLISHED' : 'HOD_APPROVED' },
                              `Approved syllabus ${syl.subjectCode}.`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          {isPrincipalTier ? 'Publish Syllabus' : 'HOD Approve'}
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === syl.id}
                          onClick={() =>
                            runAction(
                              syl.id,
                              `/api/erp/syllabi/${syl.id}/transition`,
                              'PATCH',
                              { approvalStatus: 'RETURNED' },
                              `Returned syllabus ${syl.subjectCode}.`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                        >
                          Return
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 7. MARKS BATCHES & REVALUATIONS */}
          {show('MARKS') && (pendingMarksBatches.length > 0 || pendingRevaluations.length > 0) && (
            <section className="bg-[#0b132b]/75 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-rose-400" />
                Marks Ledger Sign-Off & Revaluation Queue ({pendingMarksBatches.length + pendingRevaluations.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pendingMarksBatches.map((batch) => (
                  <div key={batch.batchKey} className="p-4 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2">
                    <p className="text-xs font-mono text-rose-400">
                      MARKS BATCH · {batch.subjectCode} · SEM {batch.semesterNumber}
                    </p>
                    <p className="text-sm font-semibold text-white">{batch.subjectName}</p>
                    <p className="text-[11px] text-slate-400">
                      {batch.entryIds.length} student ledger record(s) · Stage: {batch.workflowStatus}
                    </p>
                    {isHodOrLead && (
                      <div className="flex flex-wrap gap-2 pt-2">
                        {batch.workflowStatus === 'SUBMITTED_TO_HOD' && (
                          <button
                            type="button"
                            disabled={busyKey === batch.batchKey}
                            onClick={() =>
                              runAction(
                                batch.batchKey,
                                '/api/erp/marks/workflow',
                                'POST',
                                {
                                  entryIds: batch.entryIds,
                                  targetStatus: 'CONTROLLER_LOCKED',
                                  remarks: remarkNote || 'Verified & locked for result publication',
                                },
                                `Locked marks batch for ${batch.subjectCode}.`
                              )
                            }
                            className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Lock by Scrutiny / Controller
                          </button>
                        )}
                        {(isPrincipalTier || role === 'EXAM_CONTROLLER') && (
                          <button
                            type="button"
                            disabled={busyKey === batch.batchKey}
                            onClick={() =>
                              runAction(
                                batch.batchKey,
                                '/api/erp/marks/workflow',
                                'POST',
                                {
                                  entryIds: batch.entryIds,
                                  targetStatus: 'PUBLISHED',
                                  remarks: remarkNote || 'Executive result publication approved',
                                },
                                `Published ${batch.subjectCode} semester results.`
                              )
                            }
                            className="px-3 py-1.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Publish Results
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyKey === batch.batchKey}
                          onClick={() =>
                            runAction(
                              batch.batchKey,
                              '/api/erp/marks/workflow',
                              'POST',
                              {
                                entryIds: batch.entryIds,
                                targetStatus: 'RETURNED_FOR_CORRECTION',
                                remarks: remarkNote || 'Returned for marks verification',
                              },
                              `Returned ${batch.subjectCode} marks for correction.`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                        >
                          Return for Correction
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                {pendingRevaluations.map((rev) => (
                  <div key={rev.id} className="p-4 rounded-lg bg-slate-950/70 border border-slate-800 space-y-2">
                    <p className="text-xs font-mono text-amber-400">
                      {rev.requestType} · {rev.subjectCode} · {rev.status}
                    </p>
                    <p className="text-sm font-semibold text-white">
                      {rev.studentName} ({rev.registerNumber})
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {rev.subjectName} · Previous Score: {rev.previousMarks} · Reason: {rev.reason}
                    </p>
                    {isHodOrLead && (
                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          disabled={busyKey === rev.id}
                          onClick={() =>
                            runAction(
                              rev.id,
                              `/api/erp/revaluations/${rev.id}/review`,
                              'PATCH',
                              { status: 'UNDER_REVIEW' },
                              `Moved ${rev.registerNumber} revaluation into active review.`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" /> Mark Under Review
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === rev.id}
                          onClick={() =>
                            runAction(
                              rev.id,
                              `/api/erp/revaluations/${rev.id}/review`,
                              'PATCH',
                              { status: 'NO_CHANGE' },
                              `Closed ${rev.registerNumber} revaluation as No Change.`
                            )
                          }
                          className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] cursor-pointer"
                        >
                          Close (No Change)
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
