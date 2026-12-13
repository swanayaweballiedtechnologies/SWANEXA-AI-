/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import {
  requireAuth,
  verifyAuthToken,
  extractBearerToken,
  type AuthenticatedRequest,
} from './serverAuth.ts';
import {
  getS3Config,
  putPrivateS3Object,
  deletePrivateS3Object,
  createPresignedS3GetUrl,
  signVaultAttachmentDownload,
  verifyVaultAttachmentSignature,
  inspectFacilityFileMagicBytes,
} from './serverS3Storage.ts';
import {
  parseNaturalLanguageFacilityQuery,
  generateRecommendationNarrativeWithGemini,
  generateUtilizationNarrativeWithGemini,
} from './serverFacilityAi.ts';

export type PythonDbCaller = (
  targetPath: string,
  init?: { method?: string; body?: unknown }
) => Promise<globalThis.Response>;

export type FacilityEventBroadcaster = (
  organizationId: string,
  payload: {
    event: string;
    entityType: string;
    entityId?: string;
    facilityId?: string;
    title?: string;
    message?: string;
    timestamp: string;
  }
) => void;

const ADMIN_ROLES = new Set(['SUPER_ADMIN', 'ADMIN', 'MD', 'PRINCIPAL', 'ACADEMIC_ADMIN']);
const FACILITY_MANAGER_ROLES = new Set([
  ...ADMIN_ROLES,
  'STAFF',
  'COURSE_MANAGER',
  'COURSE_DIRECTOR',
  'HOD',
  'EVENT_COORDINATOR',
  'OFFICE_STAFF',
  'EXAM_CONTROLLER',
]);

function createRateLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip || req.socket.remoteAddress || 'unknown') || 'unknown';
    const key = `${ip}:${req.baseUrl}:${req.path}`;
    const now = Date.now();
    const list = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (list.length >= maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
      return res.status(429).json({ ok: false, error: 'Too many requests. Please wait briefly before retrying.' });
    }
    list.push(now);
    buckets.set(key, list);
    if (buckets.size > 4000) {
      const oldest = buckets.keys().next().value;
      if (oldest) buckets.delete(oldest);
    }
    return next();
  };
}

function sanitizeText(input: string, maxLen = 4000): string {
  return input
    .replace(/\0/g, '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/(?:javascript|vbscript|data):/gi, '')
    .replace(/\bon\w+\s*=/gi, '')
    .trim()
    .slice(0, maxLen);
}

function sanitizeBody(value: unknown, keyName = '', depth = 0): unknown {
  if (depth > 8) return undefined;
  if (typeof value === 'string') {
    if (keyName === 'dataBase64') return value;
    return sanitizeText(value);
  }
  if (Array.isArray(value)) {
    return value.slice(0, 200).map((v) => sanitizeBody(v, '', depth + 1));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = sanitizeBody(v, k, depth + 1);
    }
    return out;
  }
  return value;
}

function resolveOrgId(req: AuthenticatedRequest): string {
  const userRole = (req.authUser?.role || '').toUpperCase();
  const userOrg = (req.authUser?.tenantId || '').trim() || 'ten-swanaya-academy';
  // Strictly lock organization scope unless caller is SUPER_ADMIN explicitly switching org
  if (userRole === 'SUPER_ADMIN') {
    const requested =
      (typeof req.query.organizationId === 'string' && req.query.organizationId.trim()) ||
      (typeof req.body?.organizationId === 'string' && req.body.organizationId.trim()) ||
      '';
    return requested || userOrg;
  }
  return userOrg;
}

function isAdmin(req: AuthenticatedRequest): boolean {
  return ADMIN_ROLES.has((req.authUser?.role || '').toUpperCase());
}

function isFacilityManager(req: AuthenticatedRequest): boolean {
  return FACILITY_MANAGER_ROLES.has((req.authUser?.role || '').toUpperCase());
}

function formatIcsDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function createFacilityApiRouter(
  callPythonDb: PythonDbCaller,
  broadcastEvent: FacilityEventBroadcaster
) {
  const router = express.Router();
  const generalLimit = createRateLimiter(240, 60_000);
  const mutationLimit = createRateLimiter(80, 60_000);

  // Security headers + same-origin CSRF origin verification + XSS sanitization
  router.use((req: Request, res: Response, next: NextFunction) => {
    const reqId = (typeof req.headers['x-request-id'] === 'string' && req.headers['x-request-id']) || `fac-${crypto.randomUUID().slice(0, 12)}`;
    res.setHeader('X-Request-Id', reqId);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Cache-Control', 'no-store');

    if (req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') {
      const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
      const host = (typeof req.headers['x-forwarded-host'] === 'string' ? req.headers['x-forwarded-host'] : req.headers.host) || '';
      if (origin && host) {
        try {
          const originHost = new URL(origin).host;
          if (originHost !== host) {
            return res.status(403).json({ ok: false, error: 'Cross-origin mutation blocked by CSRF policy.' });
          }
        } catch {
          return res.status(403).json({ ok: false, error: 'Invalid Origin header.' });
        }
      }
      if (req.body && typeof req.body === 'object') {
        req.body = sanitizeBody(req.body);
      }
    }
    return next();
  });

  // -------------------------------------------------------------------------
  // BUILDINGS & FLOORS
  // -------------------------------------------------------------------------
  router.get('/buildings', generalLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/buildings?organizationId=${encodeURIComponent(orgId)}`);
    return res.status(pyRes.status).json(await pyRes.json());
  });

  router.post('/buildings', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isFacilityManager(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Facility Manager or Admin privileges required.' });
    }
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb('/v1/facility/buildings', {
      method: 'POST',
      body: { ...req.body, organizationId: orgId, actorId: req.authUser?.sub, actorRole: req.authUser?.role },
    });
    const data = await pyRes.json();
    if (pyRes.ok) {
      broadcastEvent(orgId, { event: 'building:created', entityType: 'BUILDING', entityId: data?.building?.id, title: data?.building?.name, timestamp: new Date().toISOString() });
    }
    return res.status(pyRes.status).json(data);
  });

  router.patch('/buildings/:id', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isFacilityManager(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Facility Manager or Admin privileges required.' });
    }
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/buildings/${encodeURIComponent(req.params.id)}`, {
      method: 'PATCH',
      body: { ...req.body, organizationId: orgId, actorId: req.authUser?.sub },
    });
    return res.status(pyRes.status).json(await pyRes.json());
  });

  router.get('/floors', generalLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const qs = new URLSearchParams({ organizationId: orgId });
    if (typeof req.query.buildingId === 'string' && req.query.buildingId) qs.set('buildingId', req.query.buildingId);
    const pyRes = await callPythonDb(`/v1/facility/floors?${qs.toString()}`);
    return res.status(pyRes.status).json(await pyRes.json());
  });

  router.post('/floors', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isFacilityManager(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Facility Manager or Admin privileges required.' });
    }
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb('/v1/facility/floors', {
      method: 'POST',
      body: { ...req.body, organizationId: orgId, actorId: req.authUser?.sub },
    });
    return res.status(pyRes.status).json(await pyRes.json());
  });

  router.patch('/floors/:id', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isFacilityManager(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Facility Manager or Admin privileges required.' });
    }
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/floors/${encodeURIComponent(req.params.id)}`, {
      method: 'PATCH',
      body: { ...req.body, organizationId: orgId, actorId: req.authUser?.sub },
    });
    return res.status(pyRes.status).json(await pyRes.json());
  });

  // -------------------------------------------------------------------------
  // FACILITIES (/api/facilities)
  // -------------------------------------------------------------------------
  router.get('/facilities', generalLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const qs = new URLSearchParams({ organizationId: orgId });
    for (const k of ['q', 'type', 'status', 'buildingId', 'minCapacity', 'sortBy', 'page', 'limit']) {
      if (typeof req.query[k] === 'string' && req.query[k]) qs.set(k, req.query[k] as string);
    }
    const pyRes = await callPythonDb(`/v1/facility/facilities?${qs.toString()}`);
    return res.status(pyRes.status).json(await pyRes.json());
  });

  router.get('/facilities/:id', generalLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/facilities/${encodeURIComponent(req.params.id)}?organizationId=${encodeURIComponent(orgId)}`);
    return res.status(pyRes.status).json(await pyRes.json());
  });

  router.post('/facilities', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isFacilityManager(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Only Administrators or Facility Managers can create facilities.' });
    }
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb('/v1/facility/facilities', {
      method: 'POST',
      body: { ...req.body, organizationId: orgId, actorId: req.authUser?.sub, actorRole: req.authUser?.role },
    });
    const data = await pyRes.json();
    if (pyRes.ok) {
      broadcastEvent(orgId, {
        event: 'facility:created',
        entityType: 'FACILITY',
        entityId: data?.facility?.id,
        title: data?.facility?.name,
        message: `New facility ${data?.facility?.code} registered.`,
        timestamp: new Date().toISOString(),
      });
    }
    return res.status(pyRes.status).json(data);
  });

  router.patch('/facilities/:id', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isFacilityManager(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Only Administrators or Facility Managers can update facilities.' });
    }
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/facilities/${encodeURIComponent(req.params.id)}`, {
      method: 'PATCH',
      body: { ...req.body, organizationId: orgId, actorId: req.authUser?.sub, actorRole: req.authUser?.role },
    });
    const data = await pyRes.json();
    if (pyRes.ok) {
      broadcastEvent(orgId, {
        event: 'facility:updated',
        entityType: 'FACILITY',
        entityId: req.params.id,
        title: data?.facility?.name,
        message: `Facility configuration updated.`,
        timestamp: new Date().toISOString(),
      });
    }
    return res.status(pyRes.status).json(data);
  });

  // -------------------------------------------------------------------------
  // AVAILABILITY (/api/availability)
  // -------------------------------------------------------------------------
  router.get('/availability', generalLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const qs = new URLSearchParams({ organizationId: orgId });
    for (const k of ['facilityId', 'startTime', 'endTime']) {
      if (typeof req.query[k] === 'string' && req.query[k]) qs.set(k, req.query[k] as string);
    }
    const pyRes = await callPythonDb(`/v1/facility/availability?${qs.toString()}`);
    return res.status(pyRes.status).json(await pyRes.json());
  });

  // -------------------------------------------------------------------------
  // BOOKINGS ENGINE (/api/bookings/*)
  // -------------------------------------------------------------------------
  router.get('/bookings', generalLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const qs = new URLSearchParams({ organizationId: orgId });
    for (const k of ['facilityId', 'status', 'userId', 'q', 'from', 'to', 'page', 'limit']) {
      if (typeof req.query[k] === 'string' && req.query[k]) qs.set(k, req.query[k] as string);
    }
    const pyRes = await callPythonDb(`/v1/facility/bookings?${qs.toString()}`);
    return res.status(pyRes.status).json(await pyRes.json());
  });

  router.get('/bookings/:id', generalLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/bookings/${encodeURIComponent(req.params.id)}?organizationId=${encodeURIComponent(orgId)}`);
    return res.status(pyRes.status).json(await pyRes.json());
  });

  router.get('/bookings/:id/ics', generalLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/bookings/${encodeURIComponent(req.params.id)}?organizationId=${encodeURIComponent(orgId)}`);
    const data = await pyRes.json();
    if (!pyRes.ok || !data?.booking) {
      return res.status(pyRes.status).json(data);
    }
    const b = data.booking;
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//SWANEXA//Smart Facility Scheduler//EN',
      'BEGIN:VEVENT',
      `UID:${b.id}@swanexa.ai`,
      `DTSTAMP:${formatIcsDate(b.createdAt || new Date().toISOString())}`,
      `DTSTART:${formatIcsDate(b.startTime)}`,
      `DTEND:${formatIcsDate(b.endTime)}`,
      `SUMMARY:${(b.title || 'Facility Booking').replace(/[\r\n,;]/g, ' ')}`,
      `LOCATION:${(b.facilityName || '').replace(/[\r\n,;]/g, ' ')} (${(b.buildingName || '').replace(/[\r\n,;]/g, ' ')})`,
      `DESCRIPTION:Ref ${b.referenceCode} | Status: ${b.status} | Participants: ${b.participantCount}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${b.referenceCode || b.id}.ics"`);
    return res.send(ics);
  });

  router.post('/bookings', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const idemHeader = typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'].trim() : '';
    const pyRes = await callPythonDb('/v1/facility/bookings', {
      method: 'POST',
      body: {
        ...req.body,
        organizationId: orgId,
        idempotencyKey: idemHeader || req.body?.idempotencyKey || '',
        requestingUserId: req.authUser?.sub,
        requestingUserName: req.authUser?.name,
        requestingUserEmail: req.authUser?.email,
        actorRole: req.authUser?.role,
        isAdmin: isAdmin(req),
      },
    });
    const data = await pyRes.json();
    if (pyRes.ok) {
      broadcastEvent(orgId, {
        event: 'booking:created',
        entityType: 'BOOKING',
        entityId: data?.booking?.id,
        facilityId: data?.booking?.facilityId,
        title: data?.booking?.title,
        message: `${data?.booking?.facilityName} booked (${data?.booking?.status}).`,
        timestamp: new Date().toISOString(),
      });
    } else if (pyRes.status === 409) {
      broadcastEvent(orgId, {
        event: 'booking:conflict',
        entityType: 'BOOKING',
        facilityId: req.body?.facilityId,
        title: 'Scheduling Conflict Detected',
        message: data?.error || 'Booking slot overlap detected.',
        timestamp: new Date().toISOString(),
      });
    }
    return res.status(pyRes.status).json(data);
  });

  router.patch('/bookings/:id', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/bookings/${encodeURIComponent(req.params.id)}`, {
      method: 'PATCH',
      body: {
        ...req.body,
        organizationId: orgId,
        actorId: req.authUser?.sub,
        isAdmin: isAdmin(req) || isFacilityManager(req),
      },
    });
    const data = await pyRes.json();
    if (pyRes.ok) {
      broadcastEvent(orgId, {
        event: 'booking:updated',
        entityType: 'BOOKING',
        entityId: req.params.id,
        facilityId: data?.booking?.facilityId,
        title: data?.booking?.title,
        message: `Reservation rescheduled or updated.`,
        timestamp: new Date().toISOString(),
      });
    }
    return res.status(pyRes.status).json(data);
  });

  router.post('/bookings/:id/approve', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isFacilityManager(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Administrator or Facility Manager authorization required to approve bookings.' });
    }
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/bookings/${encodeURIComponent(req.params.id)}/approve`, {
      method: 'POST',
      body: {
        ...req.body,
        organizationId: orgId,
        actorId: req.authUser?.sub,
        actorName: req.authUser?.name,
        actorRole: req.authUser?.role,
        overridePolicy: Boolean(req.body?.overridePolicy) && isAdmin(req),
      },
    });
    const data = await pyRes.json();
    if (pyRes.ok) {
      broadcastEvent(orgId, {
        event: 'booking:approved',
        entityType: 'BOOKING',
        entityId: req.params.id,
        message: `Booking confirmed.`,
        timestamp: new Date().toISOString(),
      });
    }
    return res.status(pyRes.status).json(data);
  });

  router.post('/bookings/:id/reject', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isFacilityManager(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Administrator or Facility Manager authorization required to reject bookings.' });
    }
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/bookings/${encodeURIComponent(req.params.id)}/reject`, {
      method: 'POST',
      body: {
        ...req.body,
        organizationId: orgId,
        actorId: req.authUser?.sub,
        actorName: req.authUser?.name,
        actorRole: req.authUser?.role,
      },
    });
    const data = await pyRes.json();
    if (pyRes.ok) {
      broadcastEvent(orgId, {
        event: 'booking:rejected',
        entityType: 'BOOKING',
        entityId: req.params.id,
        message: `Booking declined.`,
        timestamp: new Date().toISOString(),
      });
    }
    return res.status(pyRes.status).json(data);
  });

  router.post('/bookings/:id/cancel', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/bookings/${encodeURIComponent(req.params.id)}/cancel`, {
      method: 'POST',
      body: {
        ...req.body,
        organizationId: orgId,
        actorId: req.authUser?.sub,
        actorName: req.authUser?.name,
        actorRole: req.authUser?.role,
        isAdmin: isAdmin(req),
      },
    });
    const data = await pyRes.json();
    if (pyRes.ok) {
      broadcastEvent(orgId, {
        event: 'booking:cancelled',
        entityType: 'BOOKING',
        entityId: req.params.id,
        message: `Booking cancelled and facility slot released.`,
        timestamp: new Date().toISOString(),
      });
    }
    return res.status(pyRes.status).json(data);
  });

  // -------------------------------------------------------------------------
  // AI RECOMMENDATIONS & NATURAL-LANGUAGE SEARCH (/api/ai/*)
  // -------------------------------------------------------------------------
  router.post('/ai/suggestions', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    let parsedNl = null;
    const promptText = typeof req.body?.promptText === 'string' ? req.body.promptText.trim() : '';
    let facilityType = typeof req.body?.facilityType === 'string' ? req.body.facilityType : '';
    let participantCount = Number(req.body?.participantCount || 0);

    if (promptText && (!facilityType || !participantCount)) {
      parsedNl = await parseNaturalLanguageFacilityQuery(promptText);
      if (!facilityType && parsedNl.facilityType && parsedNl.facilityType !== 'ALL') {
        facilityType = parsedNl.facilityType;
      }
      if (!participantCount && parsedNl.minCapacity) {
        participantCount = parsedNl.minCapacity;
      }
    }

    const pyRes = await callPythonDb('/v1/facility/ai/suggest', {
      method: 'POST',
      body: {
        ...req.body,
        organizationId: orgId,
        actorId: req.authUser?.sub,
        facilityType: facilityType || 'ALL',
        participantCount: participantCount || 10,
      },
    });
    const data = await pyRes.json();
    if (!pyRes.ok) {
      return res.status(pyRes.status).json(data);
    }

    const topRecs = (data.recommendations || []).slice(0, 5).map((r: any) => ({
      name: r.facility?.name,
      code: r.facility?.code,
      score: r.score,
      available: r.available,
      reasons: r.reasons || [],
      conflicts: r.conflicts || [],
    }));
    const narrative = await generateRecommendationNarrativeWithGemini({
      requirements: {
        startTime: req.body?.startTime,
        endTime: req.body?.endTime,
        participantCount: participantCount || 10,
        facilityType: facilityType || 'ALL',
        promptText,
      },
      topRecommendations: topRecs,
      alternativeSlots: data.alternativeSlots || [],
    });

    return res.json({
      ...data,
      parsedConstraints: parsedNl,
      aiNarrative: narrative,
      advisoryOnlyNotice: 'AI rankings are advisory recommendations only. All bookings undergo deterministic server-side availability and policy validation.',
    });
  });

  router.post('/ai/nl-search', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    if (!query) {
      return res.status(400).json({ ok: false, error: 'Search query is required.' });
    }
    const parsed = await parseNaturalLanguageFacilityQuery(query);
    return res.json({ ok: true, parsed });
  });

  // -------------------------------------------------------------------------
  // EQUIPMENT / RESOURCES (/api/resources)
  // -------------------------------------------------------------------------
  router.get('/resources', generalLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const qs = new URLSearchParams({ organizationId: orgId });
    for (const k of ['q', 'category', 'startTime', 'endTime']) {
      if (typeof req.query[k] === 'string' && req.query[k]) qs.set(k, req.query[k] as string);
    }
    const pyRes = await callPythonDb(`/v1/facility/resources?${qs.toString()}`);
    return res.status(pyRes.status).json(await pyRes.json());
  });

  router.post('/resources', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isFacilityManager(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Facility Manager or Admin privileges required.' });
    }
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb('/v1/facility/resources', {
      method: 'POST',
      body: { ...req.body, organizationId: orgId, actorId: req.authUser?.sub },
    });
    return res.status(pyRes.status).json(await pyRes.json());
  });

  router.patch('/resources/:id', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isFacilityManager(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Facility Manager or Admin privileges required.' });
    }
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/resources/${encodeURIComponent(req.params.id)}`, {
      method: 'PATCH',
      body: { ...req.body, organizationId: orgId, actorId: req.authUser?.sub },
    });
    return res.status(pyRes.status).json(await pyRes.json());
  });

  // -------------------------------------------------------------------------
  // MAINTENANCE MANAGEMENT (/api/maintenance)
  // -------------------------------------------------------------------------
  router.get('/maintenance', generalLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/maintenance?organizationId=${encodeURIComponent(orgId)}`);
    return res.status(pyRes.status).json(await pyRes.json());
  });

  router.post('/maintenance', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isFacilityManager(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Facility Manager or Admin privileges required to schedule maintenance.' });
    }
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb('/v1/facility/maintenance', {
      method: 'POST',
      body: { ...req.body, organizationId: orgId, actorId: req.authUser?.sub },
    });
    const data = await pyRes.json();
    if (pyRes.ok) {
      broadcastEvent(orgId, {
        event: 'maintenance:created',
        entityType: 'MAINTENANCE',
        entityId: data?.blockId,
        facilityId: req.body?.facilityId,
        title: req.body?.title,
        message: `Maintenance block scheduled${data?.impactedBookings?.length ? ` (${data.impactedBookings.length} booking(s) impacted)` : ''}.`,
        timestamp: new Date().toISOString(),
      });
    }
    return res.status(pyRes.status).json(data);
  });

  router.patch('/maintenance/:id', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isFacilityManager(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Facility Manager or Admin privileges required.' });
    }
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/maintenance/${encodeURIComponent(req.params.id)}`, {
      method: 'PATCH',
      body: { ...req.body, organizationId: orgId, actorId: req.authUser?.sub },
    });
    const data = await pyRes.json();
    if (pyRes.ok) {
      broadcastEvent(orgId, {
        event: 'maintenance:updated',
        entityType: 'MAINTENANCE',
        entityId: req.params.id,
        message: `Maintenance block status updated.`,
        timestamp: new Date().toISOString(),
      });
    }
    return res.status(pyRes.status).json(data);
  });

  // -------------------------------------------------------------------------
  // UTILIZATION ANALYTICS (/api/analytics/utilization)
  // -------------------------------------------------------------------------
  router.get('/analytics/utilization', generalLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/analytics/utilization?organizationId=${encodeURIComponent(orgId)}`);
    const data = await pyRes.json();
    if (!pyRes.ok) return res.status(pyRes.status).json(data);

    const narrative = await generateUtilizationNarrativeWithGemini(data.analytics || {});
    return res.json({
      ...data,
      aiInsights: narrative,
    });
  });

  // -------------------------------------------------------------------------
  // S3-COMPATIBLE PRIVATE STORAGE & EXPIRING SIGNED DOWNLOAD URLS
  // -------------------------------------------------------------------------
  router.get('/facility-attachments', generalLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const qs = new URLSearchParams({ organizationId: orgId });
    if (typeof req.query.entityType === 'string' && req.query.entityType) qs.set('entityType', req.query.entityType);
    if (typeof req.query.entityId === 'string' && req.query.entityId) qs.set('entityId', req.query.entityId);
    const pyRes = await callPythonDb(`/v1/facility/attachments?${qs.toString()}`);
    const data = await pyRes.json();
    return res.status(pyRes.status).json({ ...data, s3Configured: getS3Config().configured });
  });

  router.post('/facility-attachments', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const { entityType, entityId, originalFilename, dataBase64 } = req.body || {};
    if (typeof originalFilename !== 'string' || !originalFilename.trim() || typeof dataBase64 !== 'string' || !dataBase64.trim()) {
      return res.status(400).json({ ok: false, error: 'originalFilename and base64 file content are required.' });
    }
    const cleanB64 = dataBase64.includes(',') ? dataBase64.slice(dataBase64.indexOf(',') + 1) : dataBase64;
    let fileBuf: Buffer;
    try {
      fileBuf = Buffer.from(cleanB64, 'base64');
    } catch {
      return res.status(400).json({ ok: false, error: 'Invalid base64 encoding.' });
    }

    const check = inspectFacilityFileMagicBytes(fileBuf, originalFilename.trim());
    if (!check.valid) {
      return res.status(400).json({ ok: false, error: check.error || 'Unsupported file signature.' });
    }

    const safeEntity = sanitizeText(String(entityType || 'BOOKING')).toUpperCase();
    const safeEntityId = sanitizeText(String(entityId || 'GENERAL')).replace(/[^a-zA-Z0-9_-]/g, '');
    const safeName = originalFilename.trim().replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
    const attId = `fatt-${crypto.randomBytes(6).toString('hex')}`;
    const objectKey = `orgs/${orgId}/facilities/${safeEntity.toLowerCase()}/${safeEntityId}/${attId}_${safeName}`;

    const s3Cfg = getS3Config();
    let storageProvider: 'S3' | 'LOCAL_VAULT' = 'LOCAL_VAULT';

    if (s3Cfg.configured) {
      const s3Res = await putPrivateS3Object(objectKey, fileBuf, check.mimeType);
      if (!s3Res.ok) {
        return res.status(502).json({ ok: false, error: s3Res.error || 'Failed to store private object in S3.' });
      }
      storageProvider = 'S3';
    } else {
      // Store binary in private server-side vault when S3 bucket credentials are not yet configured
      const pyFileRes = await callPythonDb('/files/raw', {
        method: 'POST',
        body: {
          storagePath: objectKey,
          contentType: check.mimeType,
          dataBase64: fileBuf.toString('base64'),
          uploadedBy: req.authUser?.sub || '',
        },
      });
      if (!pyFileRes.ok) {
        return res.status(502).json({ ok: false, error: 'Failed to store file in private server vault.' });
      }
    }

    const metaRes = await callPythonDb('/v1/facility/attachments', {
      method: 'POST',
      body: {
        id: attId,
        organizationId: orgId,
        entityType: safeEntity,
        entityId: safeEntityId,
        originalFilename: safeName,
        mimeType: check.mimeType,
        sizeBytes: fileBuf.length,
        storageProvider,
        objectKey,
        uploadedBy: req.authUser?.sub || '',
      },
    });
    const metaJson = await metaRes.json();
    if (!metaRes.ok) {
      return res.status(metaRes.status).json(metaJson);
    }

    return res.status(201).json({
      ok: true,
      attachment: {
        id: attId,
        organizationId: orgId,
        entityType: safeEntity,
        entityId: safeEntityId,
        originalFilename: safeName,
        mimeType: check.mimeType,
        sizeBytes: fileBuf.length,
        storageProvider,
      },
    });
  });

  // Generates a short-lived signed download URL (AWS S3 Presigned URL or HMAC Vault Expiring URL)
  router.get('/facility-attachments/:id/signed-url', generalLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/attachments/${encodeURIComponent(req.params.id)}?organizationId=${encodeURIComponent(orgId)}`);
    const data = await pyRes.json();
    if (!pyRes.ok || !data?.attachment) {
      return res.status(pyRes.status).json(data);
    }
    const att = data.attachment;
    const ttl = Math.min(900, Math.max(60, Number(req.query.ttl || 300)));

    if (att.storageProvider === 'S3' && getS3Config().configured) {
      const signedUrl = await createPresignedS3GetUrl(att.objectKey, ttl);
      return res.json({
        ok: true,
        storageProvider: 'S3',
        expiresInSeconds: ttl,
        url: signedUrl,
        originalFilename: att.originalFilename,
        mimeType: att.mimeType,
      });
    }

    const { expiresAt, signature } = signVaultAttachmentDownload(att.id, orgId, ttl);
    const url = `/api/facility-attachments/${encodeURIComponent(att.id)}/signed?org=${encodeURIComponent(orgId)}&expires=${expiresAt}&sig=${encodeURIComponent(signature)}`;
    return res.json({
      ok: true,
      storageProvider: 'LOCAL_VAULT',
      expiresInSeconds: ttl,
      url,
      originalFilename: att.originalFilename,
      mimeType: att.mimeType,
    });
  });

  // Expiring HMAC signed download stream (does NOT accept raw permanent links; verifies signature + expiration + org)
  router.get('/facility-attachments/:id/signed', generalLimit, async (req, res) => {
    const attId = req.params.id;
    const orgId = typeof req.query.org === 'string' ? req.query.org : '';
    const expires = typeof req.query.expires === 'string' ? req.query.expires : '';
    const sig = typeof req.query.sig === 'string' ? req.query.sig : '';

    if (!verifyVaultAttachmentSignature(attId, orgId, expires, sig)) {
      return res.status(403).json({ ok: false, error: 'Signed download link is invalid or expired.' });
    }

    const metaRes = await callPythonDb(`/v1/facility/attachments/${encodeURIComponent(attId)}?organizationId=${encodeURIComponent(orgId)}`);
    const metaJson = await metaRes.json();
    if (!metaRes.ok || !metaJson?.attachment) {
      return res.status(404).json({ ok: false, error: 'Attachment not found.' });
    }
    const att = metaJson.attachment;
    const fileRes = await callPythonDb(`/files/raw?path=${encodeURIComponent(att.objectKey)}`);
    if (!fileRes.ok) {
      return res.status(404).json({ ok: false, error: 'Attachment payload unavailable.' });
    }
    const buf = Buffer.from(await fileRes.arrayBuffer());
    res.setHeader('Content-Type', att.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${att.originalFilename}"`);
    return res.send(buf);
  });

  router.delete('/facility-attachments/:id', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isFacilityManager(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Facility Manager or Admin authorization required.' });
    }
    const orgId = resolveOrgId(req);
    const metaRes = await callPythonDb(`/v1/facility/attachments/${encodeURIComponent(req.params.id)}?organizationId=${encodeURIComponent(orgId)}`);
    const metaJson = await metaRes.json();
    if (!metaRes.ok || !metaJson?.attachment) {
      return res.status(404).json({ ok: false, error: 'Attachment not found.' });
    }
    if (metaJson.attachment.storageProvider === 'S3' && getS3Config().configured) {
      await deletePrivateS3Object(metaJson.attachment.objectKey);
    }
    const delRes = await callPythonDb(`/v1/facility/attachments/${encodeURIComponent(req.params.id)}?organizationId=${encodeURIComponent(orgId)}`, {
      method: 'DELETE',
    });
    return res.status(delRes.status).json(await delRes.json());
  });

  // -------------------------------------------------------------------------
  // NOTIFICATIONS, AUDIT LOGS & SYSTEM SETTINGS
  // -------------------------------------------------------------------------
  router.get('/facility-notifications', generalLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const qs = new URLSearchParams({
      userId: req.authUser?.sub || '',
      role: req.authUser?.role || '',
      isAdmin: String(isAdmin(req)),
    });
    const pyRes = await callPythonDb(`/v1/notifications?${qs.toString()}`);
    return res.status(pyRes.status).json(await pyRes.json());
  });

  router.patch('/facility-notifications/:id/read', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const pyRes = await callPythonDb(`/v1/notifications/${encodeURIComponent(req.params.id)}/read`, {
      method: 'PATCH',
      body: { userId: req.authUser?.sub },
    });
    return res.status(pyRes.status).json(await pyRes.json());
  });

  router.get('/facility-audit-logs', generalLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isFacilityManager(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Facility Manager or Admin privileges required to view audit history.' });
    }
    const orgId = resolveOrgId(req);
    const qs = new URLSearchParams({ organizationId: orgId });
    if (typeof req.query.q === 'string' && req.query.q) qs.set('q', req.query.q);
    const pyRes = await callPythonDb(`/v1/facility/audit-logs?${qs.toString()}`);
    return res.status(pyRes.status).json(await pyRes.json());
  });

  router.get('/facility-settings', generalLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb(`/v1/facility/settings?organizationId=${encodeURIComponent(orgId)}`);
    const data = await pyRes.json();
    const token = extractBearerToken(req);
    const caller = token ? verifyAuthToken(token) : null;
    return res.status(pyRes.status).json({
      ...data,
      s3StorageStatus: {
        configured: getS3Config().configured,
        bucket: getS3Config().configured ? getS3Config().bucket : 'private-server-vault',
        region: getS3Config().region,
      },
      viewerRole: caller?.role || req.authUser?.role,
    });
  });

  router.patch('/facility-settings', mutationLimit, requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isAdmin(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Administrator privileges required to modify scheduler settings.' });
    }
    const orgId = resolveOrgId(req);
    const pyRes = await callPythonDb('/v1/facility/settings', {
      method: 'PATCH',
      body: { ...req.body, organizationId: orgId, actorId: req.authUser?.sub },
    });
    const data = await pyRes.json();
    if (pyRes.ok) {
      broadcastEvent(orgId, {
        event: 'settings:updated',
        entityType: 'SETTINGS',
        message: 'Facility scheduler scoring weights & policy defaults updated.',
        timestamp: new Date().toISOString(),
      });
    }
    return res.status(pyRes.status).json(data);
  });

  return router;
}
