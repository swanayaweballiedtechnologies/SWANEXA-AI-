/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Megaphone,
  Briefcase,
  Building,
  Calendar,
  MapPin,
  Plus,
  CheckCircle2,
  Award,
  DollarSign,
  Users,
  ShieldCheck,
  AlertTriangle,
  RefreshCw,
  Printer,
} from 'lucide-react';
import type { User } from '../db/mockDb';
import type {
  DepartmentEventAnnouncement,
  EventRegistration,
  InstitutionalEvent,
  InstitutionalEventCategory,
  VenueBooking,
  VenueResource,
} from '../types/erpModules';
import { erpMutate, fetchErpWorkspace } from '../utils/erpApi';

interface EventsVenuesPortalProps {
  currentUser: User;
  institutionId: string;
  institutionName: string;
  isDemoSandbox?: boolean;
  initialSubTab?: 'announcements' | 'events' | 'venues';
  onRefreshAllData?: () => void;
}

export default function EventsVenuesPortal({
  currentUser,
  institutionId,
  institutionName,
  isDemoSandbox = false,
  initialSubTab = 'announcements',
  onRefreshAllData,
}: EventsVenuesPortalProps) {
  const [subTab, setSubTab] = useState<'announcements' | 'events' | 'venues'>(initialSubTab);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [announcements, setAnnouncements] = useState<DepartmentEventAnnouncement[]>([]);
  const [events, setEvents] = useState<InstitutionalEvent[]>([]);
  const [registrations, setRegistrations] = useState<EventRegistration[]>([]);
  const [venues, setVenues] = useState<VenueResource[]>([]);
  const [bookings, setBookings] = useState<VenueBooking[]>([]);

  const [deptFilter, setDeptFilter] = useState('ALL');
  const [eventCatFilter, setEventCatFilter] = useState('ALL');
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [printCertReg, setPrintCertReg] = useState<{ reg: EventRegistration; evt: InstitutionalEvent } | null>(null);

  // Forms
  const [annForm, setAnnForm] = useState({
    title: '',
    departmentName: 'Computer Science & Engineering',
    targetAudience: 'All Department Students',
    eventType: 'DEPARTMENT_MEET' as DepartmentEventAnnouncement['eventType'],
    eventDate: '2026-11-15',
    venue: 'Seminar Hall A-201',
    summary: '',
    priority: 'NORMAL' as DepartmentEventAnnouncement['priority'],
  });

  const [evtForm, setEvtForm] = useState({
    title: '',
    category: 'INDUSTRIAL_VISIT' as InstitutionalEventCategory,
    departmentName: 'Computer Science & Engineering',
    eventDate: '2026-11-22',
    startTime: '08:30',
    endTime: '17:30',
    venueName: 'Tech Park Operations Campus',
    industryPartner: '',
    destinationCity: '',
    itineraryNotes: '',
    safetyCleared: true,
    lllCredits: 2,
    budgetAllocated: 20000,
    maxParticipants: 60,
  });

  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');

  const [bookingForm, setBookingForm] = useState({
    resourceId: '',
    purpose: '',
    departmentName: 'Computer Science & Engineering',
    bookingDate: '2026-10-25',
    startTime: '10:00',
    endTime: '12:00',
  });

  const role = (currentUser.role || '').toUpperCase();
  const canManage = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'EVENT_COORDINATOR', 'ADMIN', 'INSTRUCTOR', 'TRAINER'].includes(role);
  const canApprove = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'ADMIN', 'ACADEMIC_ADMIN'].includes(role);

  const loadData = async () => {
    setLoading(true);
    try {
      const ws = await fetchErpWorkspace({ institutionId, isDemo: isDemoSandbox });
      setAnnouncements(ws.departmentAnnouncements || []);
      setEvents(ws.institutionalEvents || []);
      setRegistrations(ws.eventRegistrations || []);
      setVenues(ws.venueResources || []);
      setBookings(ws.venueBookings || []);
      if (ws.institutionalEvents?.length) {
        setSelectedEventId((prev) => prev || ws.institutionalEvents[0].id);
      }
      if (ws.venueResources?.length) {
        setBookingForm((p) => ({ ...p, resourceId: p.resourceId || ws.venueResources[0].id }));
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to load events & venue data.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [institutionId, isDemoSandbox]);

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await erpMutate<{ announcement: DepartmentEventAnnouncement }>(
        '/api/erp/department-announcements',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        {
          ...annForm,
          status: canApprove ? 'PUBLISHED' : 'PENDING_APPROVAL',
        }
      );
      setAnnouncements((prev) => [res.announcement, ...prev]);
      setAnnForm((p) => ({ ...p, title: '', summary: '' }));
      setNotice({ type: 'ok', text: `Announcement "${res.announcement.title}" posted.` });
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to save announcement.' });
    } finally {
      setBusy(false);
    }
  };

  const handleTransitionAnnouncement = async (id: string, status: DepartmentEventAnnouncement['status']) => {
    setBusy(true);
    try {
      const res = await erpMutate<{ announcement: DepartmentEventAnnouncement }>(
        `/api/erp/department-announcements/${id}/transition`,
        'PATCH',
        { institutionId, isDemo: isDemoSandbox },
        { status }
      );
      setAnnouncements((prev) => prev.map((a) => (a.id === id ? res.announcement : a)));
      setNotice({ type: 'ok', text: `Announcement updated to ${status}.` });
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to update announcement.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await erpMutate<{ event: InstitutionalEvent }>(
        '/api/erp/events',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        evtForm
      );
      setEvents((prev) => [res.event, ...prev]);
      setSelectedEventId(res.event.id);
      setEvtForm((p) => ({ ...p, title: '', industryPartner: '', destinationCity: '', itineraryNotes: '' }));
      setNotice({ type: 'ok', text: `Event "${res.event.title}" created.` });
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to create event.' });
    } finally {
      setBusy(false);
    }
  };

  const handleTransitionEvent = async (id: string, approvalStatus: InstitutionalEvent['approvalStatus']) => {
    setBusy(true);
    try {
      const res = await erpMutate<{ event: InstitutionalEvent }>(
        `/api/erp/events/${id}/transition`,
        'PATCH',
        { institutionId, isDemo: isDemoSandbox },
        { approvalStatus }
      );
      setEvents((prev) => prev.map((ev) => (ev.id === id ? res.event : ev)));
      setNotice({ type: 'ok', text: `Event status set to ${approvalStatus}.` });
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed to transition event.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId || !expenseTitle.trim()) return;
    setBusy(true);
    try {
      const res = await erpMutate<{ event: InstitutionalEvent }>(
        `/api/erp/events/${selectedEventId}/expenses`,
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        { title: expenseTitle, amount: Number(expenseAmount || 0) }
      );
      setEvents((prev) => prev.map((ev) => (ev.id === selectedEventId ? res.event : ev)));
      setExpenseTitle('');
      setExpenseAmount('');
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to log expense.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSelf = async (evt: InstitutionalEvent) => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await erpMutate<{ registration: EventRegistration }>(
        `/api/erp/events/${evt.id}/register`,
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        {
          participantId: currentUser.id,
          participantName: currentUser.name,
          registerNumber: 'SWX26CS001',
          departmentName: evt.departmentName,
          guardianConsent: evt.category === 'INDUSTRIAL_VISIT',
        }
      );
      setRegistrations((prev) => [res.registration, ...prev.filter((r) => r.id !== res.registration.id)]);
      setNotice({ type: 'ok', text: `Registered for "${evt.title}".` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Registration failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRegFlag = async (
    regId: string,
    updates: { attended?: boolean; certificateIssued?: boolean; guardianConsent?: boolean }
  ) => {
    setBusy(true);
    try {
      const res = await erpMutate<{ registration: EventRegistration }>(
        `/api/erp/event-registrations/${regId}`,
        'PATCH',
        { institutionId, isDemo: isDemoSandbox },
        updates
      );
      setRegistrations((prev) => prev.map((r) => (r.id === regId ? res.registration : r)));
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Update failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleBookVenue = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await erpMutate<{ booking: VenueBooking }>(
        '/api/erp/venue-bookings',
        'POST',
        { institutionId, isDemo: isDemoSandbox },
        bookingForm
      );
      setBookings((prev) => [res.booking, ...prev]);
      setBookingForm((p) => ({ ...p, purpose: '' }));
      setNotice({ type: 'ok', text: `Venue booking saved (${res.booking.approvalStatus}).` });
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Venue booking failed.' });
    } finally {
      setBusy(false);
    }
  };

  const handleTransitionBooking = async (id: string, approvalStatus: VenueBooking['approvalStatus']) => {
    setBusy(true);
    try {
      const res = await erpMutate<{ booking: VenueBooking }>(
        `/api/erp/venue-bookings/${id}/transition`,
        'PATCH',
        { institutionId, isDemo: isDemoSandbox },
        { approvalStatus }
      );
      setBookings((prev) => prev.map((b) => (b.id === id ? res.booking : b)));
      setNotice({ type: 'ok', text: `Venue booking ${approvalStatus.toLowerCase()}.` });
      onRefreshAllData?.();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to transition booking.' });
    } finally {
      setBusy(false);
    }
  };

  const selectedEvent = useMemo(
    () => events.find((e) => e.id === selectedEventId) || events[0] || null,
    [events, selectedEventId]
  );

  const selectedEventRegs = useMemo(
    () => (selectedEvent ? registrations.filter((r) => r.eventId === selectedEvent.id) : []),
    [registrations, selectedEvent]
  );

  const departments = useMemo(
    () => Array.from(new Set(announcements.map((a) => a.departmentName))),
    [announcements]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="no-print bg-[#060b1d] border border-blue-500/20 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-amber-400" />
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-amber-300">
              MODULES 05 &amp; 06 · CAMPUS ANNOUNCEMENTS, IV, LLL &amp; VENUES
            </span>
          </div>
          <h2 className="text-xl font-serif font-bold text-white">
            Department Announcements, Industrial Visits (IV), LLL Events &amp; Venues
          </h2>
          <p className="text-xs text-slate-400">
            Publish department circulars, run Industrial Visits &amp; Lifelong Learning (LLL) micro-credential workshops, and prevent venue double-bookings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('announcements')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
              subTab === 'announcements'
                ? 'bg-amber-500 text-black border-amber-400 font-bold'
                : 'bg-[#0b132b] text-slate-300 border-slate-700 hover:text-white'
            }`}
          >
            Dept Announcements ({announcements.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('events')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
              subTab === 'events'
                ? 'bg-blue-500/20 text-blue-200 border-blue-400/50'
                : 'bg-[#0b132b] text-slate-300 border-slate-700 hover:text-white'
            }`}
          >
            Events, IV &amp; LLL ({events.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('venues')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
              subTab === 'venues'
                ? 'bg-violet-500/20 text-violet-200 border-violet-400/50'
                : 'bg-[#0b132b] text-slate-300 border-slate-700 hover:text-white'
            }`}
          >
            Venue Booking ({bookings.length})
          </button>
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
          className={`no-print p-3 rounded-lg border text-xs flex items-center justify-between ${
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

      {/* SUBTAB 1: DEPARTMENT EVENT ANNOUNCEMENT MANAGEMENT */}
      {subTab === 'announcements' && !printCertReg && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-serif font-bold text-white">Department Event Notice Board</h3>
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="bg-[#060b1d] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200"
              >
                <option value="ALL">All Departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            {announcements
              .filter((a) => deptFilter === 'ALL' || a.departmentName === deptFilter)
              .map((a) => (
                <div key={a.id} className="bg-[#060b1d] border border-slate-800 rounded-xl p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${
                          a.priority === 'URGENT'
                            ? 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                            : a.priority === 'HIGH'
                            ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                            : 'bg-blue-500/15 border-blue-500/30 text-blue-300'
                        }`}
                      >
                        {a.priority}
                      </span>
                      <span className="text-[10px] font-mono text-sky-300">{a.eventType.replace(/_/g, ' ')}</span>
                      <span className="text-[10px] font-mono text-slate-400">{a.departmentName}</span>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                        a.status === 'PUBLISHED'
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                          : 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                      }`}
                    >
                      {a.status}
                    </span>
                  </div>
                  <h4 className="text-base font-bold text-white">{a.title}</h4>
                  <p className="text-xs text-slate-300 leading-relaxed">{a.summary}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800 text-[11px] font-mono text-slate-400">
                    <span>
                      Date: {a.eventDate} · Venue: {a.venue} · Audience: {a.targetAudience}
                    </span>
                    {canApprove && a.status !== 'PUBLISHED' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransitionAnnouncement(a.id, 'PUBLISHED')}
                        className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-bold cursor-pointer"
                      >
                        Approve &amp; Publish
                      </button>
                    )}
                  </div>
                </div>
              ))}
          </div>

          {canManage && (
            <form onSubmit={handleSaveAnnouncement} className="lg:col-span-5 bg-[#060b1d] border border-amber-500/25 rounded-xl p-5 space-y-3 text-xs h-fit">
              <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-amber-400" />
                Publish Department Event Announcement
              </h3>
              <input
                type="text"
                required
                placeholder="Announcement Title"
                value={annForm.title}
                onChange={(e) => setAnnForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  placeholder="Department Name"
                  value={annForm.departmentName}
                  onChange={(e) => setAnnForm((p) => ({ ...p, departmentName: e.target.value }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
                />
                <select
                  value={annForm.eventType}
                  onChange={(e) => setAnnForm((p) => ({ ...p, eventType: e.target.value as any }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                >
                  <option value="DEPARTMENT_MEET">Department Meet</option>
                  <option value="INDUSTRIAL_VISIT">Industrial Visit (IV)</option>
                  <option value="LLL_SESSION">LLL Session</option>
                  <option value="SEMINAR">Seminar</option>
                  <option value="EXAM_BRIEFING">Exam Briefing</option>
                  <option value="CLUB_ACTIVITY">Club Activity</option>
                </select>
                <input
                  type="date"
                  value={annForm.eventDate}
                  onChange={(e) => setAnnForm((p) => ({ ...p, eventDate: e.target.value }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                />
                <select
                  value={annForm.priority}
                  onChange={(e) => setAnnForm((p) => ({ ...p, priority: e.target.value as any }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                >
                  <option value="NORMAL">Priority: Normal</option>
                  <option value="HIGH">Priority: High</option>
                  <option value="URGENT">Priority: Urgent</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Venue"
                  value={annForm.venue}
                  onChange={(e) => setAnnForm((p) => ({ ...p, venue: e.target.value }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
                />
                <input
                  type="text"
                  placeholder="Target Audience"
                  value={annForm.targetAudience}
                  onChange={(e) => setAnnForm((p) => ({ ...p, targetAudience: e.target.value }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
                />
              </div>
              <textarea
                rows={3}
                required
                placeholder="Official circular details..."
                value={annForm.summary}
                onChange={(e) => setAnnForm((p) => ({ ...p, summary: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
              />
              <button type="submit" disabled={busy} className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-bold rounded-lg cursor-pointer">
                {canApprove ? 'Publish Official Circular' : 'Submit for HOD/Principal Approval'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* SUBTAB 2: INDUSTRIAL VISITS (IV), LLL & CAMPUS EVENTS */}
      {subTab === 'events' && !printCertReg && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-serif font-bold text-white">Institutional, IV &amp; LLL Events</h3>
                <select
                  value={eventCatFilter}
                  onChange={(e) => setEventCatFilter(e.target.value)}
                  className="bg-[#060b1d] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200"
                >
                  <option value="ALL">All Categories</option>
                  <option value="INDUSTRIAL_VISIT">Industrial Visits (IV)</option>
                  <option value="LLL_EVENT">Lifelong Learning (LLL)</option>
                  <option value="SEMINAR">Seminars</option>
                  <option value="WORKSHOP">Workshops</option>
                  <option value="COMPETITION">Competitions</option>
                </select>
              </div>

              {events
                .filter((e) => eventCatFilter === 'ALL' || e.category === eventCatFilter)
                .map((evt) => {
                  const totalExp = (evt.expenses || []).reduce((s, x) => s + x.amount, 0);
                  const regCount = registrations.filter((r) => r.eventId === evt.id).length;
                  return (
                    <div
                      key={evt.id}
                      onClick={() => setSelectedEventId(evt.id)}
                      className={`bg-[#060b1d] border rounded-xl p-5 space-y-3 cursor-pointer transition-all ${
                        selectedEvent?.id === evt.id ? 'border-blue-400/60' : 'border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 bg-blue-500/15 border border-blue-500/30 text-blue-300 rounded text-[10px] font-mono font-bold">
                              {evt.category.replace(/_/g, ' ')}
                            </span>
                            {evt.category === 'INDUSTRIAL_VISIT' && evt.safetyCleared && (
                              <span className="px-2 py-0.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 rounded text-[10px] font-mono flex items-center gap-1">
                                <ShieldCheck className="w-3 h-3" /> Safety Cleared
                              </span>
                            )}
                            {evt.lllCredits && (
                              <span className="px-2 py-0.5 bg-violet-500/15 border border-violet-500/30 text-violet-300 rounded text-[10px] font-mono">
                                {evt.lllCredits} LLL Credits
                              </span>
                            )}
                          </div>
                          <h4 className="text-base font-bold text-white mt-1">{evt.title}</h4>
                        </div>
                        <span className="px-2 py-0.5 bg-[#0b132b] border border-slate-700 rounded text-[10px] font-mono text-amber-300">
                          {evt.approvalStatus}
                        </span>
                      </div>

                      <p className="text-xs text-slate-300">
                        <Calendar className="w-3.5 h-3.5 inline mr-1 text-blue-400" />
                        {evt.eventDate} ({evt.startTime}-{evt.endTime}) · <MapPin className="w-3.5 h-3.5 inline mr-1 text-amber-400" />
                        {evt.venueName}
                        {evt.destinationCity ? ` (${evt.destinationCity})` : ''}
                      </p>

                      {evt.industryPartner && (
                        <p className="text-xs text-sky-300 flex items-center gap-1.5">
                          <Briefcase className="w-3.5 h-3.5" />
                          Industry Partner: <strong>{evt.industryPartner}</strong>
                        </p>
                      )}
                      {evt.itineraryNotes && (
                        <p className="text-[11px] text-slate-400 bg-[#0b132b] border border-slate-800 rounded p-2">
                          {evt.itineraryNotes}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800 text-[11px] font-mono text-slate-300">
                        <span>
                          Budget: ₹{evt.budgetAllocated.toLocaleString()} · Spent: ₹{totalExp.toLocaleString()} · Enrolled: {regCount}/{evt.maxParticipants}
                        </span>
                        <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleRegisterSelf(evt)}
                            className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs cursor-pointer"
                          >
                            Register
                          </button>
                          {canApprove && evt.approvalStatus === 'PENDING_PRINCIPAL' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleTransitionEvent(evt.id, 'APPROVED')}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-bold cursor-pointer"
                            >
                              Approve Event
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>

            {/* Right Panel: Create IV / LLL Event + Selected Event Ledger */}
            <div className="lg:col-span-5 space-y-5">
              {canManage && (
                <form onSubmit={handleCreateEvent} className="bg-[#060b1d] border border-blue-500/20 rounded-xl p-5 space-y-3 text-xs">
                  <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                    <Plus className="w-4 h-4 text-blue-400" />
                    Schedule IV, LLL, or Campus Event
                  </h3>
                  <input
                    type="text"
                    required
                    placeholder="Event Title"
                    value={evtForm.title}
                    onChange={(e) => setEvtForm((p) => ({ ...p, title: e.target.value }))}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={evtForm.category}
                      onChange={(e) => setEvtForm((p) => ({ ...p, category: e.target.value as InstitutionalEventCategory }))}
                      className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200"
                    >
                      <option value="INDUSTRIAL_VISIT">Industrial Visit (IV)</option>
                      <option value="LLL_EVENT">Lifelong Learning (LLL)</option>
                      <option value="WORKSHOP">Workshop</option>
                      <option value="SEMINAR">Seminar</option>
                      <option value="GUEST_LECTURE">Guest Lecture</option>
                      <option value="COMPETITION">Competition</option>
                    </select>
                    <input
                      type="date"
                      value={evtForm.eventDate}
                      onChange={(e) => setEvtForm((p) => ({ ...p, eventDate: e.target.value }))}
                      className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      placeholder="Venue / Facility"
                      value={evtForm.venueName}
                      onChange={(e) => setEvtForm((p) => ({ ...p, venueName: e.target.value }))}
                      className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
                    />
                    <input
                      type="text"
                      placeholder="Industry Partner"
                      value={evtForm.industryPartner}
                      onChange={(e) => setEvtForm((p) => ({ ...p, industryPartner: e.target.value }))}
                      className="bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
                    />
                  </div>
                  {evtForm.category === 'INDUSTRIAL_VISIT' && (
                    <div className="space-y-2 p-3 bg-[#0b132b] border border-slate-800 rounded-lg">
                      <input
                        type="text"
                        placeholder="Destination City"
                        value={evtForm.destinationCity}
                        onChange={(e) => setEvtForm((p) => ({ ...p, destinationCity: e.target.value }))}
                        className="w-full bg-[#060b1d] border border-slate-700 rounded px-2.5 py-1.5 text-white"
                      />
                      <textarea
                        rows={2}
                        placeholder="Travel itinerary & faculty escort details..."
                        value={evtForm.itineraryNotes}
                        onChange={(e) => setEvtForm((p) => ({ ...p, itineraryNotes: e.target.value }))}
                        className="w-full bg-[#060b1d] border border-slate-700 rounded px-2.5 py-1.5 text-white"
                      />
                      <label className="flex items-center gap-2 text-emerald-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={evtForm.safetyCleared}
                          onChange={(e) => setEvtForm((p) => ({ ...p, safetyCleared: e.target.checked }))}
                        />
                        Safety &amp; Transport Clearance Verified
                      </label>
                    </div>
                  )}
                  {evtForm.category === 'LLL_EVENT' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-[10px] font-mono text-slate-400">LLL Credits</label>
                        <input
                          type="number"
                          step="0.5"
                          value={evtForm.lllCredits}
                          onChange={(e) => setEvtForm((p) => ({ ...p, lllCredits: Number(e.target.value) }))}
                          className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[10px] font-mono text-slate-400">Budget (₹)</label>
                        <input
                          type="number"
                          value={evtForm.budgetAllocated}
                          onChange={(e) => setEvtForm((p) => ({ ...p, budgetAllocated: Number(e.target.value) }))}
                          className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white font-mono"
                        />
                      </div>
                    </div>
                  )}
                  <button type="submit" disabled={busy} className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg cursor-pointer">
                    Create Event &amp; Request Approval
                  </button>
                </form>
              )}

              {selectedEvent && (
                <div className="bg-[#060b1d] border border-slate-800 rounded-xl p-5 space-y-4 text-xs">
                  <h4 className="font-serif font-bold text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-amber-400" />
                    Roster &amp; Certificates · {selectedEvent.title}
                  </h4>

                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {selectedEventRegs.map((reg) => (
                      <div key={reg.id} className="p-2.5 bg-[#0b132b] border border-slate-800 rounded-lg flex flex-col gap-2">
                        <div className="flex justify-between items-center">
                          <span className="font-semibold text-white">{reg.participantName} ({reg.registerNumber})</span>
                          {reg.certificateIssued && (
                            <button
                              type="button"
                              onClick={() => setPrintCertReg({ reg, evt: selectedEvent })}
                              className="px-2 py-0.5 bg-amber-500 text-black font-bold rounded text-[10px] flex items-center gap-1 cursor-pointer"
                            >
                              <Printer className="w-3 h-3" /> Certificate
                            </button>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2 text-[10px] font-mono">
                          {selectedEvent.category === 'INDUSTRIAL_VISIT' && (
                            <button
                              type="button"
                              onClick={() => handleToggleRegFlag(reg.id, { guardianConsent: !reg.guardianConsent })}
                              className={`px-2 py-0.5 rounded border cursor-pointer ${
                                reg.guardianConsent ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300' : 'bg-slate-800 border-slate-700 text-slate-400'
                              }`}
                            >
                              Consent: {reg.guardianConsent ? 'YES' : 'NO'}
                            </button>
                          )}
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleRegFlag(reg.id, { attended: !reg.attended })}
                                className={`px-2 py-0.5 rounded border cursor-pointer ${
                                  reg.attended ? 'bg-blue-500/15 border-blue-500/30 text-blue-300' : 'bg-slate-800 border-slate-700 text-slate-400'
                                }`}
                              >
                                {reg.attended ? 'Attended ✓' : 'Mark Attended'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleRegFlag(reg.id, { certificateIssued: true, attended: true })}
                                className="px-2 py-0.5 rounded border bg-amber-500/15 border-amber-500/30 text-amber-300 cursor-pointer"
                              >
                                <Award className="w-3 h-3 inline mr-0.5" /> Issue Cert
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                    {selectedEventRegs.length === 0 && (
                      <p className="text-slate-500 italic">No participants registered yet.</p>
                    )}
                  </div>

                  {canManage && (
                    <form onSubmit={handleAddExpense} className="pt-3 border-t border-slate-800 flex gap-2">
                      <input
                        type="text"
                        placeholder="Expense item"
                        value={expenseTitle}
                        onChange={(e) => setExpenseTitle(e.target.value)}
                        className="flex-grow bg-[#0b132b] border border-slate-700 rounded px-2.5 py-1.5 text-white"
                      />
                      <input
                        type="number"
                        placeholder="₹"
                        value={expenseAmount}
                        onChange={(e) => setExpenseAmount(e.target.value)}
                        className="w-20 bg-[#0b132b] border border-slate-700 rounded px-2.5 py-1.5 text-white font-mono"
                      />
                      <button type="submit" className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded font-bold cursor-pointer">
                        <DollarSign className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: VENUE & RESOURCE BOOKING */}
      {subTab === 'venues' && !printCertReg && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
              <Building className="w-4 h-4 text-violet-400" />
              Campus Halls, Labs &amp; Reservation Ledger
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {venues.map((v) => (
                <div key={v.id} className="bg-[#060b1d] border border-slate-800 rounded-xl p-3.5 text-xs space-y-1">
                  <span className="text-[10px] font-mono text-violet-300">{v.code} · {v.resourceType}</span>
                  <p className="font-bold text-white">{v.name}</p>
                  <p className="text-slate-400">{v.building} · Cap {v.capacity}</p>
                </div>
              ))}
            </div>

            <div className="space-y-3">
              {bookings.map((b) => (
                <div key={b.id} className="bg-[#060b1d] border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-violet-300">{b.bookingDate} · {b.startTime}-{b.endTime}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                          b.approvalStatus === 'APPROVED'
                            ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                            : b.approvalStatus === 'PENDING'
                            ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                            : 'bg-rose-500/15 border-rose-500/30 text-rose-300'
                        }`}
                      >
                        {b.approvalStatus}
                      </span>
                    </div>
                    <p className="font-bold text-white">{b.resourceName} — {b.purpose}</p>
                    <p className="text-slate-400">Requested by {b.requestedBy} ({b.departmentName})</p>
                  </div>
                  {canApprove && b.approvalStatus === 'PENDING' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransitionBooking(b.id, 'APPROVED')}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleTransitionBooking(b.id, 'REJECTED')}
                        className="px-3 py-1.5 bg-rose-500/15 border border-rose-500/30 text-rose-300 rounded-lg cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {canManage && (
            <form onSubmit={handleBookVenue} className="lg:col-span-5 bg-[#060b1d] border border-violet-500/25 rounded-xl p-5 space-y-3 text-xs h-fit">
              <h3 className="text-sm font-serif font-bold text-white">Request Venue / Lab Reservation</h3>
              <p className="text-[11px] text-slate-400">
                Overlapping dates &amp; timeslots on the same venue are automatically blocked on the server.
              </p>
              <select
                value={bookingForm.resourceId}
                onChange={(e) => setBookingForm((p) => ({ ...p, resourceId: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
              >
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} (Cap {v.capacity})
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                placeholder="Booking Purpose"
                value={bookingForm.purpose}
                onChange={(e) => setBookingForm((p) => ({ ...p, purpose: e.target.value }))}
                className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-white"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="date"
                  required
                  value={bookingForm.bookingDate}
                  onChange={(e) => setBookingForm((p) => ({ ...p, bookingDate: e.target.value }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-2 py-2 text-white font-mono"
                />
                <input
                  type="time"
                  required
                  value={bookingForm.startTime}
                  onChange={(e) => setBookingForm((p) => ({ ...p, startTime: e.target.value }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-2 py-2 text-white font-mono"
                />
                <input
                  type="time"
                  required
                  value={bookingForm.endTime}
                  onChange={(e) => setBookingForm((p) => ({ ...p, endTime: e.target.value }))}
                  className="bg-[#0b132b] border border-slate-700 rounded-lg px-2 py-2 text-white font-mono"
                />
              </div>
              <button type="submit" disabled={busy} className="w-full py-2.5 bg-violet-600 hover:bg-violet-500 text-white font-bold rounded-lg cursor-pointer">
                Check Availability &amp; Reserve
              </button>
            </form>
          )}
        </div>
      )}

      {/* PRINTABLE PARTICIPATION CERTIFICATE */}
      {printCertReg && (
        <div className="space-y-4">
          <div className="no-print flex justify-between items-center bg-[#060b1d] border border-slate-800 rounded-xl p-4">
            <span className="text-xs font-mono text-slate-200">
              Participation Certificate · {printCertReg.reg.certificateCode}
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={() => window.print()} className="px-4 py-1.5 bg-amber-500 text-black font-bold rounded-lg text-xs cursor-pointer">
                Print / Save PDF
              </button>
              <button type="button" onClick={() => setPrintCertReg(null)} className="px-3 py-1.5 bg-[#0b132b] border border-slate-700 text-slate-200 rounded-lg text-xs cursor-pointer">
                Back
              </button>
            </div>
          </div>
          <div className="bg-white text-slate-900 rounded-xl p-10 max-w-2xl mx-auto border-4 border-double border-amber-600 text-center space-y-6">
            <p className="text-xs font-mono uppercase tracking-widest text-amber-700">{institutionName}</p>
            <h2 className="text-2xl font-serif font-bold">CERTIFICATE OF PARTICIPATION</h2>
            <p className="text-sm text-slate-700">
              Presented to <strong className="text-lg text-slate-950">{printCertReg.reg.participantName}</strong> ({printCertReg.reg.registerNumber})
              for active participation in <strong>{printCertReg.evt.title}</strong> ({printCertReg.evt.category.replace(/_/g, ' ')}) on {printCertReg.evt.eventDate}.
              {printCertReg.evt.lllCredits ? ` Awarded ${printCertReg.evt.lllCredits} Lifelong Learning (LLL) Credit(s).` : ''}
            </p>
            <p className="text-xs font-mono text-slate-500">Verification Code: {printCertReg.reg.certificateCode}</p>
          </div>
        </div>
      )}
    </div>
  );
}
