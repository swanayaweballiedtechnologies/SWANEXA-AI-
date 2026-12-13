/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  Clock,
  Edit3,
  ExternalLink,
  Loader2,
  LogOut,
  MapPin,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  createGoogleCalendarEvent,
  createSecondaryGoogleCalendar,
  deleteGoogleCalendarEvent,
  getCachedGoogleUser,
  getGoogleCalendarAccessToken,
  googleCalendarSignIn,
  googleCalendarSignOut,
  initGoogleCalendarAuth,
  listCalendarEvents,
  listGoogleCalendarSettings,
  listUserCalendars,
  queryGoogleCalendarFreeBusy,
  updateGoogleCalendarEvent,
  type GoogleCalendarEventItem,
  type GoogleCalendarListItem,
} from '../services/googleCalendarAuth';

interface PendingConfirmation {
  title: string;
  description: string;
  confirmLabel: string;
  variant: 'primary' | 'danger';
  execute: () => Promise<void>;
}

export const GoogleSignInButton: React.FC<{
  onClick: () => void;
  loading?: boolean;
  label?: string;
}> = ({ onClick, loading, label = 'Sign in with Google' }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={loading}
    className="gsi-material-button inline-flex items-center gap-3 rounded-md border border-[#747775] bg-white px-3.5 py-2 text-sm font-medium text-[#1f1f1f] shadow-xs hover:bg-[#f8f9fa] active:bg-[#e8eaed] disabled:opacity-60 transition-colors cursor-pointer"
  >
    <div className="gsi-material-button-state" />
    <div className="gsi-material-button-content-wrapper flex items-center gap-2.5">
      <div className="gsi-material-button-icon h-5 w-5 shrink-0">
        <svg
          version="1.1"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 48 48"
          style={{ display: 'block' }}
        >
          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
          />
          <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
          />
          <path
            fill="#FBBC05"
            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
          />
          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
          />
          <path fill="none" d="M0 0h48v48H0z" />
        </svg>
      </div>
      <span className="gsi-material-button-contents">
        {loading ? 'Connecting...' : label}
      </span>
    </div>
  </button>
);

export const GoogleCalendarSyncPanel: React.FC<{
  institutionName?: string;
}> = ({ institutionName }) => {
  const [needsAuth, setNeedsAuth] = useState<boolean>(true);
  const [googleUser, setGoogleUser] = useState<User | null>(() => getCachedGoogleUser());
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [calendars, setCalendars] = useState<GoogleCalendarListItem[]>([]);
  const [selectedCalendarId, setSelectedCalendarId] = useState<string>('primary');
  const [events, setEvents] = useState<GoogleCalendarEventItem[]>([]);
  const [busySlots, setBusySlots] = useState<Array<{ start: string; end: string }>>([]);
  const [userTimeZone, setUserTimeZone] = useState<string>(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  );

  // Create / Edit event draft
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [summary, setSummary] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [dateStr, setDateStr] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTimeStr, setStartTimeStr] = useState('10:00');
  const [endTimeStr, setEndTimeStr] = useState('11:00');
  const [newCalendarName, setNewCalendarName] = useState('');

  // Mandatory explicit confirmation dialog state
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadCalendarWorkspace = useCallback(
    async (targetCalendarId?: string) => {
      const token = await getGoogleCalendarAccessToken();
      if (!token) {
        setNeedsAuth(true);
        return;
      }
      setLoadingData(true);
      setStatusMessage(null);
      try {
        const calId = targetCalendarId || selectedCalendarId || 'primary';
        const now = new Date();
        const rangeEnd = new Date(now.getTime() + 30 * 86400_000);
        const [calList, evList, freeBusy, settingsList] = await Promise.all([
          listUserCalendars(),
          listCalendarEvents(calId, {
            timeMin: now.toISOString(),
            timeMax: rangeEnd.toISOString(),
            maxResults: 40,
          }),
          queryGoogleCalendarFreeBusy(now.toISOString(), rangeEnd.toISOString(), [calId]),
          listGoogleCalendarSettings().catch(() => []),
        ]);
        setCalendars(calList);
        setEvents(evList);
        setBusySlots(freeBusy[calId]?.busy || []);
        const tzSetting = settingsList.find((s) => s.id === 'timezone');
        if (tzSetting?.value) {
          setUserTimeZone(tzSetting.value);
        }
        setNeedsAuth(false);
      } catch (err: any) {
        const msg = err?.message || 'Unable to load Google Calendar data.';
        setStatusMessage({ type: 'error', text: msg });
        if (msg.toLowerCase().includes('sign-in')) {
          setNeedsAuth(true);
        }
      } finally {
        setLoadingData(false);
      }
    },
    [selectedCalendarId]
  );

  useEffect(() => {
    const unsub = initGoogleCalendarAuth(
      (user) => {
        setGoogleUser(user);
        setNeedsAuth(false);
        void loadCalendarWorkspace();
      },
      () => {
        setNeedsAuth(true);
      }
    );
    return () => unsub();
  }, [loadCalendarWorkspace]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setStatusMessage(null);
    try {
      const result = await googleCalendarSignIn();
      setGoogleUser(result.user);
      setNeedsAuth(false);
      await loadCalendarWorkspace();
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Google Sign-In was cancelled or failed.',
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await googleCalendarSignOut();
    setGoogleUser(null);
    setCalendars([]);
    setEvents([]);
    setNeedsAuth(true);
  };

  const resetEventForm = () => {
    setEditingEventId(null);
    setSummary('');
    setLocation('');
    setDescription('');
    setDateStr(new Date().toISOString().slice(0, 10));
    setStartTimeStr('10:00');
    setEndTimeStr('11:00');
  };

  const handleSubmitEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!summary.trim()) return;
    const startIso = new Date(`${dateStr}T${startTimeStr}:00`).toISOString();
    const endIso = new Date(`${dateStr}T${endTimeStr}:00`).toISOString();
    const selectedCalName =
      calendars.find((c) => c.id === selectedCalendarId)?.summary || 'Primary Calendar';

    if (editingEventId) {
      setPendingConfirm({
        title: 'Confirm Google Calendar Event Update',
        description: `Update event "${summary.trim()}" on calendar "${selectedCalName}" for ${dateStr} (${startTimeStr} – ${endTimeStr})?`,
        confirmLabel: 'Confirm Update',
        variant: 'primary',
        execute: async () => {
          await updateGoogleCalendarEvent(selectedCalendarId, editingEventId, {
            summary: summary.trim(),
            location: location.trim(),
            description: description.trim(),
            start: { dateTime: startIso, timeZone: userTimeZone },
            end: { dateTime: endIso, timeZone: userTimeZone },
          });
          resetEventForm();
          setStatusMessage({ type: 'success', text: 'Google Calendar event updated.' });
          await loadCalendarWorkspace(selectedCalendarId);
        },
      });
    } else {
      setPendingConfirm({
        title: 'Confirm New Google Calendar Event',
        description: `Create event "${summary.trim()}" on calendar "${selectedCalName}" on ${dateStr} (${startTimeStr} – ${endTimeStr})?`,
        confirmLabel: 'Create Event',
        variant: 'primary',
        execute: async () => {
          await createGoogleCalendarEvent(selectedCalendarId, {
            summary: summary.trim(),
            location: location.trim() || undefined,
            description: description.trim() || undefined,
            start: { dateTime: startIso, timeZone: userTimeZone },
            end: { dateTime: endIso, timeZone: userTimeZone },
          });
          resetEventForm();
          setStatusMessage({ type: 'success', text: 'Event added to Google Calendar.' });
          await loadCalendarWorkspace(selectedCalendarId);
        },
      });
    }
  };

  const handleRequestDeleteEvent = (ev: GoogleCalendarEventItem) => {
    const selectedCalName =
      calendars.find((c) => c.id === selectedCalendarId)?.summary || 'Primary Calendar';
    setPendingConfirm({
      title: 'Delete Google Calendar Event?',
      description: `Permanently delete "${ev.summary || '(Untitled Event)'}" from "${selectedCalName}"? This action cannot be undone.`,
      confirmLabel: 'Delete Event',
      variant: 'danger',
      execute: async () => {
        await deleteGoogleCalendarEvent(selectedCalendarId, ev.id);
        setStatusMessage({ type: 'success', text: 'Event deleted from Google Calendar.' });
        await loadCalendarWorkspace(selectedCalendarId);
      },
    });
  };

  const handleRequestCreateCalendar = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newCalendarName.trim();
    if (!title) return;
    setPendingConfirm({
      title: 'Create Secondary Google Calendar?',
      description: `Create a new Google Calendar named "${title}" in timezone ${userTimeZone}?`,
      confirmLabel: 'Create Calendar',
      variant: 'primary',
      execute: async () => {
        const created = await createSecondaryGoogleCalendar(title, userTimeZone);
        setNewCalendarName('');
        setSelectedCalendarId(created.id);
        setStatusMessage({ type: 'success', text: `Created Google Calendar "${created.summary}".` });
        await loadCalendarWorkspace(created.id);
      },
    });
  };

  const beginEditEvent = (ev: GoogleCalendarEventItem) => {
    setEditingEventId(ev.id);
    setSummary(ev.summary || '');
    setLocation(ev.location || '');
    setDescription(ev.description || '');
    if (ev.start?.dateTime) {
      const s = new Date(ev.start.dateTime);
      if (!Number.isNaN(s.getTime())) {
        setDateStr(s.toISOString().slice(0, 10));
        setStartTimeStr(s.toTimeString().slice(0, 5));
      }
    }
    if (ev.end?.dateTime) {
      const en = new Date(ev.end.dateTime);
      if (!Number.isNaN(en.getTime())) {
        setEndTimeStr(en.toTimeString().slice(0, 5));
      }
    }
  };

  const formatEventTime = (ev: GoogleCalendarEventItem) => {
    if (ev.start?.dateTime && ev.end?.dateTime) {
      const s = new Date(ev.start.dateTime);
      const e = new Date(ev.end.dateTime);
      return `${s.toLocaleDateString()} · ${s.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – ${e.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }
    if (ev.start?.date) {
      return `All day · ${ev.start.date}`;
    }
    return 'Scheduled';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            <Calendar className="h-4 w-4" />
            Google Calendar Integration
          </div>
          <h2 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
            Live Google Calendar Sync {institutionName ? `— ${institutionName}` : ''}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Connect your Google account to view schedules, inspect free/busy slots, and manage calendar events alongside campus schedules.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {needsAuth ? (
            <GoogleSignInButton onClick={() => void handleLogin()} loading={isLoggingIn} />
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200">
                Connected: {googleUser?.email || googleUser?.displayName || 'Google Account'} ({userTimeZone})
              </div>
              <button
                type="button"
                onClick={() => void loadCalendarWorkspace(selectedCalendarId)}
                disabled={loadingData}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-800 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Disconnect
              </button>
            </div>
          )}
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            statusMessage.type === 'success'
              ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{statusMessage.text}</span>
          <button type="button" onClick={() => setStatusMessage(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {needsAuth ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0B132B] p-10 text-center space-y-4">
          <Calendar className="mx-auto h-10 w-10 text-blue-500" />
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            Connect Google Calendar to Manage Your Schedule
          </h3>
          <p className="mx-auto max-w-md text-sm text-slate-600 dark:text-slate-400">
            Sign in with Google to view calendars, inspect upcoming events and availability, and confirm any event changes directly.
          </p>
          <div className="flex justify-center pt-2">
            <GoogleSignInButton onClick={() => void handleLogin()} loading={isLoggingIn} />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Calendar Picker + Create Event / Calendar Form */}
          <div className="space-y-5">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-5 space-y-3">
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Active Google Calendar
              </label>
              <select
                value={selectedCalendarId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedCalendarId(nextId);
                  void loadCalendarWorkspace(nextId);
                }}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                {calendars.length === 0 ? (
                  <option value="primary">Primary Calendar</option>
                ) : (
                  calendars.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.summary} {c.primary ? '(Primary)' : ''}
                    </option>
                  ))
                )}
              </select>

              <form onSubmit={handleRequestCreateCalendar} className="pt-2 flex gap-2">
                <input
                  type="text"
                  value={newCalendarName}
                  onChange={(e) => setNewCalendarName(e.target.value)}
                  placeholder="New secondary calendar name..."
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Add
                </button>
              </form>
            </div>

            <form
              onSubmit={handleSubmitEvent}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {editingEventId ? 'Edit Calendar Event' : 'Schedule Calendar Event'}
                </h3>
                {editingEventId && (
                  <button
                    type="button"
                    onClick={resetEventForm}
                    className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <input
                type="text"
                required
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Event title"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Location or room code"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="date"
                  required
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="col-span-3 sm:col-span-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="time"
                  required
                  value={startTimeStr}
                  onChange={(e) => setStartTimeStr(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="time"
                  required
                  value={endTimeStr}
                  onChange={(e) => setEndTimeStr(e.target.value)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Agenda or notes"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                {editingEventId ? 'Review & Update Event' : 'Review & Add Event'}
              </button>
            </form>
          </div>

          {/* Right: Upcoming Events & Free/Busy */}
          <div className="lg:col-span-2 space-y-5">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B132B] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Upcoming Events (Next 30 Days · {events.length})
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {busySlots.length} busy block{busySlots.length === 1 ? '' : 's'}
                </span>
              </div>

              {loadingData ? (
                <div className="flex items-center justify-center py-12 text-slate-500 gap-2 text-sm">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading Google Calendar events...
                </div>
              ) : events.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No upcoming events in the next 30 days on this calendar.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {events.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {ev.summary || '(Untitled Event)'}
                          </h4>
                          {ev.htmlLink && (
                            <a
                              href={ev.htmlLink}
                              target="_blank"
                              rel="noreferrer"
                              className="text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                              title="Open in Google Calendar"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" />
                            {formatEventTime(ev)}
                          </span>
                          {ev.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              {ev.location}
                            </span>
                          )}
                        </div>
                        {ev.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                            {ev.description}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => beginEditEvent(ev)}
                          title="Edit event"
                          className="rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestDeleteEvent(ev)}
                          title="Delete event"
                          className="rounded-lg border border-rose-200 dark:border-rose-800 p-2 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mandatory User Confirmation Dialog for Modifying/Deleting Google Calendar Data */}
      {pendingConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B132B] p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`rounded-xl p-2 ${
                  pendingConfirm.variant === 'danger'
                    ? 'bg-rose-100 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                    : 'bg-blue-100 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                }`}
              >
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <h4 className="text-base font-bold text-slate-900 dark:text-white">
                  {pendingConfirm.title}
                </h4>
                <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {pendingConfirm.description}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setPendingConfirm(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={async () => {
                  setConfirmBusy(true);
                  try {
                    await pendingConfirm.execute();
                    setPendingConfirm(null);
                  } catch (err: any) {
                    setStatusMessage({
                      type: 'error',
                      text: err?.message || 'Google Calendar action failed.',
                    });
                    setPendingConfirm(null);
                  } finally {
                    setConfirmBusy(false);
                  }
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white cursor-pointer ${
                  pendingConfirm.variant === 'danger'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {confirmBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
