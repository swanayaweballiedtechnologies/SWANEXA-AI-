/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import {
  authenticateUserWithPassword,
  registerAccountOnServer,
  extractBearerToken,
  verifyAuthToken,
  revokeAuthToken,
  requireAuth,
  createVerificationRequest,
  confirmVerificationToken,
  createPasswordResetRequest,
  confirmPasswordResetToken,
  getUserByIdOnServer,
  getAllUsersSanitizedOnServer,
  updateSelfProfileOnServer,
  updateUserRoleOrStatusOnServer,
  appendServerAuditLog,
  type AuthenticatedRequest,
} from './serverAuth.ts';

export type PythonDbCaller = (
  targetPath: string,
  init?: { method?: string; body?: unknown }
) => Promise<globalThis.Response>;

const ADMIN_ROLES = new Set([
  'SUPER_ADMIN',
  'ADMIN',
  'MD',
  'PRINCIPAL',
  'ACADEMIC_ADMIN',
]);

const STAFF_REVIEW_ROLES = new Set([
  'SUPER_ADMIN',
  'ADMIN',
  'MD',
  'PRINCIPAL',
  'ACADEMIC_ADMIN',
  'STAFF',
  'COURSE_MANAGER',
  'COURSE_DIRECTOR',
  'HOD',
  'INSTRUCTOR',
  'TRAINER',
  'REVIEWER',
  'COUNSELLOR',
  'OFFICE_STAFF',
  'EXAM_CONTROLLER',
]);

// =========================================================================
// SECURITY HELPERS: RATE LIMITING, SANITIZATION, MAGIC BYTES, CSV ESCAPE
// =========================================================================

interface RateBucket {
  timestamps: number[];
}

function createSlidingWindowLimiter(maxRequests: number, windowMs: number) {
  const buckets = new Map<string, RateBucket>();
  return (req: Request, res: Response, next: NextFunction) => {
    const ip =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.ip || req.socket.remoteAddress || 'unknown') || 'unknown';
    const key = `${ip}:${req.baseUrl}:${req.path}`;
    const now = Date.now();
    const bucket = buckets.get(key) || { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);
    if (bucket.timestamps.length >= maxRequests) {
      res.setHeader('Retry-After', String(Math.ceil(windowMs / 1000)));
      return res.status(429).json({
        ok: false,
        error: 'Rate limit exceeded. Please wait briefly before retrying.',
      });
    }
    bucket.timestamps.push(now);
    buckets.set(key, bucket);
    if (buckets.size > 5000) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey) buckets.delete(oldestKey);
    }
    return next();
  };
}

function sanitizePlainText(input: string, maxLen = 4000): string {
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

function sanitizePayload(value: unknown, keyName = '', depth = 0): unknown {
  if (depth > 8) return undefined;
  if (typeof value === 'string') {
    if (keyName === 'dataBase64' || keyName === 'password' || keyName === 'passwordConfirm' || keyName === 'currentPassword' || keyName === 'newPassword' || keyName === 'token') {
      return value;
    }
    return sanitizePlainText(value);
  }
  if (Array.isArray(value)) {
    return value.slice(0, 200).map((item) => sanitizePayload(item, '', depth + 1));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = sanitizePayload(v, k, depth + 1);
    }
    return out;
  }
  return value;
}

function inspectFileMagicBytes(buf: Buffer): 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buf.length < 12) return null;
  // %PDF-
  if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46 && buf[4] === 0x2d) {
    return 'application/pdf';
  }
  // JPEG FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  // PNG 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'image/png';
  }
  // WEBP RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function csvSafeCell(raw: unknown): string {
  let str = String(raw ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes('"') || str.includes(',')) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getClientIp(req: Request): string {
  if (typeof req.headers['x-forwarded-for'] === 'string') {
    return req.headers['x-forwarded-for'].split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || '127.0.0.1';
}

function isStaffOrAdmin(req: AuthenticatedRequest): boolean {
  return Boolean(req.authUser && STAFF_REVIEW_ROLES.has(req.authUser.role));
}

function isAdminUser(req: AuthenticatedRequest): boolean {
  return Boolean(req.authUser && ADMIN_ROLES.has(req.authUser.role));
}

// =========================================================================
// MAIN VERSIONED V1 API ROUTER (/api/v1/*)
// =========================================================================

export function createV1ApiRouter(callPythonDb: PythonDbCaller) {
  const router = express.Router();

  const authRateLimit = createSlidingWindowLimiter(30, 60_000);
  const uploadAndSubmitLimit = createSlidingWindowLimiter(45, 60_000);
  const baselineLimit = createSlidingWindowLimiter(240, 60_000);

  // 1. Security Headers + Request Tracking + Same-Origin CSRF Guard + XSS Input Sanitizer
  router.use((req: Request, res: Response, next: NextFunction) => {
    const requestId = crypto.randomUUID();
    res.setHeader('X-Request-Id', requestId);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cache-Control', 'private, no-store');

    // Origin/Host CSRF validation for browser-originated mutations
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.headers.origin;
      const host = req.headers.host;
      if (origin && host) {
        try {
          const originHost = new URL(origin).host;
          const allowedAppOrigin = process.env.APP_URL ? new URL(process.env.APP_URL).host : '';
          if (originHost !== host && (!allowedAppOrigin || originHost !== allowedAppOrigin)) {
            return res.status(403).json({
              ok: false,
              error: 'Cross-origin mutation blocked by CSRF origin guard.',
            });
          }
        } catch {
          return res.status(403).json({ ok: false, error: 'Malformed request origin header.' });
        }
      }
      if (req.body && typeof req.body === 'object') {
        req.body = sanitizePayload(req.body) as Record<string, unknown>;
      }
    }

    return next();
  });

  router.use(baselineLimit);

  // Sync user helper to Python SQLite rbac_users table
  async function syncUserToPythonDb(
    user: {
      id: string;
      username?: string;
      email: string;
      name: string;
      role: string;
      tenantId?: string;
      status?: string;
      isDemo?: boolean;
      phone?: string;
      department?: string;
      preferredCourseId?: string;
    },
    sendWelcomeNotification = false
  ) {
    try {
      await callPythonDb('/v1/users/sync', {
        method: 'POST',
        body: {
          ...user,
          sendWelcomeNotification,
        },
      });
    } catch {
      // Non-fatal fallback; serverAuth remains consistent
    }
  }

  // -----------------------------------------------------------------------
  // HEALTH & ARCHITECTURE STATUS
  // -----------------------------------------------------------------------
  router.get('/health', async (_req, res) => {
    try {
      const pyRes = await callPythonDb('/health');
      const data = await pyRes.json();
      return res.status(pyRes.status).json({
        ok: Boolean(data?.ok),
        apiVersion: 'v1',
        schedulerMode: 'EVENT_DRIVEN',
        database: data,
      });
    } catch (err: any) {
      return res.status(503).json({ ok: false, error: err?.message || 'Backend database unavailable.' });
    }
  });

  // -----------------------------------------------------------------------
  // AUTHENTICATION ROUTES (/api/v1/auth/*)
  // -----------------------------------------------------------------------
  router.post('/auth/register', authRateLimit, async (req, res) => {
    const { name, username, email, password, role, tenantId, phone, whatsappPhone, preferredCourseId } = req.body || {};
    const result = registerAccountOnServer({
      name,
      username,
      email,
      password,
      role: typeof role === 'string' && role.trim() ? role : 'REGISTERED_USER',
      tenantId,
      phone,
      whatsappPhone,
      preferredCourseId,
    });
    if (!result.ok) {
      return res.status(result.status).json({ ok: false, error: result.error });
    }
    await syncUserToPythonDb(result.user, true);
    return res.status(201).json({ ok: true, token: result.token, user: result.user });
  });

  router.post('/auth/login', authRateLimit, async (req, res) => {
    const { usernameOrEmail, identity, password, tenantId } = req.body || {};
    const result = authenticateUserWithPassword({
      usernameOrEmail: typeof usernameOrEmail === 'string' ? usernameOrEmail : identity,
      password,
      tenantId,
    });
    if (!result.ok) {
      return res.status(result.status).json({ ok: false, error: result.error });
    }
    await syncUserToPythonDb(result.user, false);
    return res.json({ ok: true, token: result.token, user: result.user });
  });

  router.post('/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) revokeAuthToken(token);
    return res.json({ ok: true });
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const profile = req.authUser ? getUserByIdOnServer(req.authUser.sub) : null;
    return res.json({
      ok: true,
      authenticated: true,
      user: profile || {
        id: req.authUser?.sub,
        username: req.authUser?.username,
        email: req.authUser?.email,
        name: req.authUser?.name,
        role: req.authUser?.role,
        tenantId: req.authUser?.tenantId,
        isDemo: req.authUser?.isDemo,
        status: 'ACTIVE',
      },
    });
  });

  router.post('/auth/verify-email/request', authRateLimit, (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const out = createVerificationRequest(email);
    if (!out.ok) return res.status(out.status).json({ ok: false, error: out.message });
    return res.json({ ok: true, dispatched: out.dispatched });
  });

  router.post('/auth/verify-email/confirm', authRateLimit, (req, res) => {
    const token = typeof req.body?.token === 'string' ? req.body.token : '';
    const out = confirmVerificationToken(token);
    if (!out.ok) return res.status(out.status).json({ ok: false, error: out.message });
    return res.json({ ok: true });
  });

  router.post('/auth/password-reset/request', authRateLimit, (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email : '';
    const out = createPasswordResetRequest(email);
    if (!out.ok) return res.status(out.status).json({ ok: false, error: out.message });
    return res.json({ ok: true, dispatched: out.dispatched });
  });

  router.post('/auth/password-reset/confirm', authRateLimit, (req, res) => {
    const { token, password, passwordConfirm } = req.body || {};
    const out = confirmPasswordResetToken({
      token: typeof token === 'string' ? token : '',
      password: typeof password === 'string' ? password : '',
      passwordConfirm: typeof passwordConfirm === 'string' ? passwordConfirm : String(password || ''),
    });
    if (!out.ok) return res.status(out.status).json({ ok: false, error: out.message });
    return res.json({ ok: true });
  });

  // -----------------------------------------------------------------------
  // ROLES & USERS (/api/v1/roles, /api/v1/users/*)
  // -----------------------------------------------------------------------
  router.get('/roles', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isAdminUser(req)) {
      return res.status(403).json({ ok: false, error: 'Admin privileges required to inspect RBAC roles.' });
    }
    const pyRes = await callPythonDb('/v1/roles');
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.get('/users/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser ? getUserByIdOnServer(req.authUser.sub) : null;
    if (!user) {
      return res.status(404).json({ ok: false, error: 'User profile not found.' });
    }
    return res.json({ ok: true, user });
  });

  router.patch('/users/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!req.authUser) return res.status(401).json({ ok: false, error: 'Authentication required.' });
    const { name, phone, whatsappPhone, department, preferredCourseId } = req.body || {};
    const updated = updateSelfProfileOnServer(req.authUser.sub, {
      name,
      phone,
      whatsappPhone,
      department,
      preferredCourseId,
    });
    if (!updated.ok) {
      return res.status(updated.status).json({ ok: false, error: updated.error });
    }
    await syncUserToPythonDb(updated.user, false);
    return res.json({ ok: true, user: updated.user });
  });

  router.get('/users', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isAdminUser(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Admin access required.' });
    }
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const roleFilter = typeof req.query.role === 'string' ? req.query.role.trim().toUpperCase() : 'ALL';
    const page = Math.max(Number(req.query.page || 1), 1);
    const limit = Math.min(Math.max(Number(req.query.limit || 25), 1), 200);

    const allUsers = getAllUsersSanitizedOnServer().filter((u) => {
      const matchRole = !roleFilter || roleFilter === 'ALL' || u.role.toUpperCase() === roleFilter;
      const matchQ =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q);
      return matchRole && matchQ;
    });

    const total = allUsers.length;
    const paged = allUsers.slice((page - 1) * limit, page * limit);
    return res.json({ ok: true, items: paged, meta: { page, limit, total } });
  });

  router.patch('/users/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isAdminUser(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Only administrators can update user roles or status.' });
    }
    const targetId = req.params.id;
    const requestedRole = typeof req.body?.role === 'string' ? req.body.role.trim().toUpperCase() : undefined;
    if (requestedRole === 'SUPER_ADMIN' && (req.authUser?.role !== 'SUPER_ADMIN' || req.authUser.isDemo)) {
      return res.status(403).json({ ok: false, error: 'Only a verified production Super Admin can assign SUPER_ADMIN.' });
    }

    const updated = updateUserRoleOrStatusOnServer(targetId, {
      role: requestedRole,
      status: req.body?.status === 'INACTIVE' || req.body?.status === 'SUSPENDED' ? 'INACTIVE' : req.body?.status === 'ACTIVE' ? 'ACTIVE' : undefined,
      name: typeof req.body?.name === 'string' ? req.body.name : undefined,
    });
    if (!updated.ok) {
      return res.status(updated.status).json({ ok: false, error: updated.error });
    }
    await syncUserToPythonDb(updated.user, false);
    await callPythonDb(`/v1/users/${encodeURIComponent(targetId)}`, {
      method: 'PATCH',
      body: {
        role: updated.user.role,
        status: updated.user.status,
        name: updated.user.name,
        actorId: req.authUser?.sub,
        actorRole: req.authUser?.role,
      },
    }).catch(() => undefined);

    return res.json({ ok: true, user: updated.user });
  });

  // -----------------------------------------------------------------------
  // COURSES & CONFIGURATIONS (/api/v1/courses/*)
  // -----------------------------------------------------------------------
  router.get('/courses', async (req, res) => {
    const token = extractBearerToken(req);
    const caller = token ? verifyAuthToken(token) : null;
    const includeInactive =
      req.query.includeInactive === 'true' && caller && STAFF_REVIEW_ROLES.has(caller.role);

    const qs = new URLSearchParams();
    for (const key of ['q', 'category', 'level', 'page', 'limit']) {
      if (typeof req.query[key] === 'string' && req.query[key]) {
        qs.set(key, String(req.query[key]));
      }
    }
    if (includeInactive) qs.set('includeInactive', 'true');
    try {
      const pyRes = await callPythonDb(`/v1/courses?${qs.toString()}`);
      const data = await pyRes.json();
      return res.status(pyRes.status).json(data);
    } catch (err: any) {
      return res.status(502).json({ ok: false, error: err?.message || 'Unable to load courses.' });
    }
  });

  router.get('/courses/:id', async (req, res) => {
    const pyRes = await callPythonDb(`/v1/courses/${encodeURIComponent(req.params.id)}`);
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.get('/courses/:id/form', async (req, res) => {
    const pyRes = await callPythonDb(`/v1/courses/${encodeURIComponent(req.params.id)}/form`);
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.get('/courses/:id/config', async (req, res) => {
    const pyRes = await callPythonDb(`/v1/courses/${encodeURIComponent(req.params.id)}/config`);
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.post('/courses', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isStaffOrAdmin(req)) {
      return res.status(403).json({ ok: false, error: 'Staff, Course Manager, or Admin authorization required.' });
    }
    const pyRes = await callPythonDb('/v1/courses', {
      method: 'POST',
      body: {
        ...(req.body || {}),
        actorId: req.authUser?.sub,
        actorRole: req.authUser?.role,
        ipAddress: getClientIp(req),
      },
    });
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.put('/courses/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isStaffOrAdmin(req)) {
      return res.status(403).json({ ok: false, error: 'Staff, Course Manager, or Admin authorization required.' });
    }
    const pyRes = await callPythonDb(`/v1/courses/${encodeURIComponent(req.params.id)}`, {
      method: 'PUT',
      body: {
        ...(req.body || {}),
        actorId: req.authUser?.sub,
        actorRole: req.authUser?.role,
      },
    });
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.delete('/courses/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isAdminUser(req)) {
      return res.status(403).json({ ok: false, error: 'Admin authorization required to archive courses.' });
    }
    const pyRes = await callPythonDb(`/v1/courses/${encodeURIComponent(req.params.id)}`, { method: 'DELETE' });
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.put('/courses/:id/config', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isStaffOrAdmin(req)) {
      return res.status(403).json({ ok: false, error: 'Staff, Course Manager, or Admin authorization required.' });
    }
    const pyRes = await callPythonDb(`/v1/courses/${encodeURIComponent(req.params.id)}/config`, {
      method: 'PUT',
      body: {
        ...(req.body || {}),
        actorId: req.authUser?.sub,
        actorRole: req.authUser?.role,
      },
    });
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  // -----------------------------------------------------------------------
  // DYNAMIC FORM SCHEMA MANAGEMENT (/api/v1/forms/*)
  // -----------------------------------------------------------------------
  router.put('/forms/:courseId', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isStaffOrAdmin(req)) {
      return res.status(403).json({ ok: false, error: 'Staff, Course Manager, or Admin authorization required.' });
    }
    const pyRes = await callPythonDb(`/v1/forms/${encodeURIComponent(req.params.courseId)}`, {
      method: 'PUT',
      body: {
        ...(req.body || {}),
        actorId: req.authUser?.sub,
        actorRole: req.authUser?.role,
      },
    });
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.post('/forms/:courseId/fields', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isStaffOrAdmin(req)) {
      return res.status(403).json({ ok: false, error: 'Staff, Course Manager, or Admin authorization required.' });
    }
    const pyRes = await callPythonDb(`/v1/forms/${encodeURIComponent(req.params.courseId)}/fields`, {
      method: 'POST',
      body: {
        ...(req.body || {}),
        actorId: req.authUser?.sub,
        actorRole: req.authUser?.role,
      },
    });
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.delete('/forms/:courseId/fields/:fieldId', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isStaffOrAdmin(req)) {
      return res.status(403).json({ ok: false, error: 'Staff, Course Manager, or Admin authorization required.' });
    }
    const pyRes = await callPythonDb(
      `/v1/forms/${encodeURIComponent(req.params.courseId)}/fields/${encodeURIComponent(req.params.fieldId)}`,
      { method: 'DELETE' }
    );
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  // -----------------------------------------------------------------------
  // APPLICATIONS & REGISTRATIONS (/api/v1/applications, /api/v1/registrations)
  // -----------------------------------------------------------------------
  const submitApplicationHandler = async (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    const authUser = token ? verifyAuthToken(token) : null;

    const payload = {
      ...(req.body || {}),
      // Attribution strictly comes from verified server session if authenticated
      userId: authUser ? authUser.sub : '',
      actorRole: authUser ? authUser.role : 'APPLICANT_GUEST',
      ipAddress: getClientIp(req),
    };

    try {
      const pyRes = await callPythonDb('/v1/applications', {
        method: 'POST',
        body: payload,
      });
      const data = await pyRes.json();
      if (pyRes.ok) {
        appendServerAuditLog({
          actorId: authUser?.sub || String(payload.applicantEmail || 'GUEST'),
          actorName: authUser?.name || String(payload.applicantName || 'Applicant'),
          actorRole: authUser?.role || 'APPLICANT',
          tenantId: authUser?.tenantId || 'ten-swanaya-academy',
          action: 'V1_APPLICATION_SUBMITTED',
          details: `Submitted ${data?.application?.referenceNumber} for course ${payload.courseId}`,
        });
      }
      return res.status(pyRes.status).json(data);
    } catch (err: any) {
      return res.status(502).json({ ok: false, error: err?.message || 'Unable to submit course application.' });
    }
  };

  router.post('/applications', uploadAndSubmitLimit, submitApplicationHandler);
  router.post('/registrations', uploadAndSubmitLimit, submitApplicationHandler);

  const listApplicationsHandler = async (req: AuthenticatedRequest, res: Response) => {
    const qs = new URLSearchParams();
    for (const key of ['courseId', 'status', 'q', 'page', 'limit']) {
      if (typeof req.query[key] === 'string' && req.query[key]) {
        qs.set(key, String(req.query[key]));
      }
    }
    if (!isStaffOrAdmin(req)) {
      qs.set('userId', req.authUser?.sub || '__none__');
      if (req.authUser?.email) {
        qs.set('email', req.authUser.email.toLowerCase());
      }
    }
    const pyRes = await callPythonDb(`/v1/applications?${qs.toString()}`);
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  };

  router.get('/applications', requireAuth, listApplicationsHandler);
  router.get('/registrations', requireAuth, listApplicationsHandler);

  router.get('/applications/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    const pyRes = await callPythonDb(`/v1/applications/${encodeURIComponent(req.params.id)}`);
    const data = await pyRes.json();
    if (!pyRes.ok) return res.status(pyRes.status).json(data);
    const appObj = data.application;
    if (
      !isStaffOrAdmin(req) &&
      appObj?.userId !== req.authUser?.sub &&
      appObj?.applicantEmail?.toLowerCase() !== req.authUser?.email?.toLowerCase()
    ) {
      return res.status(403).json({ ok: false, error: 'Forbidden: You may only access your own application.' });
    }
    return res.json(data);
  });

  router.patch('/applications/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    const existingRes = await callPythonDb(`/v1/applications/${encodeURIComponent(req.params.id)}`);
    const existingData = await existingRes.json();
    if (!existingRes.ok) return res.status(existingRes.status).json(existingData);
    const appObj = existingData.application;
    if (
      !isStaffOrAdmin(req) &&
      appObj?.userId !== req.authUser?.sub &&
      appObj?.applicantEmail?.toLowerCase() !== req.authUser?.email?.toLowerCase()
    ) {
      return res.status(403).json({ ok: false, error: 'Forbidden: You may only modify your own application.' });
    }
    const pyRes = await callPythonDb(`/v1/applications/${encodeURIComponent(appObj.id)}`, {
      method: 'PATCH',
      body: {
        answers: req.body?.answers,
        actorId: req.authUser?.sub,
      },
    });
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.patch('/applications/:id/review', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isStaffOrAdmin(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Staff, Course Manager, or Admin role required to review applications.' });
    }
    const pyRes = await callPythonDb(`/v1/applications/${encodeURIComponent(req.params.id)}/review`, {
      method: 'PATCH',
      body: {
        status: req.body?.status,
        remarks: req.body?.remarks,
        reviewerId: req.authUser?.sub,
        reviewerName: req.authUser?.name,
        reviewerRole: req.authUser?.role,
      },
    });
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  // -----------------------------------------------------------------------
  // DOCUMENTS UPLOAD, PREVIEW, VERIFICATION (/api/v1/documents/*)
  // -----------------------------------------------------------------------
  router.post('/documents', requireAuth, uploadAndSubmitLimit, async (req: AuthenticatedRequest, res) => {
    const { originalFilename, documentType, courseId, applicationId, dataBase64 } = req.body || {};
    if (typeof originalFilename !== 'string' || !originalFilename.trim() || typeof dataBase64 !== 'string' || !dataBase64.trim()) {
      return res.status(400).json({ ok: false, error: 'originalFilename and base64 file content are required.' });
    }

    // Strip optional data URL prefix safely if caller passed one
    const cleanB64 = dataBase64.includes(',') ? dataBase64.slice(dataBase64.indexOf(',') + 1) : dataBase64;
    let fileBuf: Buffer;
    try {
      fileBuf = Buffer.from(cleanB64, 'base64');
      if (fileBuf.length === 0) {
        return res.status(400).json({ ok: false, error: 'Uploaded file is empty.' });
      }
    } catch {
      return res.status(400).json({ ok: false, error: 'Invalid base64 payload.' });
    }

    // Determine max allowed file size from course config (defaults to 5 MB)
    let maxFileMb = 5;
    if (typeof courseId === 'string' && courseId.trim()) {
      try {
        const cfgRes = await callPythonDb(`/v1/courses/${encodeURIComponent(courseId.trim())}/config`);
        const cfgJson = await cfgRes.json();
        if (cfgJson?.config?.maxFileSizeMb) {
          maxFileMb = Math.min(Math.max(Number(cfgJson.config.maxFileSizeMb), 1), 10);
        }
      } catch {
        // Keep 5 MB safe default
      }
    }
    if (fileBuf.byteLength > maxFileMb * 1024 * 1024) {
      return res.status(400).json({ ok: false, error: `File exceeds ${maxFileMb} MB upload limit.` });
    }

    // Strict server-side magic-byte inspection (never trust client MIME type header)
    const detectedMime = inspectFileMagicBytes(fileBuf);
    if (!detectedMime) {
      return res.status(400).json({
        ok: false,
        error: 'Unsupported or invalid file signature. Only verified PDF, JPEG, PNG, and WebP files are permitted.',
      });
    }

    const safeFileName = originalFilename
      .trim()
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 120);
    const safeCourseFolder = (typeof courseId === 'string' && courseId.trim() ? courseId.trim() : 'general').replace(/[^a-zA-Z0-9_-]/g, '_');
    const storagePath = `v1-docs/${safeCourseFolder}/${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${safeFileName}`;

    const pyRes = await callPythonDb('/v1/documents', {
      method: 'POST',
      body: {
        storagePath,
        originalFilename: safeFileName,
        mimeType: detectedMime,
        documentType: typeof documentType === 'string' ? documentType : 'SUPPORTING_DOCUMENT',
        courseId: typeof courseId === 'string' ? courseId : '',
        applicationId: typeof applicationId === 'string' ? applicationId : '',
        userId: req.authUser?.sub || '',
        dataBase64: fileBuf.toString('base64'),
        ipAddress: getClientIp(req),
      },
    });
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.get('/documents', requireAuth, async (req: AuthenticatedRequest, res) => {
    const qs = new URLSearchParams();
    if (typeof req.query.applicationId === 'string' && req.query.applicationId) {
      qs.set('applicationId', req.query.applicationId);
    }
    if (!isStaffOrAdmin(req)) {
      qs.set('userId', req.authUser?.sub || '__none__');
    } else if (typeof req.query.userId === 'string' && req.query.userId) {
      qs.set('userId', req.query.userId);
    }
    const pyRes = await callPythonDb(`/v1/documents?${qs.toString()}`);
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.get('/documents/:id/download', requireAuth, async (req: AuthenticatedRequest, res) => {
    const metaRes = await callPythonDb(`/v1/documents/${encodeURIComponent(req.params.id)}`);
    const metaData = await metaRes.json();
    if (!metaRes.ok || !metaData?.document) {
      return res.status(404).json({ ok: false, error: 'Document not found.' });
    }
    if (!isStaffOrAdmin(req) && metaData.document.userId !== req.authUser?.sub) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Document access denied.' });
    }
    const binRes = await callPythonDb(`/v1/documents/${encodeURIComponent(req.params.id)}/download`);
    if (!binRes.ok) {
      return res.status(binRes.status).json({ ok: false, error: 'File binary unavailable.' });
    }
    const contentType = binRes.headers.get('content-type') || metaData.document.mimeType || 'application/octet-stream';
    const rawBuf = Buffer.from(await binRes.arrayBuffer());
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `inline; filename="${String(metaData.document.originalFilename || 'document').replace(/"/g, '')}"`);
    return res.send(rawBuf);
  });

  router.patch('/documents/:id/status', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isStaffOrAdmin(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Staff or Admin authorization required to verify documents.' });
    }
    const pyRes = await callPythonDb(`/v1/documents/${encodeURIComponent(req.params.id)}/status`, {
      method: 'PATCH',
      body: {
        status: req.body?.status,
        reviewNotes: req.body?.reviewNotes,
        actorId: req.authUser?.sub,
        actorRole: req.authUser?.role,
      },
    });
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.delete('/documents/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
    const metaRes = await callPythonDb(`/v1/documents/${encodeURIComponent(req.params.id)}`);
    const metaData = await metaRes.json();
    if (!metaRes.ok || !metaData?.document) {
      return res.status(404).json({ ok: false, error: 'Document not found.' });
    }
    if (!isAdminUser(req) && metaData.document.userId !== req.authUser?.sub) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Cannot delete another user’s document.' });
    }
    const pyRes = await callPythonDb(`/v1/documents/${encodeURIComponent(req.params.id)}`, { method: 'DELETE' });
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  // -----------------------------------------------------------------------
  // NOTIFICATIONS (/api/v1/notifications/*)
  // -----------------------------------------------------------------------
  router.get('/notifications', requireAuth, async (req: AuthenticatedRequest, res) => {
    const qs = new URLSearchParams();
    qs.set('userId', req.authUser?.sub || '');
    qs.set('role', req.authUser?.role || '');
    qs.set('isAdmin', isAdminUser(req) ? 'true' : 'false');
    const pyRes = await callPythonDb(`/v1/notifications?${qs.toString()}`);
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.patch('/notifications/:id/read', requireAuth, async (req, res) => {
    const pyRes = await callPythonDb(`/v1/notifications/${encodeURIComponent(req.params.id)}/read`, { method: 'PATCH', body: {} });
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.post('/notifications/broadcast', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isAdminUser(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Only administrators can broadcast notifications.' });
    }
    const pyRes = await callPythonDb('/v1/notifications/broadcast', {
      method: 'POST',
      body: {
        ...(req.body || {}),
        actorId: req.authUser?.sub,
        actorRole: req.authUser?.role,
      },
    });
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  // -----------------------------------------------------------------------
  // REPORTS & CSV EXPORT (/api/v1/reports/*)
  // -----------------------------------------------------------------------
  router.get('/reports/summary', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isStaffOrAdmin(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Staff or Admin authorization required.' });
    }
    const pyRes = await callPythonDb('/v1/reports/summary');
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.get('/reports/export.csv', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isAdminUser(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Admin authorization required to export reports.' });
    }
    const pyRes = await callPythonDb('/v1/applications?limit=200');
    const data = await pyRes.json();
    const rows = Array.isArray(data?.items) ? data.items : [];
    const header = [
      'Reference Number',
      'Course Code',
      'Course Title',
      'Applicant Name',
      'Applicant Email',
      'Applicant Phone',
      'Status',
      'Reviewer',
      'Submitted At',
      'Reviewed At',
    ].join(',');
    const lines = rows.map((r: any) =>
      [
        csvSafeCell(r.referenceNumber),
        csvSafeCell(r.courseCode),
        csvSafeCell(r.courseTitle),
        csvSafeCell(r.applicantName),
        csvSafeCell(r.applicantEmail),
        csvSafeCell(r.applicantPhone),
        csvSafeCell(r.status),
        csvSafeCell(r.reviewerName),
        csvSafeCell(r.submittedAt),
        csvSafeCell(r.reviewedAt),
      ].join(',')
    );
    const csvContent = [header, ...lines].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="swanexa-applications-${new Date().toISOString().slice(0, 10)}.csv"`);
    return res.send(csvContent);
  });

  // -----------------------------------------------------------------------
  // ADMIN SETTINGS, AUDIT LOGS, SUPPORT & DATABASE BACKUP
  // -----------------------------------------------------------------------
  router.get('/settings', async (req, res) => {
    const token = extractBearerToken(req);
    const caller = token ? verifyAuthToken(token) : null;
    const pyRes = await callPythonDb('/v1/settings');
    const data = await pyRes.json();
    if (!caller || !ADMIN_ROLES.has(caller.role)) {
      return res.status(pyRes.status).json({
        ok: Boolean(data?.ok),
        adminSettings: data?.adminSettings?.platform_defaults || {},
      });
    }
    return res.status(pyRes.status).json(data);
  });

  router.put('/settings', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isAdminUser(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Only administrators can update platform settings.' });
    }
    const pyRes = await callPythonDb('/v1/settings', {
      method: 'PUT',
      body: {
        adminSettings: req.body?.adminSettings || req.body || {},
        actorId: req.authUser?.sub,
        actorRole: req.authUser?.role,
      },
    });
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.get('/audit-logs', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isAdminUser(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden: Admin privileges required for audit ledger.' });
    }
    const limit = Math.min(Math.max(Number(req.query.limit || 100), 1), 500);
    const pyRes = await callPythonDb(`/v1/audit?limit=${limit}`);
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  });

  router.post('/support/contact', authRateLimit, async (req, res) => {
    const { name, email, category, subject, message } = req.body || {};
    if (typeof name !== 'string' || !name.trim() || typeof email !== 'string' || !email.includes('@') || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ ok: false, error: 'Name, valid email address, and message are required.' });
    }
    const ticketId = `tkt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    await callPythonDb('/collections/support_tickets', {
      method: 'POST',
      body: {
        id: ticketId,
        name: name.trim(),
        email: email.trim().toLowerCase(),
        category: typeof category === 'string' && category.trim() ? category.trim() : 'GENERAL_INQUIRY',
        subject: typeof subject === 'string' && subject.trim() ? subject.trim() : 'Course & Platform Support',
        message: message.trim(),
        status: 'OPEN',
        createdAt: new Date().toISOString(),
      },
    });
    await callPythonDb('/v1/notifications/broadcast', {
      method: 'POST',
      body: {
        recipientRole: 'ADMIN',
        title: `New Support Ticket: ${typeof subject === 'string' && subject.trim() ? subject.trim() : 'Support Inquiry'}`,
        message: `From ${name.trim()} (${email.trim()}): ${message.trim().slice(0, 140)}`,
        category: 'INFO',
        actorId: email.trim(),
        actorRole: 'USER',
      },
    }).catch(() => undefined);
    return res.status(201).json({ ok: true, ticketId });
  });

  router.get('/admin/backup', requireAuth, async (req: AuthenticatedRequest, res) => {
    if (!isAdminUser(req) || req.authUser?.isDemo) {
      return res.status(403).json({
        ok: false,
        error: 'Forbidden: Only non-demo platform Administrators or Super Admin may download database backups.',
      });
    }
    const pyRes = await callPythonDb('/v1/backup');
    if (!pyRes.ok) {
      return res.status(502).json({ ok: false, error: 'Failed to export database backup.' });
    }
    const buf = Buffer.from(await pyRes.arrayBuffer());
    const disp = pyRes.headers.get('content-disposition') || `attachment; filename="swanexa-db-backup.db"`;
    res.setHeader('Content-Type', 'application/vnd.sqlite3');
    res.setHeader('Content-Disposition', disp);
    await callPythonDb('/audit', {
      method: 'POST',
      body: {
        event: 'SQLITE_DB_BACKUP_DOWNLOADED',
        actorId: req.authUser?.sub,
        actorRole: req.authUser?.role,
        ipAddress: getClientIp(req),
        details: { sizeBytes: buf.byteLength },
      },
    }).catch(() => undefined);
    return res.send(buf);
  });

  // Clean JSON 404 for unknown /api/v1 routes
  router.use((_req, res) => {
    return res.status(404).json({ ok: false, error: 'API v1 endpoint not found.' });
  });

  return router;
}
