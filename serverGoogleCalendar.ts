/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';

const GOOGLE_CALENDAR_API = 'https://www.googleapis.com/calendar/v3';

function extractGoogleBearer(req: express.Request): string | null {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const token = auth.slice(7).trim();
  return token || null;
}

export function createGoogleCalendarRouter(): express.Router {
  const router = express.Router();

  router.get('/calendars', async (req, res) => {
    const token = extractGoogleBearer(req);
    if (!token) {
      return res.status(401).json({ ok: false, error: 'Missing Google OAuth Bearer token.' });
    }
    const upstream = await fetch(`${GOOGLE_CALENDAR_API}/users/me/calendarList`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await upstream.json().catch(() => ({}));
    return res.status(upstream.status).json(data);
  });

  router.get('/calendars/:calendarId/events', async (req, res) => {
    const token = extractGoogleBearer(req);
    if (!token) {
      return res.status(401).json({ ok: false, error: 'Missing Google OAuth Bearer token.' });
    }
    const calendarId = encodeURIComponent(req.params.calendarId || 'primary');
    const params = new URLSearchParams({
      singleEvents: 'true',
      orderBy: 'startTime',
      maxResults: String(Math.min(100, Math.max(1, Number(req.query.maxResults || 50)))),
    });
    if (typeof req.query.timeMin === 'string') params.set('timeMin', req.query.timeMin);
    if (typeof req.query.timeMax === 'string') params.set('timeMax', req.query.timeMax);
    if (typeof req.query.q === 'string') params.set('q', req.query.q);

    const upstream = await fetch(
      `${GOOGLE_CALENDAR_API}/calendars/${calendarId}/events?${params.toString()}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    const data = await upstream.json().catch(() => ({}));
    return res.status(upstream.status).json(data);
  });

  router.post('/calendars/:calendarId/events', async (req, res) => {
    const token = extractGoogleBearer(req);
    if (!token) {
      return res.status(401).json({ ok: false, error: 'Missing Google OAuth Bearer token.' });
    }
    const calendarId = encodeURIComponent(req.params.calendarId || 'primary');
    const upstream = await fetch(`${GOOGLE_CALENDAR_API}/calendars/${calendarId}/events`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(req.body || {}),
    });
    const data = await upstream.json().catch(() => ({}));
    return res.status(upstream.status).json(data);
  });

  router.patch('/calendars/:calendarId/events/:eventId', async (req, res) => {
    const token = extractGoogleBearer(req);
    if (!token) {
      return res.status(401).json({ ok: false, error: 'Missing Google OAuth Bearer token.' });
    }
    const calendarId = encodeURIComponent(req.params.calendarId || 'primary');
    const eventId = encodeURIComponent(req.params.eventId);
    const upstream = await fetch(
      `${GOOGLE_CALENDAR_API}/calendars/${calendarId}/events/${eventId}`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(req.body || {}),
      }
    );
    const data = await upstream.json().catch(() => ({}));
    return res.status(upstream.status).json(data);
  });

  router.delete('/calendars/:calendarId/events/:eventId', async (req, res) => {
    const token = extractGoogleBearer(req);
    if (!token) {
      return res.status(401).json({ ok: false, error: 'Missing Google OAuth Bearer token.' });
    }
    const calendarId = encodeURIComponent(req.params.calendarId || 'primary');
    const eventId = encodeURIComponent(req.params.eventId);
    const upstream = await fetch(
      `${GOOGLE_CALENDAR_API}/calendars/${calendarId}/events/${eventId}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
    if (upstream.status === 204) {
      return res.status(204).end();
    }
    const data = await upstream.json().catch(() => ({}));
    return res.status(upstream.status).json(data);
  });

  return router;
}
