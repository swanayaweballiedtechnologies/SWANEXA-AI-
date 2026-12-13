/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

export const SCOPES = [
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/calendar.acls',
  'https://www.googleapis.com/auth/calendar.acls.readonly',
  'https://www.googleapis.com/auth/calendar.app.created',
  'https://www.googleapis.com/auth/calendar.calendarlist',
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.calendars',
  'https://www.googleapis.com/auth/calendar.calendars.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/calendar.events.freebusy',
  'https://www.googleapis.com/auth/calendar.events.owned',
  'https://www.googleapis.com/auth/calendar.events.owned.readonly',
  'https://www.googleapis.com/auth/calendar.events.public.readonly',
  'https://www.googleapis.com/auth/calendar.events.readonly',
  'https://www.googleapis.com/auth/calendar.freebusy',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.settings.readonly',
] as const;

const firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
const firebaseAuth = getAuth(firebaseApp);

const googleProvider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  googleProvider.addScope(scope);
}

// Strictly in-memory OAuth access token caching (never localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;
let cachedGoogleUser: User | null = null;

export function initGoogleCalendarAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) {
  return onAuthStateChanged(firebaseAuth, (user) => {
    if (user) {
      cachedGoogleUser = user;
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedGoogleUser = null;
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function googleCalendarSignIn(): Promise<{ user: User; accessToken: string }> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(firebaseAuth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Failed to retrieve Google Calendar access token from sign-in.');
    }
    cachedAccessToken = credential.accessToken;
    cachedGoogleUser = result.user;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function getGoogleCalendarAccessToken(): Promise<string | null> {
  return cachedAccessToken;
}

export function getCachedGoogleUser(): User | null {
  return cachedGoogleUser;
}

export async function googleCalendarSignOut(): Promise<void> {
  await firebaseAuth.signOut();
  cachedAccessToken = null;
  cachedGoogleUser = null;
}

export interface GoogleCalendarListItem {
  id: string;
  summary: string;
  description?: string;
  timeZone?: string;
  primary?: boolean;
  accessRole?: string;
  backgroundColor?: string;
}

export interface GoogleCalendarEventItem {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  htmlLink?: string;
  status?: string;
  start?: { dateTime?: string; date?: string; timeZone?: string };
  end?: { dateTime?: string; date?: string; timeZone?: string };
  attendees?: Array<{ email: string; displayName?: string; responseStatus?: string }>;
}

const CALENDAR_API_BASE = 'https://www.googleapis.com/calendar/v3';

async function gcalFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getGoogleCalendarAccessToken();
  if (!token) {
    throw new Error('Google Calendar sign-in required.');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${CALENDAR_API_BASE}${path}`, {
    ...init,
    headers,
  });
  if (res.status === 204) {
    return undefined as T;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      cachedAccessToken = null;
    }
    throw new Error(data?.error?.message || `Google Calendar API error (${res.status})`);
  }
  return data as T;
}

export async function listUserCalendars(): Promise<GoogleCalendarListItem[]> {
  const res = await gcalFetch<{ items?: GoogleCalendarListItem[] }>('/users/me/calendarList');
  return res.items || [];
}

export async function listCalendarEvents(
  calendarId = 'primary',
  options?: { timeMin?: string; timeMax?: string; maxResults?: number; q?: string }
): Promise<GoogleCalendarEventItem[]> {
  const params = new URLSearchParams({
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: String(options?.maxResults || 50),
  });
  if (options?.timeMin) params.set('timeMin', options.timeMin);
  if (options?.timeMax) params.set('timeMax', options.timeMax);
  if (options?.q) params.set('q', options.q);

  const res = await gcalFetch<{ items?: GoogleCalendarEventItem[] }>(
    `/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`
  );
  return res.items || [];
}

export async function createGoogleCalendarEvent(
  calendarId: string,
  eventPayload: {
    summary: string;
    description?: string;
    location?: string;
    start: { dateTime: string; timeZone?: string };
    end: { dateTime: string; timeZone?: string };
    attendees?: Array<{ email: string }>;
  }
): Promise<GoogleCalendarEventItem> {
  return gcalFetch<GoogleCalendarEventItem>(
    `/calendars/${encodeURIComponent(calendarId)}/events`,
    {
      method: 'POST',
      body: JSON.stringify(eventPayload),
    }
  );
}

export async function updateGoogleCalendarEvent(
  calendarId: string,
  eventId: string,
  patchPayload: Partial<{
    summary: string;
    description: string;
    location: string;
    start: { dateTime: string; timeZone?: string };
    end: { dateTime: string; timeZone?: string };
  }>
): Promise<GoogleCalendarEventItem> {
  return gcalFetch<GoogleCalendarEventItem>(
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patchPayload),
    }
  );
}

export async function deleteGoogleCalendarEvent(
  calendarId: string,
  eventId: string
): Promise<void> {
  await gcalFetch<void>(
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    {
      method: 'DELETE',
    }
  );
}

export async function queryGoogleCalendarFreeBusy(
  timeMin: string,
  timeMax: string,
  calendarIds: string[]
): Promise<Record<string, { busy: Array<{ start: string; end: string }> }>> {
  const res = await gcalFetch<{
    calendars?: Record<string, { busy: Array<{ start: string; end: string }> }>;
  }>('/freeBusy', {
    method: 'POST',
    body: JSON.stringify({
      timeMin,
      timeMax,
      items: calendarIds.map((id) => ({ id })),
    }),
  });
  return res.calendars || {};
}

export async function listGoogleCalendarSettings(): Promise<Array<{ id: string; value: string }>> {
  const res = await gcalFetch<{ items?: Array<{ id: string; value: string }> }>('/users/me/settings');
  return res.items || [];
}

export async function createSecondaryGoogleCalendar(summary: string, timeZone?: string): Promise<GoogleCalendarListItem> {
  return gcalFetch<GoogleCalendarListItem>('/calendars', {
    method: 'POST',
    body: JSON.stringify({
      summary,
      timeZone: timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    }),
  });
}
