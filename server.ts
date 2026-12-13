import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import nodemailer from 'nodemailer';
import fs from 'fs';
import crypto from 'crypto';
import http from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import { spawn, type ChildProcess } from 'child_process';
import {
  getPublicTenants,
  getSuperAdminOverview,
  exportSaasDatabaseBackup,
  createTrialRequest,
  approveTrialRequest,
  rejectTrialRequest,
  createTenantDirectly,
  updateTenantRecord,
  createQuoteEnquiry,
  updateQuoteEnquiry,
  logContactMessage,
  authenticateTenantCode,
  registerInstitutionOnboarding,
  updateTenantModules,
  updateTenantCampusConfig,
} from './serverSaas.ts';
import {
  authenticateUserWithPassword,
  registerAccountOnServer,
  checkAccountAvailabilityOnServer,
  changePasswordWithVerification,
  authenticateDemoPersona,
  isSuperAdminConfigured,
  setupSuperAdminPassphrase,
  authenticateSuperAdmin,
  extractBearerToken,
  verifyAuthToken,
  signAuthToken,
  revokeAuthToken,
  requireAuth,
  requireSuperAdmin,
  appendServerAuditLog,
  getServerAuditLogs,
  isSafePublicImageUrl,
  toPocketBaseUserRecord,
  createPocketBaseUserRecord,
  refreshPocketBaseAuth,
  createVerificationRequest,
  confirmVerificationToken,
  createPasswordResetRequest,
  confirmPasswordResetToken,
  createEmailChangeRequest,
  confirmEmailChangeToken,
  SYNTHETIC_DEMO_PERSONAS,
  type AuthenticatedRequest,
  type ServerUserRole,
} from './serverAuth.ts';
import {
  getWorkspaceData,
  validateCandidateAction,
  createTimetableEntryServer,
  updateTimetableEntryServer,
  assignSubstituteServer,
  transitionWorkflowServer,
  deleteTimetableEntryServer,
  updateTemplateConfigServer,
  createRelationalEntityServer,
  deleteRelationalEntityServer,
} from './serverCourseTimetable.ts';
import {
  getTenantFeesOverview,
  upsertFeeStructure,
  deleteFeeStructure,
  createFeeInvoices,
  recordFeePayment,
  recordLedgerTransaction,
  updateLedgerTransaction,
  updateFeeInvoice,
  upsertCondonationPolicy,
  createFineRecord,
  updateFineStatus,
  submitCondonationRequest,
  reviewCondonationRequest,
  savePdfDocument,
  getPdfDocumentForDownload,
  deletePdfDocument,
  resetSandboxFeesWorkspace,
  type FeeDocumentCategory,
} from './serverFees.ts';
import { resetDemoTimetableWorkspace } from './serverCourseTimetable.ts';
import {
  getErpModulesWorkspace,
  upsertLetterTemplateServer,
  createCertificateRequestServer,
  transitionCertificateRequestServer,
  createExamCentreServer,
  createExamRoomServer,
  updateExamRoomInvigilatorServer,
  upsertSeatAllocationServer,
  autoAllocateSeatsServer,
  updateSeatAttendanceServer,
  deleteSeatAllocationServer,
  upsertExamSessionServer,
  bulkImportCandidatesForExamServer,
  upsertCampusBuildingServer,
  upsertCampusFloorServer,
  upsertCampusNodeServer,
  deleteCampusNodeServer,
  upsertCampusEdgeServer,
  deleteCampusEdgeServer,
  upsertCampusMediaAssetServer,
  deleteCampusMediaAssetServer,
  createQrNavPointServer,
  computeCampusRouteServer,
  getPublicCampusQrLookupServer,
  createAcademicYearServer,
  upsertSemesterPlanServer,
  transitionSemesterPlanServer,
  createCalendarEventServer,
  toggleCalendarEventServer,
  createVenueResourceServer,
  createVenueBookingServer,
  transitionVenueBookingServer,
  createInstitutionalEventServer,
  transitionEventApprovalServer,
  addEventExpenseServer,
  registerEventParticipantServer,
  updateEventParticipantServer,
  upsertDepartmentAnnouncementServer,
  transitionDepartmentAnnouncementServer,
  upsertCourseBlueprintServer,
  duplicateCourseBlueprintServer,
  transitionCourseBlueprintServer,
  upsertSyllabusDocumentServer,
  transitionSyllabusServer,
  upsertGradingScaleServer,
  upsertMarksEntryServer,
  transitionMarksWorkflowServer,
  createRevaluationRequestServer,
  reviewRevaluationRequestServer,
  createEmployerPostingServer,
  applyEmployerPostingServer,
  createResearchProjectServer,
  updateCampusTwinZoneServer,
  resetDemoErpWorkspace,
  recordApiLatency,
  recordSystemErrorEvent,
  getSystemDiagnosticsReport,
  listErpBackups,
  createErpBackupSnapshot,
  getErpBackupPayload,
} from './serverErpModules.ts';
import {
  startEarlyAccessSession,
  recordEarlyAccessUsageEvent,
  getPublicEarlyAccessOverview,
  submitEarlyAccessFeedback,
  submitFeatureRequest,
  upvoteFeatureRequest,
  updateFeatureRequestAdmin,
  getEarlyAccessAdminOverview,
} from './serverEarlyAccess.ts';
import { SANDBOX_TENANT_SET } from './src/types/earlyAccess.ts';
import {
  getFacultyOsWorkspaceServer,
  resetDemoFacultyOsWorkspace,
  createDepartmentServer,
  updateDepartmentServer,
  listFacultyServer,
  createFacultyServer,
  updateFacultyServer,
  getFacultyWorkloadServer,
  createStaffServer,
  updateStaffServer,
  getTimetableServer,
  createTimetablePeriodServer,
  updateTimetablePeriodServer,
  createAttendanceSessionServer,
  rotateAttendanceSessionQrServer,
  scanAttendanceQrServer,
  markManualAttendanceServer,
  closeAttendanceSessionServer,
  createAttendanceCorrectionServer,
  reviewAttendanceCorrectionServer,
  facultyCheckInServer,
  facultyCheckOutServer,
  staffCheckInServer,
  staffCheckOutServer,
  createLeaveRequestServer,
  approveLeaveRequestServer,
  rejectLeaveRequestServer,
  markFacultyOsNotificationsReadServer,
  buildFacultyOsReportsServer,
} from './serverFacultyOs.ts';
import { createV1ApiRouter } from './serverV1Api.ts';
import { createFacilityApiRouter, type FacilityEventBroadcaster } from './serverFacilityApi.ts';
import { createNeonRouter, initNeonPostgresSchema } from './serverNeon.ts';
import { createGoogleCalendarRouter } from './serverGoogleCalendar.ts';

dotenv.config({ path: '.env' });
dotenv.config({ path: '.env.local', override: false });

// =========================================================================
// EMBEDDED PYTHON 3 + SQLITE BACKEND DATABASE ENGINE (127.0.0.1:8001)
// =========================================================================
const PYTHON_DB_PORT = Number(process.env.PYTHON_DB_PORT || 8001);
const PYTHON_DB_BASE_URL = `http://127.0.0.1:${PYTHON_DB_PORT}`;
const PYTHON_DB_IPC_SECRET = crypto.randomBytes(32).toString('hex');
let pythonDbProcess: ChildProcess | null = null;

function startPythonDatabaseEngine(): Promise<void> {
  return new Promise((resolve) => {
    const scriptPath = path.resolve(process.cwd(), 'django_backend', 'python_db_server.py');
    if (!fs.existsSync(scriptPath)) {
      console.warn('[Python DB] Script not found at', scriptPath);
      resolve();
      return;
    }

    const child = spawn('python3', [scriptPath], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PYTHON_DB_HOST: '127.0.0.1',
        PYTHON_DB_PORT: String(PYTHON_DB_PORT),
        PYTHON_DB_IPC_SECRET,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    pythonDbProcess = child;

    child.stdout?.on('data', (chunk) => {
      process.stdout.write(chunk);
    });
    child.stderr?.on('data', (chunk) => {
      process.stderr.write(chunk);
    });
    child.on('exit', (code) => {
      if (code !== 0 && code !== null) {
        console.warn(`[Python DB] exited with code ${code}`);
      }
      pythonDbProcess = null;
    });

    const startedAt = Date.now();
    const pollHealth = async () => {
      try {
        const res = await fetch(`${PYTHON_DB_BASE_URL}/health`, {
          headers: { 'X-Python-DB-Secret': PYTHON_DB_IPC_SECRET },
        });
        if (res.ok) {
          resolve();
          return;
        }
      } catch {
        // Still booting
      }
      if (Date.now() - startedAt > 5000) {
        resolve();
        return;
      }
      setTimeout(pollHealth, 120);
    };
    setTimeout(pollHealth, 80);
  });
}

async function callPythonDb(
  targetPath: string,
  init: { method?: string; body?: unknown } = {}
): Promise<Response> {
  const headers: Record<string, string> = {
    'X-Python-DB-Secret': PYTHON_DB_IPC_SECRET,
  };
  let bodyStr: string | undefined;
  if (init.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    bodyStr = JSON.stringify(init.body);
  }
  return fetch(`${PYTHON_DB_BASE_URL}${targetPath}`, {
    method: init.method || 'GET',
    headers,
    body: bodyStr,
  });
}

process.on('SIGTERM', () => {
  if (pythonDbProcess) pythonDbProcess.kill('SIGTERM');
});
process.on('SIGINT', () => {
  if (pythonDbProcess) pythonDbProcess.kill('SIGINT');
});

// Email Transporter (uses SMTP if configured, structured JSON transport in dev/local)
const transporter = process.env.SMTP_HOST
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth:
        process.env.SMTP_USER && process.env.SMTP_PASS
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined,
    })
  : nodemailer.createTransport({
      jsonTransport: true,
    });

async function dispatchAuthEmail(to: string, subject: string, text: string) {
  try {
    await transporter.sendMail({
      from: process.env.SMTP_FROM || 'no-reply@swanexa.ai',
      to,
      subject,
      text,
    });
  } catch (err) {
    console.warn('[Auth Mail] Delivery skipped/logged:', err);
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '15mb' }));

// Centralized API latency & error telemetry middleware for System Optimisation Centre
app.use('/api', (req, res, next) => {
  const startedAt = performance.now();
  res.on('finish', () => {
    const duration = performance.now() - startedAt;
    recordApiLatency(req.originalUrl || req.path, duration);
    if (res.statusCode >= 500) {
      recordSystemErrorEvent({
        severity: 'ERROR',
        source: 'EXPRESS_API',
        endpoint: req.originalUrl || req.path,
        message: `HTTP ${res.statusCode} on ${req.method} ${req.path}`,
      });
    }
  });
  next();
});

// =========================================================================
// AUTHENTICATION & SESSION ROUTES (Username/Password + Demo + Super Admin)
// =========================================================================

app.get('/api/auth/me', (req, res) => {
  const token = extractBearerToken(req);
  if (!token) return res.status(401).json({ authenticated: false });
  const payload = verifyAuthToken(token);
  if (!payload) return res.status(401).json({ authenticated: false });
  return res.json({ authenticated: true, user: payload });
});

app.post('/api/auth/logout', (req, res) => {
  const token = extractBearerToken(req);
  if (token) revokeAuthToken(token);
  return res.json({ ok: true });
});

app.post('/api/auth/login', (req, res) => {
  const { usernameOrEmail, password, tenantId } = req.body || {};
  const result = authenticateUserWithPassword({ usernameOrEmail, password, tenantId });
  if (!result.ok) {
    return res.status(result.status).json({ ok: false, error: result.error });
  }
  return res.json({ ok: true, token: result.token, user: result.user });
});

app.post('/api/auth/register', (req, res) => {
  const { name, username, email, password, role, tenantId, phone, whatsappPhone, preferredCourseId } = req.body || {};
  const result = registerAccountOnServer({
    name,
    username,
    email,
    password,
    role,
    tenantId,
    phone,
    whatsappPhone,
    preferredCourseId,
  });
  if (!result.ok) {
    return res.status(result.status).json({ ok: false, error: result.error });
  }
  callPythonDb('/v1/users/sync', {
    method: 'POST',
    body: { ...result.user, sendWelcomeNotification: true },
  }).catch(() => undefined);
  return res.json({ ok: true, token: result.token, user: result.user });
});

app.post('/api/auth/check-availability', (req, res) => {
  const { username, email, tenantId } = req.body || {};
  const result = checkAccountAvailabilityOnServer({ username, email, tenantId });
  return res.json({ ok: true, ...result });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.authUser?.sub;
  if (!userId) {
    return res.status(401).json({ ok: false, error: 'Authentication required.' });
  }
  const { currentPassword, newPassword } = req.body || {};
  const result = changePasswordWithVerification({
    userId,
    currentPassword: typeof currentPassword === 'string' ? currentPassword : '',
    newPassword: typeof newPassword === 'string' ? newPassword : '',
  });
  if (!result.ok) {
    return res.status(result.status).json({ ok: false, error: result.error });
  }
  return res.json({ ok: true });
});

app.get('/api/auth/demo-personas', (_req, res) => {
  const list = SYNTHETIC_DEMO_PERSONAS.map(({ demoPasscode: _hidden, ...safe }) => safe);
  return res.json({ personas: list });
});

app.post('/api/auth/demo-login', (req, res) => {
  const { role, tenantId } = req.body || {};
  const result = authenticateDemoPersona(role, tenantId);
  if (!result.ok) {
    return res.status(result.status).json({ ok: false, error: result.error });
  }
  return res.json({ ok: true, token: result.token, user: result.user, isDemo: true });
});

// =========================================================================
// POCKETBASE JS SDK COMPATIBLE COLLECTION AUTH ROUTES (/api/collections/users/*)
// =========================================================================

app.get('/api/collections/users/auth-methods', (_req, res) => {
  return res.json({
    mfa: { enabled: false, duration: 0 },
    otp: { enabled: false, duration: 0 },
    password: { enabled: true, identityFields: ['email', 'username'] },
    oauth2: {
      enabled: true,
      providers: [
        {
          name: 'google',
          displayName: 'Google',
          state: '',
          authUrl: '',
          authURL: '',
          codeVerifier: '',
          codeChallenge: '',
          codeChallengeMethod: 'S256',
        },
      ],
    },
  });
});

app.post('/api/collections/users/records', (req, res) => {
  const body = req.body || {};
  const result = createPocketBaseUserRecord({
    email: typeof body.email === 'string' ? body.email : '',
    username: typeof body.username === 'string' ? body.username : undefined,
    password: typeof body.password === 'string' ? body.password : '',
    passwordConfirm: typeof body.passwordConfirm === 'string' ? body.passwordConfirm : undefined,
    name: typeof body.name === 'string' ? body.name : undefined,
    role: typeof body.role === 'string' ? body.role : undefined,
    tenantId: typeof body.tenantId === 'string' ? body.tenantId : undefined,
    phone: typeof body.phone === 'string' ? body.phone : undefined,
    whatsappPhone: typeof body.whatsappPhone === 'string' ? body.whatsappPhone : undefined,
    preferredCourseId: typeof body.preferredCourseId === 'string' ? body.preferredCourseId : undefined,
  });
  if (!result.ok) {
    return res.status(result.status).json({
      status: result.status,
      message: result.message,
      data: result.data,
    });
  }
  return res.status(200).json(result.record);
});

app.post('/api/collections/users/auth-with-password', (req, res) => {
  const { identity, usernameOrEmail, password, tenantId } = req.body || {};
  const result = authenticateUserWithPassword({
    usernameOrEmail: typeof identity === 'string' ? identity : usernameOrEmail,
    password,
    tenantId,
  });
  if (!result.ok) {
    return res.status(result.status).json({
      status: result.status,
      message: result.error,
      data: {},
    });
  }
  return res.json({
    token: result.token,
    record: toPocketBaseUserRecord(result.user),
  });
});

app.post('/api/collections/users/auth-refresh', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!req.authUser) {
    return res.status(401).json({ status: 401, message: 'Authentication required.', data: {} });
  }
  const refreshed = refreshPocketBaseAuth(req.authUser);
  return res.json({ token: refreshed.token, record: refreshed.record });
});

app.post('/api/collections/users/request-verification', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email : '';
  const result = createVerificationRequest(email);
  if (!result.ok) {
    return res.status(result.status).json({ status: result.status, message: result.message, data: {} });
  }
  if (result.dispatched && result.email && result.token) {
    const appOrigin = process.env.APP_URL || 'http://localhost:3000';
    await dispatchAuthEmail(
      result.email,
      'SWANNEXA AI — Verify Your Email Address',
      `Hello ${result.name},\n\nUse the following verification token in the SWANNEXA AI portal to verify your email address:\n\nVerification Token: ${result.token}\n\nPortal URL: ${appOrigin}\n`
    );
  }
  return res.status(204).end();
});

app.post('/api/collections/users/confirm-verification', (req, res) => {
  const token = typeof req.body?.token === 'string' ? req.body.token : '';
  const result = confirmVerificationToken(token);
  if (!result.ok) {
    return res.status(result.status).json({ status: result.status, message: result.message, data: {} });
  }
  return res.status(204).end();
});

app.post('/api/collections/users/request-password-reset', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email : '';
  const result = createPasswordResetRequest(email);
  if (!result.ok) {
    return res.status(result.status).json({ status: result.status, message: result.message, data: {} });
  }
  if (result.dispatched && result.email && result.token) {
    const appOrigin = process.env.APP_URL || 'http://localhost:3000';
    await dispatchAuthEmail(
      result.email,
      'SWANNEXA AI — Password Reset Instructions',
      `Hello ${result.name},\n\nUse the following password reset token in the SWANNEXA AI sign-in dialog to reset your password:\n\nReset Token: ${result.token}\n\nPortal URL: ${appOrigin}\n`
    );
  }
  return res.status(204).end();
});

app.post('/api/collections/users/confirm-password-reset', (req, res) => {
  const { token, password, passwordConfirm } = req.body || {};
  const result = confirmPasswordResetToken({
    token: typeof token === 'string' ? token : '',
    password: typeof password === 'string' ? password : '',
    passwordConfirm: typeof passwordConfirm === 'string' ? passwordConfirm : '',
  });
  if (!result.ok) {
    return res.status(result.status).json({ status: result.status, message: result.message, data: {} });
  }
  return res.status(204).end();
});

app.post('/api/collections/users/request-email-change', requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.authUser?.sub;
  if (!userId) {
    return res.status(401).json({ status: 401, message: 'Authentication required.', data: {} });
  }
  const newEmail = typeof req.body?.newEmail === 'string' ? req.body.newEmail : '';
  const result = createEmailChangeRequest(userId, newEmail);
  if (!result.ok) {
    return res.status(result.status).json({ status: result.status, message: result.message, data: {} });
  }
  await dispatchAuthEmail(
    result.email,
    'SWANNEXA AI — Confirm Email Change',
    `Hello ${result.name},\n\nConfirm changing your SWANNEXA AI account email from ${result.previousEmail} to ${result.email} using this confirmation token:\n\nEmail Change Token: ${result.token}\n`
  );
  return res.status(204).end();
});

app.post('/api/collections/users/confirm-email-change', (req, res) => {
  const { token, password } = req.body || {};
  const result = confirmEmailChangeToken({
    token: typeof token === 'string' ? token : '',
    password: typeof password === 'string' ? password : '',
  });
  if (!result.ok) {
    return res.status(result.status).json({ status: result.status, message: result.message, data: {} });
  }
  return res.status(204).end();
});

// =========================================================================
// SWANNEXA AI — EARLY ACCESS PORTAL & ISOLATED DEMO WORKSPACE API
// =========================================================================

app.get('/api/early-access/public', (_req, res) => {
  return res.json({ ok: true, ...getPublicEarlyAccessOverview() });
});

app.post('/api/early-access/sessions/start', (req, res) => {
  try {
    const { track, role, tenantId, entrySource } = req.body || {};
    const resolvedTrack = track === 'ACADEMY' ? 'ACADEMY' : 'COLLEGE';
    const defaultTenant = resolvedTrack === 'ACADEMY' ? 'ten-early-academy' : 'ten-early-college';
    const safeTenant = SANDBOX_TENANT_SET.has(String(tenantId || '')) ? String(tenantId) : defaultTenant;
    const defaultRole = resolvedTrack === 'ACADEMY' ? 'MD' : 'PRINCIPAL';
    const targetRole = String(role || defaultRole).toUpperCase();

    const session = startEarlyAccessSession({
      track: resolvedTrack,
      role: targetRole,
      tenantId: safeTenant,
      entrySource: entrySource || 'early-access-hub',
    });

    const authRes = authenticateDemoPersona(targetRole, safeTenant);
    if (!authRes.ok) {
      return res.status(authRes.status).json({ ok: false, error: authRes.error });
    }

    return res.json({
      ok: true,
      session,
      token: authRes.token,
      user: authRes.user,
      isDemo: true,
      isEarlyAccess: true,
    });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to start Early Access session.' });
  }
});

app.post('/api/early-access/sessions/:id/event', (req, res) => {
  const updated = recordEarlyAccessUsageEvent(req.params.id, req.body || {});
  if (!updated) {
    return res.status(404).json({ ok: false, error: 'Early Access session not found.' });
  }
  return res.json({ ok: true, session: updated });
});

app.post('/api/early-access/workspace/reset', (req, res) => {
  try {
    const requestedTenant = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    if (requestedTenant && !SANDBOX_TENANT_SET.has(requestedTenant)) {
      return res.status(403).json({
        ok: false,
        error: 'Forbidden: Only isolated Demo and Early Access sandboxes may be reset.',
      });
    }
    resetDemoTimetableWorkspace(requestedTenant || undefined);
    resetSandboxFeesWorkspace(requestedTenant || undefined);
    resetDemoErpWorkspace(requestedTenant || undefined);
    resetDemoFacultyOsWorkspace(requestedTenant || undefined);
    return res.json({
      ok: true,
      resetTenantId: requestedTenant || 'ALL_SANDBOXES',
      resetAt: new Date().toISOString(),
    });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to reset sandbox workspace.' });
  }
});

app.post('/api/early-access/feedback', (req, res) => {
  try {
    const feedback = submitEarlyAccessFeedback(req.body || {});
    return res.json({ ok: true, feedback });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to submit feedback.' });
  }
});

app.post('/api/early-access/feature-requests', (req, res) => {
  try {
    const featureRequest = submitFeatureRequest(req.body || {});
    return res.json({ ok: true, featureRequest });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to submit feature request.' });
  }
});

app.post('/api/early-access/feature-requests/:id/upvote', (req, res) => {
  const updated = upvoteFeatureRequest(req.params.id);
  if (!updated) {
    return res.status(404).json({ ok: false, error: 'Feature request not found.' });
  }
  return res.json({ ok: true, featureRequest: updated });
});

app.get('/api/early-access/admin/overview', requireSuperAdmin, (_req, res) => {
  return res.json({ ok: true, ...getEarlyAccessAdminOverview() });
});

app.patch('/api/early-access/admin/feature-requests/:id', requireSuperAdmin, (req, res) => {
  const updated = updateFeatureRequestAdmin(req.params.id, req.body || {});
  if (!updated) {
    return res.status(404).json({ ok: false, error: 'Feature request not found.' });
  }
  return res.json({ ok: true, featureRequest: updated });
});

app.get('/api/auth/superadmin/status', (_req, res) => {
  return res.json(isSuperAdminConfigured());
});

app.post('/api/auth/superadmin/setup', (req, res) => {
  const { username, password } = req.body || {};
  const result = setupSuperAdminPassphrase({ username, password });
  if (!result.ok) {
    return res.status(result.status).json({ ok: false, error: result.error });
  }
  return res.json({ ok: true, token: result.token, user: result.user });
});

app.post('/api/auth/superadmin/login', (req, res) => {
  const { username, password } = req.body || {};
  const result = authenticateSuperAdmin({ username, password });
  if (!result.ok) {
    return res.status(result.status).json({
      ok: false,
      error: result.error,
      requiresSetup: (result as any).requiresSetup || false,
    });
  }
  return res.json({ ok: true, token: result.token, user: result.user });
});

// =========================================================================
// PYTHON SQLITE BACKEND DATABASE API BRIDGE (/api/pydb/*)
// =========================================================================

const ADMIN_ROLES_PYDB = new Set([
  'SUPER_ADMIN',
  'MD',
  'PRINCIPAL',
  'ADMIN',
  'ACADEMIC_ADMIN',
  'EXAM_CONTROLLER',
  'COURSE_DIRECTOR',
  'HOD',
  'INSTRUCTOR',
  'TRAINER',
  'REVIEWER',
  'FINANCE',
  'EVENT_COORDINATOR',
]);

const PUBLIC_READ_COLLECTIONS = new Set([
  'blogs',
  'reviews',
  'exam_announcements',
  'courses',
  'library_posts',
  'site_settings',
]);

app.get('/api/pydb/health', async (_req, res) => {
  try {
    const pyRes = await callPythonDb('/health');
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  } catch (err: any) {
    return res.status(503).json({ ok: false, error: err?.message || 'Python database unavailable.' });
  }
});

app.get('/api/pydb/files/raw', async (req, res) => {
  const storagePath = typeof req.query.path === 'string' ? req.query.path : '';
  if (!storagePath || storagePath.includes('..') || storagePath.startsWith('/')) {
    return res.status(400).json({ ok: false, error: 'Invalid file path.' });
  }
  try {
    const pyRes = await callPythonDb(`/files/raw?path=${encodeURIComponent(storagePath)}`);
    if (!pyRes.ok) {
      return res.status(pyRes.status).json({ ok: false, error: 'File not found.' });
    }
    const contentType = pyRes.headers.get('content-type') || 'application/octet-stream';
    const buf = Buffer.from(await pyRes.arrayBuffer());
    res.setHeader('Content-Type', contentType);
    return res.send(buf);
  } catch (err: any) {
    return res.status(502).json({ ok: false, error: err?.message || 'Unable to read file.' });
  }
});

app.post('/api/pydb/files/upload', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { storagePath, contentType, dataBase64 } = req.body || {};
  if (
    typeof storagePath !== 'string' ||
    !storagePath ||
    storagePath.includes('..') ||
    storagePath.startsWith('/') ||
    typeof dataBase64 !== 'string' ||
    !dataBase64
  ) {
    return res.status(400).json({ ok: false, error: 'Valid storagePath and base64 payload required.' });
  }
  try {
    const pyRes = await callPythonDb('/files/upload', {
      method: 'POST',
      body: {
        storagePath,
        contentType: typeof contentType === 'string' ? contentType : 'application/octet-stream',
        dataBase64,
        uploadedBy: req.authUser?.sub || '',
      },
    });
    const data = await pyRes.json();
    if (!pyRes.ok) return res.status(pyRes.status).json(data);
    return res.status(201).json({
      ok: true,
      storagePath,
      url: `/api/pydb/files/raw?path=${encodeURIComponent(storagePath)}`,
      sizeBytes: data.sizeBytes,
    });
  } catch (err: any) {
    return res.status(502).json({ ok: false, error: err?.message || 'Upload failed.' });
  }
});

app.delete('/api/pydb/files/raw', requireAuth, async (req: AuthenticatedRequest, res) => {
  const storagePath = typeof req.query.path === 'string' ? req.query.path : '';
  if (!storagePath || storagePath.includes('..') || storagePath.startsWith('/')) {
    return res.status(400).json({ ok: false, error: 'Invalid storage path.' });
  }
  try {
    const pyRes = await callPythonDb(`/files/raw?path=${encodeURIComponent(storagePath)}`, { method: 'DELETE' });
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  } catch (err: any) {
    return res.status(502).json({ ok: false, error: err?.message || 'Delete failed.' });
  }
});

app.get('/api/pydb/collections/:collection', async (req, res) => {
  const collection = req.params.collection;
  const token = extractBearerToken(req);
  const authUser = token ? verifyAuthToken(token) : null;

  if (!authUser) {
    if (!PUBLIC_READ_COLLECTIONS.has(collection)) {
      return res.status(401).json({ ok: false, error: 'Authentication required for private collections.' });
    }
  }

  const params = new URLSearchParams();
  for (const key of ['status', 'userId', 'tenantId', 'active', 'approvalStatus']) {
    if (typeof req.query[key] === 'string') {
      params.set(key, req.query[key] as string);
    }
  }
  if (!authUser && collection === 'blogs') params.set('status', 'PUBLISHED');
  if (!authUser && collection === 'reviews') params.set('status', 'PUBLISHED');
  if (!authUser && collection === 'exam_announcements') {
    params.set('active', 'true');
    params.set('approvalStatus', 'OFFICIAL');
  }
  if (authUser && !ADMIN_ROLES_PYDB.has(authUser.role) && ['registrations', 'exam_submissions', 'notifications'].includes(collection)) {
    params.set('userId', authUser.sub);
  }

  try {
    const qs = params.toString();
    const pyRes = await callPythonDb(`/collections/${encodeURIComponent(collection)}${qs ? `?${qs}` : ''}`);
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  } catch (err: any) {
    return res.status(502).json({ ok: false, error: err?.message || 'Python database query error.' });
  }
});

app.get('/api/pydb/collections/:collection/:docId', async (req, res) => {
  const { collection, docId } = req.params;
  const token = extractBearerToken(req);
  const authUser = token ? verifyAuthToken(token) : null;

  const isPublicDoc =
    (collection === 'site_settings' && docId === 'front_page') ||
    PUBLIC_READ_COLLECTIONS.has(collection);
  if (!authUser && !isPublicDoc) {
    return res.status(401).json({ ok: false, error: 'Authentication required.' });
  }
  if (authUser && collection === 'users' && !ADMIN_ROLES_PYDB.has(authUser.role) && docId !== authUser.sub) {
    return res.status(403).json({ ok: false, error: 'Forbidden: Cannot inspect another user profile.' });
  }

  try {
    const pyRes = await callPythonDb(
      `/collections/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`
    );
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  } catch (err: any) {
    return res.status(502).json({ ok: false, error: err?.message || 'Python database read error.' });
  }
});

app.post('/api/pydb/collections/:collection', requireAuth, async (req: AuthenticatedRequest, res) => {
  const collection = req.params.collection;
  const body = { ...(req.body || {}) };
  if (req.authUser && !body.userId && collection !== 'users') {
    body.userId = req.authUser.sub;
  }
  if (req.authUser && !body.tenantId) {
    body.tenantId = req.authUser.tenantId;
  }
  try {
    const pyRes = await callPythonDb(`/collections/${encodeURIComponent(collection)}`, {
      method: 'POST',
      body,
    });
    const data = await pyRes.json();

    if (pyRes.ok && collection === 'registrations') {
      await callPythonDb('/audit', {
        method: 'POST',
        body: {
          event: 'STUDENT_REGISTRATION_RECORDED',
          actorId: req.authUser?.sub || 'SYSTEM',
          tenantId: body.tenantId || '',
          details: { registrationId: data.id, courseId: body.courseId, studentEmail: body.studentEmail },
        },
      }).catch(() => undefined);
    }

    return res.status(pyRes.status).json(data);
  } catch (err: any) {
    return res.status(502).json({ ok: false, error: err?.message || 'Python database insert error.' });
  }
});

app.put('/api/pydb/collections/:collection/:docId', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { collection, docId } = req.params;
  const user = req.authUser!;
  if (collection === 'users' && !ADMIN_ROLES_PYDB.has(user.role) && docId !== user.sub) {
    return res.status(403).json({ ok: false, error: 'Forbidden: Cannot overwrite another user record.' });
  }
  const body = { ...(req.body || {}) };
  if (collection === 'users' && !ADMIN_ROLES_PYDB.has(user.role)) {
    delete body.role;
  }
  if (!body.tenantId) body.tenantId = user.tenantId;

  try {
    const pyRes = await callPythonDb(
      `/collections/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`,
      { method: 'PUT', body }
    );
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  } catch (err: any) {
    return res.status(502).json({ ok: false, error: err?.message || 'Python database write error.' });
  }
});

app.patch('/api/pydb/collections/:collection/:docId', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { collection, docId } = req.params;
  const user = req.authUser!;
  if (collection === 'users' && !ADMIN_ROLES_PYDB.has(user.role) && docId !== user.sub) {
    return res.status(403).json({ ok: false, error: 'Forbidden: Cannot update another user record.' });
  }
  const body = { ...(req.body || {}) };
  if (collection === 'users' && !ADMIN_ROLES_PYDB.has(user.role)) {
    delete body.role;
  }

  try {
    const pyRes = await callPythonDb(
      `/collections/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`,
      { method: 'PATCH', body }
    );
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  } catch (err: any) {
    return res.status(502).json({ ok: false, error: err?.message || 'Python database update error.' });
  }
});

app.delete('/api/pydb/collections/:collection/:docId', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { collection, docId } = req.params;
  const user = req.authUser!;
  if (!ADMIN_ROLES_PYDB.has(user.role)) {
    return res.status(403).json({ ok: false, error: 'Admin or faculty authorization required to delete records.' });
  }
  try {
    const pyRes = await callPythonDb(
      `/collections/${encodeURIComponent(collection)}/${encodeURIComponent(docId)}`,
      { method: 'DELETE' }
    );
    const data = await pyRes.json();
    return res.status(pyRes.status).json(data);
  } catch (err: any) {
    return res.status(502).json({ ok: false, error: err?.message || 'Python database delete error.' });
  }
});

// =========================================================================
// MULTIMODAL CHATGPT ASTRA STUDENT SUPPORT ROUTE (@google/genai)
// =========================================================================

app.post('/api/ai/chat', async (req, res) => {
  try {
    const { messages, userRole, courseContext, institutionName, imageDataUrl, imageUrl } = req.body || {};

    const gatewayBase = (process.env.NEON_AI_GATEWAY_BASE_URL || '').trim().replace(/\/+$/, '');
    const gatewayToken = (process.env.NEON_AI_GATEWAY_TOKEN || '').trim();
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();

    if (!apiKey && (!gatewayBase || !gatewayToken)) {
      return res.status(500).json({
        error: 'Neither GEMINI_API_KEY nor NEON_AI_GATEWAY_TOKEN is configured on the server.'
      });
    }

    const useGateway = Boolean(gatewayBase && gatewayToken && !apiKey);
    const ai = new GoogleGenAI({
      apiKey: useGateway ? gatewayToken : apiKey,
      httpOptions: {
        ...(useGateway ? { baseUrl: `${gatewayBase}/gemini` } : {}),
        headers: {
          ...(useGateway ? { Authorization: `Bearer ${gatewayToken}` } : {}),
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const campusLabel = institutionName || 'Swanaya Media Academy';
    const systemInstruction = `You are ChatGPT Astra (Student & Academic Support Assistant) inside SWANNEXA AI by Swanaya Media Enterprises, serving ${campusLabel}.

Capabilities & Tone:
- Provide accurate, step-by-step academic tutoring for homework diagrams, coding bugs, exam preparation, syllabus concepts, and assignment planning.
- If an image is attached, inspect visual details carefully and explain clearly.
- Keep explanations concise, encouraging, and structured for learners.
- Active Context: Institution = ${campusLabel}, Role = ${userRole || 'STUDENT'}, Track = ${courseContext || 'Higher Education & Media Science'}.
`;

    // Format chat history cleanly
    const safeMessages = Array.isArray(messages) ? messages.slice(-20) : [];
    const contents: any[] = safeMessages.map((m: any) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content || '') }],
    }));

    // Handle multimodal image input for the latest user turn (base64 data URL or SSRF-safe HTTPS image URL)
    let inlinePart: { inlineData: { mimeType: string; data: string } } | null = null;

    if (typeof imageDataUrl === 'string' && imageDataUrl.startsWith('data:image/')) {
      const match = imageDataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        return res.status(400).json({ error: 'Unsupported inline image format. Please use PNG, JPEG, or WebP.' });
      }
      if (match[2].length > 5_500_000) {
        return res.status(400).json({ error: 'Attached image exceeds 4MB limit.' });
      }
      inlinePart = {
        inlineData: {
          mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
          data: match[2],
        },
      };
    } else if (typeof imageUrl === 'string' && imageUrl.trim()) {
      const cleanUrl = imageUrl.trim();
      if (!isSafePublicImageUrl(cleanUrl)) {
        return res.status(400).json({ error: 'Image URL must be a valid public https:// image address.' });
      }
      const imgRes = await fetch(cleanUrl, { redirect: 'error' });
      if (!imgRes.ok) {
        return res.status(400).json({ error: `Could not fetch attached image (${imgRes.status}).` });
      }
      const cType = (imgRes.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
      if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(cType)) {
        return res.status(400).json({ error: 'Referenced URL does not return a supported image format.' });
      }
      const buf = Buffer.from(await imgRes.arrayBuffer());
      if (buf.byteLength > 4 * 1024 * 1024) {
        return res.status(400).json({ error: 'Remote image exceeds 4MB size limit.' });
      }
      inlinePart = {
        inlineData: {
          mimeType: cType,
          data: buf.toString('base64'),
        },
      };
    }

    if (inlinePart && contents.length > 0) {
      const lastIdx = contents.length - 1;
      contents[lastIdx].parts.push(inlinePart);
    }

    const candidateModels = useGateway
      ? ['gemini-3-flash', 'gemini-2.5-flash']
      : ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
    let response: any = null;
    let activeModel = candidateModels[0];
    let lastError: any = null;

    for (const modelName of candidateModels) {
      try {
        activeModel = modelName;
        response = await ai.models.generateContent({
          model: modelName,
          contents,
          config: {
            systemInstruction,
          },
        });
        break;
      } catch (err: any) {
        lastError = err;
        const status = Number(err?.status || err?.code || 0);
        const msg = String(err?.message || '');
        const isTransient = status === 503 || status === 429 || msg.includes('503') || msg.includes('UNAVAILABLE');
        if (!isTransient) {
          throw err;
        }
      }
    }

    if (!response) {
      throw lastError || new Error('AI service is temporarily busy. Please retry in a moment.');
    }

    const replyText = response.text || "I'm ChatGPT Astra, ready to assist with your studies, diagrams, assignments, or exam prep. How can I help?";
    return res.json({
      reply: replyText,
      engine: `ChatGPT Astra Multimodal Support (${activeModel})`,
    });
  } catch (error: any) {
    console.error('Error in /api/ai/chat:', error);
    const status = Number(error?.status || error?.code || 500);
    return res.status(status >= 400 && status < 600 ? status : 500).json({
      error: error?.message || 'Failed to generate AI response. Please try again.'
    });
  }
});

// =========================================================================
// SWANNEXA AI MULTI-TENANT SAAS ROUTES
// =========================================================================

app.get('/api/saas/tenants/public', (_req, res) => {
  return res.json({ tenants: getPublicTenants() });
});

app.get('/api/saas/super-admin/overview', requireSuperAdmin, (_req, res) => {
  return res.json(getSuperAdminOverview());
});

app.get('/api/saas/super-admin/audit-logs', requireSuperAdmin, (req, res) => {
  const tenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId : undefined;
  return res.json({ auditLogs: getServerAuditLogs(tenantId) });
});

app.get('/api/saas/super-admin/backup', requireSuperAdmin, (req: AuthenticatedRequest, res) => {
  appendServerAuditLog({
    actorId: req.authUser?.sub || 'SUPER_ADMIN',
    actorName: req.authUser?.name || 'Super Admin',
    actorRole: 'SUPER_ADMIN',
    tenantId: 'global',
    action: 'DATABASE_BACKUP_EXPORT',
    details: 'Exported full multi-tenant store backup snapshot.',
  });
  return res.json(exportSaasDatabaseBackup());
});

app.post('/api/saas/trial-request', async (req, res) => {
  try {
    const {
      institutionName,
      officialEmail,
      contactPerson,
      phone,
      institutionType,
      packageType,
      city,
      notes,
    } = req.body || {};

    if (!institutionName || !officialEmail || !contactPerson || !phone || !institutionType || !packageType) {
      return res.status(400).json({
        success: false,
        error: 'Please fill in all required institution and contact details.',
      });
    }

    const request = await createTrialRequest(transporter, {
      institutionName,
      officialEmail,
      contactPerson,
      phone,
      institutionType,
      packageType,
      city,
      notes,
    });

    appendServerAuditLog({
      actorId: officialEmail,
      actorName: contactPerson,
      actorRole: 'PROSPECT_INSTITUTION',
      tenantId: 'global',
      action: 'TRIAL_REQUEST_SUBMITTED',
      details: `${institutionName} (${packageType}) requested a trial`,
    });

    return res.json({ success: true, request });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Unable to submit trial request.' });
  }
});

app.post('/api/saas/quote-enquiry', async (req, res) => {
  try {
    const {
      institutionName,
      contactPerson,
      officialEmail,
      phone,
      existingWebsiteUrl,
      studentCount,
      requiredServices,
      customRequirements,
      preferredTimeline,
    } = req.body || {};

    if (!institutionName || !contactPerson || !officialEmail || !phone || !studentCount) {
      return res.status(400).json({
        success: false,
        error: 'Please fill in institution name, contact person, official email, phone, and student strength.',
      });
    }

    const enquiry = await createQuoteEnquiry(transporter, {
      institutionName,
      contactPerson,
      officialEmail,
      phone,
      existingWebsiteUrl,
      studentCount,
      requiredServices: Array.isArray(requiredServices) ? requiredServices : [],
      customRequirements: customRequirements || '',
      preferredTimeline: preferredTimeline || 'Flexible',
    });

    appendServerAuditLog({
      actorId: officialEmail,
      actorName: contactPerson,
      actorRole: 'PROSPECT_INSTITUTION',
      tenantId: 'global',
      action: 'QUOTE_ENQUIRY_SUBMITTED',
      details: `${institutionName} (${studentCount})`,
    });

    return res.json({ success: true, enquiry });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Unable to submit quote enquiry.' });
  }
});

app.post('/api/saas/contact', async (req, res) => {
  try {
    const { name, email, institution, message } = req.body || {};
    if (!name || !email || !message) {
      return res.status(400).json({ success: false, error: 'Name, email, and message are required.' });
    }
    const emailLog = await logContactMessage(transporter, { name, email, institution, message });
    return res.json({ success: true, emailLog });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Unable to send contact message.' });
  }
});

app.post('/api/saas/super-admin/trials/:id/approve', requireSuperAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const { trialDays, reviewedBy, remarks } = req.body || {};
    const result = await approveTrialRequest(transporter, req.params.id, {
      trialDays,
      reviewedBy: reviewedBy || req.authUser?.name || 'SWANNEXA Super Admin',
      remarks,
    });
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'SUPER_ADMIN',
      actorName: req.authUser?.name || 'Super Admin',
      actorRole: 'SUPER_ADMIN',
      tenantId: result.tenant.id,
      action: 'TRIAL_APPROVED',
      details: `Approved trial for ${result.tenant.institutionName} (${result.tenant.institutionCode})`,
    });
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Approval failed.' });
  }
});

app.post('/api/saas/super-admin/trials/:id/reject', requireSuperAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const { remarks, reviewedBy } = req.body || {};
    const request = await rejectTrialRequest(
      transporter,
      req.params.id,
      remarks,
      reviewedBy || req.authUser?.name || 'SWANNEXA Super Admin'
    );
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'SUPER_ADMIN',
      actorName: req.authUser?.name || 'Super Admin',
      actorRole: 'SUPER_ADMIN',
      tenantId: 'global',
      action: 'TRIAL_REJECTED',
      details: `Rejected trial request ${req.params.id}`,
    });
    return res.json({ success: true, request });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Rejection failed.' });
  }
});

app.post('/api/saas/super-admin/tenants', requireSuperAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const tenant = await createTenantDirectly(transporter, req.body);
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'SUPER_ADMIN',
      actorName: req.authUser?.name || 'Super Admin',
      actorRole: 'SUPER_ADMIN',
      tenantId: tenant.id,
      action: 'TENANT_PROVISIONED',
      details: `Provisioned tenant ${tenant.institutionName} (${tenant.institutionCode})`,
    });
    return res.json({ success: true, tenant });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to create institution tenant.' });
  }
});

app.patch('/api/saas/super-admin/tenants/:id', requireSuperAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const tenant = await updateTenantRecord(transporter, req.params.id, req.body || {});
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'SUPER_ADMIN',
      actorName: req.authUser?.name || 'Super Admin',
      actorRole: 'SUPER_ADMIN',
      tenantId: tenant.id,
      action: 'TENANT_UPDATED',
      details: `Updated status=${tenant.status}, plan=${tenant.subscriptionPlan}`,
    });
    return res.json({ success: true, tenant });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to update institution tenant.' });
  }
});

app.patch('/api/saas/super-admin/quotes/:id', requireSuperAdmin, async (req: AuthenticatedRequest, res) => {
  try {
    const enquiry = await updateQuoteEnquiry(transporter, req.params.id, req.body || {});
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'SUPER_ADMIN',
      actorName: req.authUser?.name || 'Super Admin',
      actorRole: 'SUPER_ADMIN',
      tenantId: 'global',
      action: 'QUOTE_UPDATED',
      details: `Quote ${enquiry.id} -> ${enquiry.status}`,
    });
    return res.json({ success: true, enquiry });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Failed to update quote enquiry.' });
  }
});

app.post('/api/saas/auth/institution-login', (req, res) => {
  const { tenantId, institutionCode } = req.body || {};
  const result = authenticateTenantCode({ tenantId, institutionCode });
  if (!result.ok) {
    return res.status(403).json(result);
  }
  return res.json({ ok: true, tenant: result.tenant });
});

app.post('/api/saas/institution-register', async (req, res) => {
  try {
    const {
      educationType,
      institutionName,
      institutionType,
      logoUrl,
      address,
      officialEmail,
      contactNumber,
      websiteUrl,
      city,
      adminName,
      adminEmail,
      adminUsername,
      adminPassword,
      activatedModules,
      moduleConfig,
      addon3dNavigation,
      addonVirtualTourVideo,
      campusNavActivated,
      campusNavSummary,
    } = req.body || {};

    if (!institutionName || !officialEmail || !contactNumber || !adminName || !adminEmail || !adminUsername || !adminPassword) {
      return res.status(400).json({
        ok: false,
        error: 'Please fill in all required institution and administrator details.',
      });
    }

    // 1. Provision the tenant record
    const tenant = await registerInstitutionOnboarding(transporter, {
      educationType: educationType === 'ACADEMY' ? 'ACADEMY' : 'COLLEGE',
      institutionName,
      institutionType: institutionType || (educationType === 'ACADEMY' ? 'MEDIA_ACADEMY' : 'COLLEGE'),
      logoUrl,
      address,
      officialEmail,
      contactNumber,
      websiteUrl,
      city,
      adminName,
      adminEmail,
      adminUsername,
      adminPassword,
      activatedModules,
      moduleConfig,
      addon3dNavigation: Boolean(addon3dNavigation),
      addonVirtualTourVideo: Boolean(addonVirtualTourVideo),
      campusNavActivated: campusNavActivated !== false,
      campusNavSummary,
    });

    // 2. Register the leadership account
    const leaderRole: ServerUserRole = educationType === 'ACADEMY' ? 'MD' : 'PRINCIPAL';
    const leaderAccount = registerAccountOnServer({
      name: adminName,
      username: adminUsername,
      email: adminEmail,
      password: adminPassword,
      role: leaderRole,
      tenantId: tenant.id,
      phone: contactNumber,
      allowInstitutionLeadership: true,
    });

    if (!leaderAccount.ok) {
      return res.status(leaderAccount.status).json({
        ok: false,
        error: leaderAccount.error,
      });
    }

    appendServerAuditLog({
      actorId: leaderAccount.user.id,
      actorName: leaderAccount.user.name,
      actorRole: leaderRole,
      tenantId: tenant.id,
      action: 'INSTITUTION_REGISTERED',
      details: `Registered ${tenant.educationType} (${tenant.institutionName}) with ${tenant.activatedModules?.length || 16} active modules.`,
    });

    return res.json({
      ok: true,
      tenant,
      user: leaderAccount.user,
      token: leaderAccount.token,
    });
  } catch (err: any) {
    return res.status(500).json({ ok: false, error: err?.message || 'Institution registration failed.' });
  }
});

app.patch('/api/saas/tenants/:id/modules', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    const isLeadership = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN'].includes(role);
    if (!isLeadership) {
      return res.status(403).json({ ok: false, error: 'Only institution leadership or administrators can configure modules.' });
    }

    const { activatedModules, moduleConfig } = req.body || {};
    const updated = await updateTenantModules(req.params.id, activatedModules, moduleConfig);

    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || 'Administrator',
      actorRole: role,
      tenantId: req.params.id,
      action: 'MODULE_ACTIVATION_UPDATED',
      details: `Configured ${updated.activatedModules?.length || 0} active modules for ${updated.institutionName}.`,
    });

    return res.json({ ok: true, tenant: updated });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Failed to update module configuration.' });
  }
});

app.get('/api/saas/tenants/:id', (req, res) => {
  const result = authenticateTenantCode({ tenantId: req.params.id });
  if (!result.ok) {
    return res.status(404).json(result);
  }
  return res.json({ ok: true, tenant: result.tenant });
});

app.patch('/api/saas/tenants/:id/campus-config', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    const allowed = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'ACADEMIC_ADMIN', 'EXAM_CONTROLLER'].includes(role);
    if (!allowed) {
      return res.status(403).json({ ok: false, error: 'Leadership or Exam Controller role required to configure campus navigation.' });
    }
    if (
      role !== 'SUPER_ADMIN' &&
      !req.authUser?.isDemo &&
      req.authUser?.tenantId &&
      req.authUser.tenantId !== req.params.id
    ) {
      return res.status(403).json({ ok: false, error: 'Cross-institution campus configuration updates are blocked.' });
    }
    const updated = await updateTenantCampusConfig(req.params.id, req.body || {});
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || 'Administrator',
      actorRole: role,
      tenantId: req.params.id,
      action: 'CAMPUS_NAV_CONFIG_UPDATED',
      details: `addon3d=${Boolean(updated.addon3dNavigation)}, status=${updated.addon3dModelingStatus}`,
    });
    return res.json({ ok: true, tenant: updated });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to update campus configuration.' });
  }
});

// =========================================================================
// SWANNEXA AI — COURSE + TIMETABLE MANAGEMENT SYSTEM API
// =========================================================================

const TIMETABLE_EDITOR_ROLES = new Set([
  'SUPER_ADMIN',
  'MD',
  'PRINCIPAL',
  'HOD',
  'COURSE_DIRECTOR',
  'TUTOR',
  'ADMIN',
  'ACADEMIC_ADMIN',
  'INSTRUCTOR',
  'TRAINER',
]);

app.get('/api/course-timetable/workspace', (req, res) => {
  const institutionId = typeof req.query.institutionId === 'string' ? req.query.institutionId.trim() : undefined;
  const environment = typeof req.query.environment === 'string' ? req.query.environment.trim() : undefined;
  const educationType = typeof req.query.educationType === 'string' ? req.query.educationType : undefined;

  const isSandboxId = Boolean(institutionId && SANDBOX_TENANT_SET.has(institutionId));
  const isDemoQuery = isSandboxId || (environment === 'DEMO' && !institutionId);

  const token = extractBearerToken(req);
  const verified = token ? verifyAuthToken(token) : null;

  if (!isDemoQuery) {
    if (!verified || verified.isDemo) {
      return res.status(401).json({ error: 'Production authentication required to access real institutional schedules.' });
    }
  }

  const scopedInstitutionId = verified?.isDemo
    ? SANDBOX_TENANT_SET.has(institutionId || '')
      ? institutionId
      : verified.tenantId || 'ten-demo-sandbox'
    : institutionId;

  const data = getWorkspaceData({
    institutionId: scopedInstitutionId,
    environment: isDemoQuery || verified?.isDemo ? 'DEMO' : environment,
    educationType,
  });
  return res.json(data);
});

function resolveTimetableMutationScope(
  authUser: AuthenticatedRequest['authUser'],
  requestedInstitution?: string,
  requestedEnvironment?: string
): { institutionId: string; environment: 'DEMO' | 'PRODUCTION' } {
  const cleanInst = (requestedInstitution || '').trim();
  if (authUser?.isDemo) {
    return {
      environment: 'DEMO',
      institutionId: SANDBOX_TENANT_SET.has(cleanInst)
        ? cleanInst
        : SANDBOX_TENANT_SET.has(authUser.tenantId || '')
        ? authUser.tenantId
        : 'ten-demo-sandbox',
    };
  }
  const resolvedEnv: 'DEMO' | 'PRODUCTION' =
    SANDBOX_TENANT_SET.has(cleanInst) || requestedEnvironment === 'DEMO' ? 'DEMO' : 'PRODUCTION';
  return {
    environment: resolvedEnv,
    institutionId: cleanInst || authUser?.tenantId || 'ten-swanaya-academy',
  };
}

app.post('/api/course-timetable/entries/validate', requireAuth, (req: AuthenticatedRequest, res) => {
  const { institutionId, environment, candidate } = req.body || {};
  const scope = resolveTimetableMutationScope(req.authUser, institutionId, environment);
  const result = validateCandidateAction({ ...scope, candidate: candidate || {} });
  return res.json(result);
});

app.post('/api/course-timetable/entries', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  const { institutionId, environment, entry } = req.body || {};
  const scope = resolveTimetableMutationScope(req.authUser, institutionId, environment);
  const isDemoUnlocked = scope.environment === 'DEMO' && Boolean(req.authUser?.isDemo);
  if (!isDemoUnlocked && !TIMETABLE_EDITOR_ROLES.has(role)) {
    return res.status(403).json({ error: 'Students and Parents have read-only access to timetables.' });
  }
  const result = createTimetableEntryServer({
    ...scope,
    actor: {
      id: req.authUser?.sub || 'USR',
      name: req.authUser?.name || 'Academic Staff',
      role,
    },
    payload: entry || {},
  });

  if (!result.ok) {
    return res.status(result.status).json(result);
  }
  appendServerAuditLog({
    actorId: req.authUser?.sub || 'USR',
    actorName: req.authUser?.name || 'Academic Staff',
    actorRole: role,
    tenantId: result.entry.institution_id,
    action: 'TIMETABLE_ENTRY_CREATED',
    details: `${result.entry.education_type} ${result.entry.weekday} ${result.entry.start_time}-${result.entry.end_time}`,
  });
  return res.json(result);
});

app.patch('/api/course-timetable/entries/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  const { institutionId, environment, updates } = req.body || {};
  const scope = resolveTimetableMutationScope(req.authUser, institutionId, environment);
  const isDemoUnlocked = scope.environment === 'DEMO' && Boolean(req.authUser?.isDemo);
  if (!isDemoUnlocked && !TIMETABLE_EDITOR_ROLES.has(role)) {
    return res.status(403).json({ error: 'Forbidden: Only faculty, trainers, HODs, and admins can modify schedules.' });
  }
  const result = updateTimetableEntryServer({
    entryId: req.params.id,
    ...scope,
    actor: {
      id: req.authUser?.sub || 'USR',
      name: req.authUser?.name || 'Academic Staff',
      role,
    },
    updates: updates || {},
  });

  if (!result.ok) {
    return res.status(result.status).json(result);
  }
  return res.json(result);
});

app.post('/api/course-timetable/entries/:id/substitute', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  const { institutionId, environment, substituteTeacherId, reason } = req.body || {};
  const scope = resolveTimetableMutationScope(req.authUser, institutionId, environment);
  const isDemoUnlocked = scope.environment === 'DEMO' && Boolean(req.authUser?.isDemo);
  if (!isDemoUnlocked && !TIMETABLE_EDITOR_ROLES.has(role)) {
    return res.status(403).json({ error: 'Forbidden: Substitute allocation requires faculty/admin privileges.' });
  }
  const result = assignSubstituteServer({
    entryId: req.params.id,
    ...scope,
    substituteTeacherId: substituteTeacherId || '',
    reason,
    actor: {
      id: req.authUser?.sub || 'USR',
      name: req.authUser?.name || 'Academic Staff',
      role,
    },
  });

  if (!result.ok) {
    return res.status(result.status).json(result);
  }
  return res.json(result);
});

app.post('/api/course-timetable/workflow', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  const { institutionId, environment, educationType, action, entryIds, remarks } = req.body || {};
  const scope = resolveTimetableMutationScope(req.authUser, institutionId, environment);
  const isDemoUnlocked = scope.environment === 'DEMO' && Boolean(req.authUser?.isDemo);
  if (!isDemoUnlocked && !TIMETABLE_EDITOR_ROLES.has(role)) {
    return res.status(403).json({ error: 'Forbidden: Insufficient permissions for timetable workflow.' });
  }
  const result = transitionWorkflowServer({
    ...scope,
    educationType: educationType || 'COLLEGE',
    action: action || 'SUBMIT',
    entryIds,
    remarks,
    actor: {
      id: req.authUser?.sub || 'USR',
      name: req.authUser?.name || 'Academic Staff',
      role,
    },
  });

  if (!result.ok) {
    return res.status(result.status).json(result);
  }
  appendServerAuditLog({
    actorId: req.authUser?.sub || 'USR',
    actorName: req.authUser?.name || 'Academic Staff',
    actorRole: role,
    tenantId: scope.institutionId,
    action: `TIMETABLE_WORKFLOW_${action}`,
    details: `Transitioned ${result.affected} ${educationType} period(s)`,
  });
  return res.json(result);
});

app.delete('/api/course-timetable/entries/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  const institutionId = typeof req.query.institutionId === 'string' ? req.query.institutionId : undefined;
  const environment = typeof req.query.environment === 'string' ? req.query.environment : undefined;
  const scope = resolveTimetableMutationScope(req.authUser, institutionId, environment);
  const isDemoUnlocked = scope.environment === 'DEMO' && Boolean(req.authUser?.isDemo);
  if (!isDemoUnlocked && !['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'ADMIN', 'ACADEMIC_ADMIN', 'TRAINER'].includes(role)) {
    return res.status(403).json({ error: 'Forbidden: Deletion requires HOD, Trainer, Principal, or Admin role.' });
  }
  const result = deleteTimetableEntryServer({
    entryId: req.params.id,
    ...scope,
    actor: {
      id: req.authUser?.sub || 'USR',
      name: req.authUser?.name || 'Academic Staff',
      role,
    },
  });
  if (!result.ok) {
    return res.status(result.status).json(result);
  }
  return res.json(result);
});

app.patch('/api/course-timetable/templates/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  const { institutionId, environment, updates } = req.body || {};
  const scope = resolveTimetableMutationScope(req.authUser, institutionId, environment);
  const isDemoUnlocked = scope.environment === 'DEMO' && Boolean(req.authUser?.isDemo);
  if (!isDemoUnlocked && !['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'ADMIN', 'ACADEMIC_ADMIN'].includes(role)) {
    return res.status(403).json({ error: 'Forbidden: Only institutional coordinators or admins may configure bell schedules.' });
  }
  const result = updateTemplateConfigServer({
    templateId: req.params.id,
    ...scope,
    updates: updates || {},
  });
  if (!result.ok) {
    return res.status(result.status).json(result);
  }
  return res.json(result);
});

app.post('/api/course-timetable/entities/:table', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  const { institutionId, environment, record } = req.body || {};
  const scope = resolveTimetableMutationScope(req.authUser, institutionId, environment);
  const isDemoUnlocked = scope.environment === 'DEMO' && Boolean(req.authUser?.isDemo);
  if (!isDemoUnlocked && !TIMETABLE_EDITOR_ROLES.has(role)) {
    return res.status(403).json({ error: 'Forbidden: Academic staff role required to create curriculum records.' });
  }
  const result = createRelationalEntityServer({
    table: req.params.table,
    ...scope,
    record: record || {},
  });
  if (!result.ok) {
    return res.status(result.status).json(result);
  }
  return res.json(result);
});

app.delete('/api/course-timetable/entities/:table/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  const institutionId = typeof req.query.institutionId === 'string' ? req.query.institutionId : undefined;
  const environment = typeof req.query.environment === 'string' ? req.query.environment : undefined;
  const scope = resolveTimetableMutationScope(req.authUser, institutionId, environment);
  const isDemoUnlocked = scope.environment === 'DEMO' && Boolean(req.authUser?.isDemo);
  if (!isDemoUnlocked && !['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'ADMIN', 'ACADEMIC_ADMIN'].includes(role)) {
    return res.status(403).json({ error: 'Forbidden: Deletion requires HOD, Principal, or Admin role.' });
  }
  const result = deleteRelationalEntityServer({
    table: req.params.table,
    id: req.params.id,
    ...scope,
  });
  if (!result.ok) {
    return res.status(result.status).json(result);
  }
  return res.json(result);
});

// =========================================================================
// SWANNEXA AI — MULTI-TENANT ROLE-BASED FEES & BILLING API
// =========================================================================

const FEES_MANAGER_ROLES = new Set(['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'FINANCE']);
const FEES_PAYER_ROLES = new Set(['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'FINANCE', 'STUDENT', 'PARENT']);
const EDU_PDF_UPLOADER_ROLES = new Set([
  'SUPER_ADMIN',
  'MD',
  'PRINCIPAL',
  'ADMIN',
  'FINANCE',
  'HOD',
  'INSTRUCTOR',
  'TRAINER',
  'ACADEMIC_ADMIN',
]);
const CONDONATION_SUBMITTER_ROLES = new Set([
  'SUPER_ADMIN',
  'MD',
  'PRINCIPAL',
  'ADMIN',
  'FINANCE',
  'HOD',
  'STUDENT',
  'PARENT',
]);
const CONDONATION_REVIEWER_ROLES = new Set(['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'FINANCE', 'HOD']);

function resolveFeeTenantId(req: express.Request, verifiedUser?: AuthenticatedRequest['authUser']): string {
  const queryTenant = typeof req.query.tenantId === 'string' ? req.query.tenantId.trim() : '';
  const bodyTenant = typeof (req.body || {}).tenantId === 'string' ? req.body.tenantId.trim() : '';
  const headerTenant = typeof req.headers['x-tenant-id'] === 'string' ? req.headers['x-tenant-id'].trim() : '';
  const requested = bodyTenant || queryTenant || headerTenant;

  // Enforce strict sandbox isolation: demo / early-access tokens can NEVER read or mutate production tenants
  if (verifiedUser?.isDemo) {
    if (requested && SANDBOX_TENANT_SET.has(requested)) return requested;
    if (verifiedUser.tenantId && SANDBOX_TENANT_SET.has(verifiedUser.tenantId)) return verifiedUser.tenantId;
    return 'ten-demo-sandbox';
  }

  return requested || verifiedUser?.tenantId || 'ten-swanaya-academy';
}

app.get('/api/fees/overview', (req, res) => {
  const token = extractBearerToken(req);
  const verified = token ? verifyAuthToken(token) : null;
  const tenantId = resolveFeeTenantId(req, verified || undefined);
  const isSandboxTenant = SANDBOX_TENANT_SET.has(tenantId);

  if (!isSandboxTenant && (!verified || verified.isDemo)) {
    return res.status(401).json({ ok: false, error: 'Production authentication required to access real institutional fee records.' });
  }

  const overview = getTenantFeesOverview(tenantId);
  const studentIdFilter = typeof req.query.studentId === 'string' ? req.query.studentId.trim() : '';
  const role = (verified?.role || '').toUpperCase();
  const isStudentOrParent = role === 'STUDENT' || role === 'PARENT';

  const invoices =
    isStudentOrParent && studentIdFilter
      ? overview.invoices.filter((inv) => inv.studentId === studentIdFilter)
      : overview.invoices;

  const fines =
    isStudentOrParent && studentIdFilter
      ? overview.fines.filter((f) => f.studentId === studentIdFilter)
      : overview.fines;

  const condonationRequests =
    isStudentOrParent && studentIdFilter
      ? overview.condonationRequests.filter((r) => r.studentId === studentIdFilter)
      : overview.condonationRequests;

  const documents = isStudentOrParent
    ? overview.documents.filter(
        (d) => d.category !== 'CONDONATION_PROOF_PDF' || d.uploadedByUserId === verified?.sub
      )
    : overview.documents;

  return res.json({
    ok: true,
    tenantId,
    feeStructures: overview.feeStructures,
    invoices,
    condonationPolicy: overview.condonationPolicy,
    fines,
    condonationRequests,
    documents,
  });
});

app.post('/api/fees/structures', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FEES_MANAGER_ROLES.has(role)) {
      return res.status(403).json({
        ok: false,
        error: 'Role restriction: Only Finance, Admin, Principal, MD, or Super Admin can manage fee structures.',
      });
    }
    const tenantId = resolveFeeTenantId(req, req.authUser);
    const structure = upsertFeeStructure({ ...(req.body || {}), tenantId });
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || 'Finance Desk',
      actorRole: role,
      tenantId,
      action: 'FEE_STRUCTURE_SAVED',
      details: `${structure.title} (₹${structure.amount})`,
    });
    return res.json({ ok: true, structure });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to save fee structure.' });
  }
});

app.delete('/api/fees/structures/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  if (!FEES_MANAGER_ROLES.has(role)) {
    return res.status(403).json({ ok: false, error: 'Insufficient role permissions to delete fee structures.' });
  }
  const tenantId = resolveFeeTenantId(req, req.authUser);
  const deleted = deleteFeeStructure(tenantId, req.params.id);
  if (!deleted) {
    return res.status(404).json({ ok: false, error: 'Fee structure not found.' });
  }
  appendServerAuditLog({
    actorId: req.authUser?.sub || 'USR',
    actorName: req.authUser?.name || 'Finance Desk',
    actorRole: role,
    tenantId,
    action: 'FEE_STRUCTURE_DELETED',
    details: `Deleted fee head ${req.params.id}`,
  });
  return res.json({ ok: true });
});

app.post('/api/fees/invoices', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FEES_MANAGER_ROLES.has(role)) {
      return res.status(403).json({
        ok: false,
        error: 'Role restriction: Only Finance, Admin, Principal, MD, or Super Admin can issue student invoices.',
      });
    }
    const tenantId = resolveFeeTenantId(req, req.authUser);
    const created = createFeeInvoices({ ...(req.body || {}), tenantId });
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || 'Finance Desk',
      actorRole: role,
      tenantId,
      action: 'FEE_INVOICES_GENERATED',
      details: `Issued ${created.length} invoice(s) for ${req.body?.feeHeadTitle || 'Academic Fee'}`,
    });
    return res.json({ ok: true, invoices: created });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to create fee invoice.' });
  }
});

app.post('/api/fees/invoices/:id/payments', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FEES_PAYER_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Role not authorized for fee payments.' });
    }
    const tenantId = resolveFeeTenantId(req, req.authUser);
    const { amount, method, referenceNo, notes, category, status } = req.body || {};
    // Students and parents may only record verified PAID/PARTIAL remittance, not mark arbitrary admin PENDING overrides
    const safeStatus = FEES_MANAGER_ROLES.has(role) ? status : undefined;
    const result = recordFeePayment({
      tenantId,
      invoiceId: req.params.id,
      amount: Number(amount),
      category,
      status: safeStatus,
      method: method || 'UPI / Online Transfer',
      referenceNo,
      recordedBy: req.authUser?.name || role,
      notes,
    });
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || 'User',
      actorRole: role,
      tenantId,
      action: 'FEE_PAYMENT_RECORDED',
      details: `Receipt ${result.payment.receiptNo} · ₹${result.payment.amount} (${result.payment.method})`,
    });
    return res.json({ ok: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to record fee payment.' });
  }
});

app.patch('/api/fees/invoices/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FEES_MANAGER_ROLES.has(role)) {
      return res.status(403).json({
        ok: false,
        error: 'Role restriction: Only Finance, Admin, Principal, MD, or Super Admin can modify invoice discounts or status.',
      });
    }
    const tenantId = resolveFeeTenantId(req, req.authUser);
    const invoice = updateFeeInvoice({ ...(req.body || {}), tenantId, invoiceId: req.params.id });
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || 'Finance Desk',
      actorRole: role,
      tenantId,
      action: 'FEE_INVOICE_UPDATED',
      details: `Updated invoice ${invoice.invoiceNo || invoice.id} -> ${invoice.status}`,
    });
    return res.json({ ok: true, invoice });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to update invoice.' });
  }
});

// Transactions Ledger CRUD (Admins / Finance)
app.post('/api/fees/transactions', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FEES_MANAGER_ROLES.has(role)) {
      return res.status(403).json({
        ok: false,
        error: 'Role restriction: Only Finance, Admin, Principal, MD, or Super Admin can record ledger transactions.',
      });
    }
    const tenantId = resolveFeeTenantId(req, req.authUser);
    const result = recordLedgerTransaction({
      ...(req.body || {}),
      tenantId,
      recordedBy: req.authUser?.name || role,
    });
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || 'Finance Desk',
      actorRole: role,
      tenantId,
      action: 'LEDGER_TRANSACTION_RECORDED',
      details: `${result.payment.receiptNo} · ${result.payment.category} · ${result.payment.status} · ₹${result.payment.amount}`,
    });
    return res.json({ ok: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to record ledger transaction.' });
  }
});

app.patch('/api/fees/transactions/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FEES_MANAGER_ROLES.has(role)) {
      return res.status(403).json({
        ok: false,
        error: 'Role restriction: Only Finance, Admin, Principal, MD, or Super Admin can edit ledger transactions.',
      });
    }
    const tenantId = resolveFeeTenantId(req, req.authUser);
    const result = updateLedgerTransaction({
      ...(req.body || {}),
      tenantId,
      paymentId: req.params.id,
    });
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || 'Finance Desk',
      actorRole: role,
      tenantId,
      action: 'LEDGER_TRANSACTION_UPDATED',
      details: `Updated ${result.payment.receiptNo} -> ${result.payment.category} / ${result.payment.status} (₹${result.payment.amount})`,
    });
    return res.json({ ok: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to update ledger transaction.' });
  }
});

// Condonation Policy & Fines
app.post('/api/fees/condonation-policies', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FEES_MANAGER_ROLES.has(role)) {
      return res.status(403).json({
        ok: false,
        error: 'Role restriction: Only Principal, MD, Admin, or Finance can configure Condonation Policy rules.',
      });
    }
    const tenantId = resolveFeeTenantId(req, req.authUser);
    const policy = upsertCondonationPolicy({
      ...(req.body || {}),
      tenantId,
      updatedBy: req.authUser?.name || role,
    });
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || 'Admin',
      actorRole: role,
      tenantId,
      action: 'CONDONATION_POLICY_UPDATED',
      details: `Min ${policy.minRequiredAttendance}% · Condonable ≥${policy.condonableMinAttendance}% · Base ₹${policy.baseCondonationFee}`,
    });
    return res.json({ ok: true, policy });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to update condonation policy.' });
  }
});

app.post('/api/fees/fines', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FEES_MANAGER_ROLES.has(role)) {
      return res.status(403).json({
        ok: false,
        error: 'Role restriction: Only Finance, Admin, Principal, MD, or Super Admin can assess student fines.',
      });
    }
    const tenantId = resolveFeeTenantId(req, req.authUser);
    const result = createFineRecord({
      ...(req.body || {}),
      tenantId,
      issuedBy: req.authUser?.name || role,
      issuedByRole: role,
    });
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || 'Finance Desk',
      actorRole: role,
      tenantId,
      action: 'STUDENT_FINE_ISSUED',
      details: `${result.fine.category} · ${result.fine.studentName} · ₹${result.fine.amount}`,
    });
    return res.json({ ok: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to assess fine.' });
  }
});

app.patch('/api/fees/fines/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FEES_MANAGER_ROLES.has(role)) {
      return res.status(403).json({
        ok: false,
        error: 'Role restriction: Only Finance, Admin, Principal, MD, or Super Admin can update or waive fines.',
      });
    }
    const tenantId = resolveFeeTenantId(req, req.authUser);
    const result = updateFineStatus({
      tenantId,
      fineId: req.params.id,
      status: req.body?.status || 'WAIVED',
      actorName: req.authUser?.name || role,
    });
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || 'Finance Desk',
      actorRole: role,
      tenantId,
      action: 'STUDENT_FINE_UPDATED',
      details: `Fine ${result.fine.id} marked ${result.fine.status}`,
    });
    return res.json({ ok: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to update fine status.' });
  }
});

app.post('/api/fees/condonation-requests', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!CONDONATION_SUBMITTER_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Role not authorized to submit condonation requests.' });
    }
    const tenantId = resolveFeeTenantId(req, req.authUser);
    const request = submitCondonationRequest({
      ...(req.body || {}),
      tenantId,
    });
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || 'Student',
      actorRole: role,
      tenantId,
      action: 'CONDONATION_REQUEST_SUBMITTED',
      details: `${request.studentName} (${request.currentAttendance}% attendance)`,
    });
    return res.json({ ok: true, request });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to submit condonation request.' });
  }
});

app.patch('/api/fees/condonation-requests/:id/review', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!CONDONATION_REVIEWER_ROLES.has(role)) {
      return res.status(403).json({
        ok: false,
        error: 'Role restriction: Only HOD, Principal, MD, Admin, or Finance can review condonation requests.',
      });
    }
    const tenantId = resolveFeeTenantId(req, req.authUser);
    const result = reviewCondonationRequest({
      tenantId,
      requestId: req.params.id,
      reviewerName: req.authUser?.name || role,
      reviewerRole: role,
      decision: req.body?.decision,
      remarks: req.body?.remarks,
      customFineAmount: req.body?.customFineAmount !== undefined ? Number(req.body.customFineAmount) : undefined,
    });
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || role,
      actorRole: role,
      tenantId,
      action: 'CONDONATION_REQUEST_REVIEWED',
      details: `${result.request.studentName} -> ${result.request.status}`,
    });
    return res.json({ ok: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to review condonation request.' });
  }
});

// Educational PDFs & Official Policy PDF Upload / Download / Delete
app.post('/api/fees/documents', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    const category = (req.body?.category || 'EDUCATIONAL_PDF') as FeeDocumentCategory;

    if (category === 'CONDONATION_POLICY_PDF' || category === 'FINE_NOTICE_PDF') {
      if (!FEES_MANAGER_ROLES.has(role)) {
        return res.status(403).json({
          ok: false,
          error: 'Role restriction: Only Finance, Admin, Principal, MD, or Super Admin can publish Condonation Policy or Fine Notice PDFs.',
        });
      }
    } else if (category === 'EDUCATIONAL_PDF' || category === 'SYLLABUS_HANDBOOK') {
      if (!EDU_PDF_UPLOADER_ROLES.has(role)) {
        return res.status(403).json({
          ok: false,
          error: 'Role restriction: Only Faculty, Trainers, HOD, or Campus Admins can upload Educational PDFs.',
        });
      }
    } else if (category !== 'CONDONATION_PROOF_PDF') {
      return res.status(400).json({ ok: false, error: 'Unsupported document category.' });
    }

    const tenantId = resolveFeeTenantId(req, req.authUser);
    const document = savePdfDocument({
      tenantId,
      title: req.body?.title,
      category,
      courseId: req.body?.courseId,
      courseName: req.body?.courseName,
      department: req.body?.department,
      description: req.body?.description,
      fileName: req.body?.fileName,
      dataUrl: req.body?.dataUrl,
      uploadedBy: req.authUser?.name || role,
      uploadedByRole: role,
      uploadedByUserId: req.authUser?.sub,
    });
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || role,
      actorRole: role,
      tenantId,
      action: 'DOCUMENT_PDF_UPLOADED',
      details: `${document.category} · ${document.title} (${document.fileName})`,
    });
    return res.json({ ok: true, document });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to upload PDF document.' });
  }
});

app.get('/api/fees/documents/:id/download', (req, res) => {
  const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  const bearerToken = extractBearerToken(req) || queryToken;
  const verified = bearerToken ? verifyAuthToken(bearerToken) : null;
  const tenantId = resolveFeeTenantId(req, verified || undefined);
  const isDemoQuery = tenantId === 'ten-demo-sandbox' || req.query.environment === 'DEMO';

  if (!verified && !isDemoQuery) {
    return res.status(401).json({ ok: false, error: 'Authentication required to download institutional PDF documents.' });
  }

  const found = getPdfDocumentForDownload(tenantId, req.params.id);
  if (!found) {
    return res.status(404).json({ ok: false, error: 'Requested PDF document not found in this workspace.' });
  }

  // Prevent Students/Parents from viewing other students' private proof PDFs
  const role = (verified?.role || '').toUpperCase();
  if (
    (role === 'STUDENT' || role === 'PARENT') &&
    found.record.category === 'CONDONATION_PROOF_PDF' &&
    found.record.uploadedByUserId &&
    found.record.uploadedByUserId !== verified?.sub
  ) {
    return res.status(403).json({ ok: false, error: 'Forbidden: Private supporting proof belongs to another scholar.' });
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${found.record.fileName}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.sendFile(found.absolutePath);
});

app.delete('/api/fees/documents/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  const tenantId = resolveFeeTenantId(req, req.authUser);
  const found = getPdfDocumentForDownload(tenantId, req.params.id);
  if (!found) {
    return res.status(404).json({ ok: false, error: 'Document not found.' });
  }

  const isOwner = found.record.uploadedByUserId && found.record.uploadedByUserId === req.authUser?.sub;
  if (!FEES_MANAGER_ROLES.has(role) && role !== 'HOD' && !isOwner) {
    return res.status(403).json({ ok: false, error: 'Insufficient role permissions to remove this PDF document.' });
  }

  deletePdfDocument(tenantId, req.params.id);
  appendServerAuditLog({
    actorId: req.authUser?.sub || 'USR',
    actorName: req.authUser?.name || role,
    actorRole: role,
    tenantId,
    action: 'DOCUMENT_PDF_DELETED',
    details: `Removed ${found.record.title} (${found.record.fileName})`,
  });
  return res.json({ ok: true });
});

// =========================================================================
// SWANNEXA AI — SUPER ECOSYSTEM ERP MODULES 01-10 & OPTIMISATION CENTRE
// =========================================================================

const ERP_LEADERSHIP_ROLES = new Set(['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'ACADEMIC_ADMIN']);
const ERP_LETTER_APPROVER_ROLES = new Set(['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'TUTOR', 'OFFICE_STAFF', 'ADMIN']);
const ERP_EXAM_STAFF_ROLES = new Set(['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'EXAM_CONTROLLER', 'HOD', 'ADMIN', 'ACADEMIC_ADMIN', 'INSTRUCTOR']);
const ERP_EVENT_MANAGER_ROLES = new Set(['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'EVENT_COORDINATOR', 'ADMIN', 'INSTRUCTOR', 'TRAINER']);
const ERP_CURRICULUM_ROLES = new Set(['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'COURSE_DIRECTOR', 'TUTOR', 'INSTRUCTOR', 'TRAINER', 'ADMIN', 'ACADEMIC_ADMIN']);
const ERP_MARKS_EDITOR_ROLES = new Set(['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'EXAM_CONTROLLER', 'COURSE_DIRECTOR', 'INSTRUCTOR', 'TRAINER', 'ADMIN']);

function resolveErpScope(req: express.Request, verifiedUser?: AuthenticatedRequest['authUser']) {
  const queryInst = typeof req.query.institutionId === 'string' ? req.query.institutionId.trim() : '';
  const bodyInst = typeof (req.body || {}).institutionId === 'string' ? req.body.institutionId.trim() : '';
  const queryTenant = typeof req.query.tenantId === 'string' ? req.query.tenantId.trim() : '';
  const bodyTenant = typeof (req.body || {}).tenantId === 'string' ? req.body.tenantId.trim() : '';
  const headerTenant = typeof req.headers['x-tenant-id'] === 'string' ? req.headers['x-tenant-id'].trim() : '';
  const requestedEnv = typeof req.query.environment === 'string'
    ? req.query.environment
    : typeof (req.body || {}).environment === 'string'
    ? req.body.environment
    : undefined;

  const candidateInst = bodyInst || queryInst || bodyTenant || queryTenant || headerTenant;

  // Enforce strict sandbox isolation: demo/early-access users cannot cross into production institutions
  if (verifiedUser?.isDemo) {
    const safeInst = SANDBOX_TENANT_SET.has(candidateInst)
      ? candidateInst
      : SANDBOX_TENANT_SET.has(verifiedUser.tenantId || '')
      ? verifiedUser.tenantId
      : 'ten-demo-sandbox';
    return { institutionId: safeInst, environment: 'DEMO' as const };
  }

  const institutionId = candidateInst || verifiedUser?.tenantId || 'ten-swanaya-academy';
  const environment: 'DEMO' | 'PRODUCTION' =
    SANDBOX_TENANT_SET.has(institutionId) || requestedEnv === 'DEMO' ? 'DEMO' : 'PRODUCTION';
  return { institutionId, environment };
}

app.get('/api/erp/workspace', (req, res) => {
  const token = extractBearerToken(req);
  const verified = token ? verifyAuthToken(token) : null;
  const scope = resolveErpScope(req, verified || undefined);
  const isSandboxTenant = SANDBOX_TENANT_SET.has(scope.institutionId);

  if (!isSandboxTenant && (!verified || verified.isDemo)) {
    return res.status(401).json({ ok: false, error: 'Production authentication required to access institutional ERP records.' });
  }

  const payload = getErpModulesWorkspace(scope.institutionId, scope.environment);
  return res.json({ ok: true, ...payload });
});

// --- MODULE 01: REQUEST LETTERS & APPROVALS ---
app.post('/api/erp/letters/templates', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_LETTER_APPROVER_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Insufficient role permissions to manage letter templates.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const template = upsertLetterTemplateServer(scope.institutionId, scope.environment, req.authUser?.name || role, req.body || {});
    return res.json({ ok: true, template });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to save letter template.' });
  }
});

app.post('/api/erp/letters/requests', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const scope = resolveErpScope(req, req.authUser);
    const request = createCertificateRequestServer(
      scope.institutionId,
      scope.environment,
      { id: req.authUser?.sub || 'USR', name: req.authUser?.name || 'Applicant', role: req.authUser?.role || 'STUDENT' },
      req.body || {}
    );
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || 'Applicant',
      actorRole: req.authUser?.role || 'STUDENT',
      tenantId: scope.institutionId,
      action: 'LETTER_REQUEST_SUBMITTED',
      details: `${request.requestNo} (${request.category})`,
    });
    return res.json({ ok: true, request });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to submit letter request.' });
  }
});

app.patch('/api/erp/letters/requests/:id/transition', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_LETTER_APPROVER_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Role restriction: Staff verification required to transition letter requests.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const { workflowStatus, remarks } = req.body || {};
    if (workflowStatus === 'PRINCIPAL_APPROVED' && !['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN'].includes(role)) {
      return res.status(403).json({ ok: false, error: 'Final seal approval requires Principal, MD, or Admin authorization.' });
    }
    const request = transitionCertificateRequestServer(
      scope.institutionId,
      scope.environment,
      req.params.id,
      { name: req.authUser?.name || role, role },
      workflowStatus,
      remarks
    );
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || role,
      actorRole: role,
      tenantId: scope.institutionId,
      action: `LETTER_${workflowStatus}`,
      details: `${request.requestNo} · ${request.studentName}`,
    });
    return res.json({ ok: true, request });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to transition certificate request.' });
  }
});

// --- MODULE 02: EXAMINATION SEAT LOCATOR ---
app.post('/api/erp/exam-centres', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const centre = createExamCentreServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, centre });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to create exam centre.' });
  }
});

app.post('/api/erp/exam-rooms', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const room = createExamRoomServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, room });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to create exam room.' });
  }
});

app.patch('/api/erp/exam-rooms/:id/invigilator', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const room = updateExamRoomInvigilatorServer(scope.institutionId, scope.environment, req.params.id, req.body?.invigilatorName || '');
    return res.json({ ok: true, room });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to update invigilator.' });
  }
});

app.post('/api/erp/seats', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const seat = upsertSeatAllocationServer(scope.institutionId, scope.environment, req.authUser?.name || role, req.body || {});
    return res.json({ ok: true, seat });
  } catch (err: any) {
    return res.status(409).json({ ok: false, error: err?.message || 'Seat allocation conflict.' });
  }
});

app.post('/api/erp/seats/auto-allocate', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const result = autoAllocateSeatsServer(scope.institutionId, scope.environment, req.authUser?.name || role, req.body || {});
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || role,
      actorRole: role,
      tenantId: scope.institutionId,
      action: 'EXAM_SEATS_AUTO_ALLOCATED',
      details: `Allocated ${result.allocated.length} seats (${result.skippedCount} already assigned)`,
    });
    return res.json({ ok: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Auto-allocation failed.' });
  }
});

app.patch('/api/erp/seats/:id/attendance', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const seat = updateSeatAttendanceServer(scope.institutionId, scope.environment, req.params.id, req.body?.attendanceStatus || 'PRESENT');
    return res.json({ ok: true, seat });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to mark exam attendance.' });
  }
});

app.delete('/api/erp/seats/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
  const scope = resolveErpScope(req, req.authUser);
  const removed = deleteSeatAllocationServer(scope.institutionId, scope.environment, req.params.id);
  if (!removed) return res.status(404).json({ ok: false, error: 'Seat allocation not found.' });
  return res.json({ ok: true });
});

app.post('/api/erp/exam-sessions', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const session = upsertExamSessionServer(scope.institutionId, scope.environment, req.body || {});
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || role,
      actorRole: role,
      tenantId: scope.institutionId,
      action: 'EXAM_SESSION_UPSERTED',
      details: `${session.examSessionId} (${session.examDate} ${session.startTime}-${session.endTime})`,
    });
    return res.json({ ok: true, session });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to save exam session.' });
  }
});

app.post('/api/erp/students/bulk-import', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const result = bulkImportCandidatesForExamServer(
      scope.institutionId,
      scope.environment,
      req.authUser?.name || role,
      req.body || {}
    );
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || role,
      actorRole: role,
      tenantId: scope.institutionId,
      action: 'BULK_STUDENTS_IMPORTED',
      details: `Seated ${result.allocated.length} candidates (skipped ${result.skippedCount})`,
    });
    return res.json({ ok: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Bulk student import failed.' });
  }
});

// --- MODULE 03: SMART CAMPUS NAVIGATION, WAYFINDING & QR ENDPOINTS ---
app.get('/api/erp/navigation/public-lookup', (req, res) => {
  try {
    const tenantId = typeof req.query.tenantId === 'string' && req.query.tenantId.trim()
      ? req.query.tenantId.trim()
      : 'ten-swanaya-academy';
    const nodeId = typeof req.query.nodeId === 'string' ? req.query.nodeId.trim() : undefined;
    const qrSlug = typeof req.query.qrSlug === 'string' ? req.query.qrSlug.trim() : undefined;
    const registerNumber = typeof req.query.registerNumber === 'string' ? req.query.registerNumber.trim() : undefined;
    const accessibleOnly = req.query.accessibleOnly === 'true' || req.query.accessibleOnly === '1';

    const tenantResult = authenticateTenantCode({ tenantId });
    const payload = getPublicCampusQrLookupServer({ tenantId, nodeId, qrSlug, registerNumber, accessibleOnly });
    return res.json({
      ok: true,
      institutionName: tenantResult.ok ? tenantResult.tenant.institutionName : 'SWANEXA Smart Campus',
      addon3dNavigation: tenantResult.ok ? Boolean(tenantResult.tenant.addon3dNavigation) : true,
      ...payload,
    });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to resolve QR campus navigation.' });
  }
});

app.get('/api/erp/campus/route', (req, res) => {
  try {
    const token = extractBearerToken(req);
    const verified = token ? verifyAuthToken(token) : null;
    const scope = resolveErpScope(req, verified || undefined);
    const fromNodeId = typeof req.query.fromNodeId === 'string' ? req.query.fromNodeId.trim() : '';
    const toNodeId = typeof req.query.toNodeId === 'string' ? req.query.toNodeId.trim() : '';
    const accessibleOnly = req.query.accessibleOnly === 'true' || req.query.accessibleOnly === '1';
    if (!fromNodeId || !toNodeId) {
      return res.status(400).json({ ok: false, error: 'fromNodeId and toNodeId query params are required.' });
    }
    const route = computeCampusRouteServer(scope.institutionId, scope.environment, fromNodeId, toNodeId, accessibleOnly);
    return res.json({ ok: true, route });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to calculate route.' });
  }
});

app.post('/api/erp/campus/building', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const building = upsertCampusBuildingServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, building });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to save building.' });
  }
});

app.post('/api/erp/campus/floor', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const floor = upsertCampusFloorServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, floor });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to save floor.' });
  }
});

app.post('/api/erp/campus/node', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const node = upsertCampusNodeServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, node });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to save campus node.' });
  }
});

app.delete('/api/erp/campus/node/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
  const scope = resolveErpScope(req, req.authUser);
  const removed = deleteCampusNodeServer(scope.institutionId, scope.environment, req.params.id);
  if (!removed) return res.status(404).json({ ok: false, error: 'Campus node not found.' });
  return res.json({ ok: true });
});

app.post('/api/erp/campus/edge', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const edge = upsertCampusEdgeServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, edge });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to save walkway connection.' });
  }
});

app.delete('/api/erp/campus/edge/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
  const scope = resolveErpScope(req, req.authUser);
  const removed = deleteCampusEdgeServer(scope.institutionId, scope.environment, req.params.id);
  if (!removed) return res.status(404).json({ ok: false, error: 'Edge not found.' });
  return res.json({ ok: true });
});

app.post('/api/erp/campus/media', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const asset = upsertCampusMediaAssetServer(scope.institutionId, scope.environment, req.authUser?.name || role, req.body || {});
    return res.json({ ok: true, asset });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to save campus media asset.' });
  }
});

app.delete('/api/erp/campus/media/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
  const scope = resolveErpScope(req, req.authUser);
  const removed = deleteCampusMediaAssetServer(scope.institutionId, scope.environment, req.params.id);
  if (!removed) return res.status(404).json({ ok: false, error: 'Asset not found.' });
  return res.json({ ok: true });
});

app.post('/api/erp/campus/qr', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const qrPoint = createQrNavPointServer(scope.institutionId, scope.environment, req.body?.nodeId || '');
    return res.json({ ok: true, qrPoint });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to generate QR waypoint.' });
  }
});

// --- MODULE 04: SEMESTER & ACADEMIC PLANNER ---
app.post('/api/erp/academic-years', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_LEADERSHIP_ROLES.has(role) && role !== 'HOD') return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const academicYear = createAcademicYearServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, academicYear });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to create academic year.' });
  }
});

app.post('/api/erp/semester-plans', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_CURRICULUM_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const semesterPlan = upsertSemesterPlanServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, semesterPlan });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to save semester plan.' });
  }
});

app.patch('/api/erp/semester-plans/:id/transition', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_LEADERSHIP_ROLES.has(role) && role !== 'HOD') return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const semesterPlan = transitionSemesterPlanServer(
      scope.institutionId,
      scope.environment,
      req.params.id,
      req.body?.approvalStatus || 'APPROVED',
      req.authUser?.name || role
    );
    return res.json({ ok: true, semesterPlan });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to update semester plan status.' });
  }
});

app.post('/api/erp/calendar-events', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_CURRICULUM_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const calendarEvent = createCalendarEventServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, calendarEvent });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to create calendar event.' });
  }
});

app.patch('/api/erp/calendar-events/:id/toggle', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_CURRICULUM_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const calendarEvent = toggleCalendarEventServer(scope.institutionId, scope.environment, req.params.id);
    return res.json({ ok: true, calendarEvent });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to toggle milestone.' });
  }
});

// --- MODULE 05 & 06: VENUES, EVENTS (IV / LLL), & DEPARTMENT EVENT ANNOUNCEMENTS ---
app.post('/api/erp/venues', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EVENT_MANAGER_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const venue = createVenueResourceServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, venue });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to save venue.' });
  }
});

app.post('/api/erp/venue-bookings', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EVENT_MANAGER_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const booking = createVenueBookingServer(
      scope.institutionId,
      scope.environment,
      { name: req.authUser?.name || role, role },
      req.body || {}
    );
    return res.json({ ok: true, booking });
  } catch (err: any) {
    const isConflict = String(err?.message || '').includes('Double-booking');
    return res.status(isConflict ? 409 : 400).json({ ok: false, error: err?.message || 'Unable to reserve venue.' });
  }
});

app.patch('/api/erp/venue-bookings/:id/transition', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_LEADERSHIP_ROLES.has(role) && role !== 'HOD') return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const booking = transitionVenueBookingServer(
      scope.institutionId,
      scope.environment,
      req.params.id,
      req.body?.approvalStatus || 'APPROVED',
      req.authUser?.name || role,
      req.body?.remarks
    );
    return res.json({ ok: true, booking });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to transition booking.' });
  }
});

app.post('/api/erp/events', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EVENT_MANAGER_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const event = createInstitutionalEventServer(scope.institutionId, scope.environment, req.authUser?.name || role, req.body || {});
    return res.json({ ok: true, event });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to create event.' });
  }
});

app.patch('/api/erp/events/:id/transition', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_LEADERSHIP_ROLES.has(role) && role !== 'HOD' && role !== 'EVENT_COORDINATOR') {
      return res.status(403).json({ ok: false, error: 'Forbidden.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const event = transitionEventApprovalServer(
      scope.institutionId,
      scope.environment,
      req.params.id,
      req.body?.approvalStatus || 'APPROVED',
      req.authUser?.name || role,
      req.body?.summaryReport
    );
    return res.json({ ok: true, event });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to transition event.' });
  }
});

app.post('/api/erp/events/:id/expenses', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EVENT_MANAGER_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const event = addEventExpenseServer(scope.institutionId, scope.environment, req.params.id, req.body?.title || 'Expense', Number(req.body?.amount || 0));
    return res.json({ ok: true, event });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to add expense.' });
  }
});

app.post('/api/erp/events/:id/register', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const scope = resolveErpScope(req, req.authUser);
    const registration = registerEventParticipantServer(scope.institutionId, scope.environment, req.params.id, {
      participantId: req.body?.participantId || req.authUser?.sub || 'USR',
      participantName: req.body?.participantName || req.authUser?.name || 'Participant',
      registerNumber: req.body?.registerNumber || 'REG-2026',
      departmentName: req.body?.departmentName || 'General Studies',
      guardianConsent: Boolean(req.body?.guardianConsent),
    });
    return res.json({ ok: true, registration });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to register for event.' });
  }
});

app.patch('/api/erp/event-registrations/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const scope = resolveErpScope(req, req.authUser);
    const registration = updateEventParticipantServer(scope.institutionId, scope.environment, req.params.id, req.body || {});
    return res.json({ ok: true, registration });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to update registration.' });
  }
});

app.post('/api/erp/department-announcements', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EVENT_MANAGER_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const announcement = upsertDepartmentAnnouncementServer(
      scope.institutionId,
      scope.environment,
      req.authUser?.name || role,
      req.body || {}
    );
    return res.json({ ok: true, announcement });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to save department announcement.' });
  }
});

app.patch('/api/erp/department-announcements/:id/transition', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_LEADERSHIP_ROLES.has(role) && role !== 'HOD') return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const announcement = transitionDepartmentAnnouncementServer(
      scope.institutionId,
      scope.environment,
      req.params.id,
      req.body?.status || 'PUBLISHED',
      req.authUser?.name || role
    );
    return res.json({ ok: true, announcement });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to transition department announcement.' });
  }
});

// --- MODULE 08 & 09: COURSE CREATOR & ONLINE SYLLABUS CREATOR ---
app.post('/api/erp/courses-blueprint', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_CURRICULUM_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const courseBlueprint = upsertCourseBlueprintServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, courseBlueprint });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to save course blueprint.' });
  }
});

app.post('/api/erp/courses-blueprint/:id/duplicate', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_CURRICULUM_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const courseBlueprint = duplicateCourseBlueprintServer(scope.institutionId, scope.environment, req.params.id);
    return res.json({ ok: true, courseBlueprint });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to duplicate course.' });
  }
});

app.patch('/api/erp/courses-blueprint/:id/transition', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_CURRICULUM_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const courseBlueprint = transitionCourseBlueprintServer(
      scope.institutionId,
      scope.environment,
      req.params.id,
      req.body?.approvalStatus || 'PUBLISHED',
      req.body?.approvalNote,
      req.body?.publishedToStudents
    );
    return res.json({ ok: true, courseBlueprint });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to update course approval status.' });
  }
});

app.post('/api/erp/syllabi', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_CURRICULUM_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const syllabus = upsertSyllabusDocumentServer(scope.institutionId, scope.environment, req.authUser?.name || role, req.body || {});
    return res.json({ ok: true, syllabus });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to save syllabus.' });
  }
});

app.patch('/api/erp/syllabi/:id/transition', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_LEADERSHIP_ROLES.has(role) && role !== 'HOD' && role !== 'COURSE_DIRECTOR') {
      return res.status(403).json({ ok: false, error: 'Forbidden.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const syllabus = transitionSyllabusServer(
      scope.institutionId,
      scope.environment,
      req.params.id,
      req.body?.approvalStatus || 'PUBLISHED',
      req.authUser?.name || role
    );
    return res.json({ ok: true, syllabus });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to transition syllabus.' });
  }
});

// --- MODULE 10 & RESULTS ENGINE: GRADING, MARKS & REVALUATION ---
app.post('/api/erp/grading-scales', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_LEADERSHIP_ROLES.has(role) && role !== 'EXAM_CONTROLLER') return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const gradingScale = upsertGradingScaleServer(scope.institutionId, scope.environment, req.authUser?.name || role, req.body || {});
    return res.json({ ok: true, gradingScale });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to save grading scale.' });
  }
});

app.post('/api/erp/marks', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_MARKS_EDITOR_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const entry = upsertMarksEntryServer(scope.institutionId, scope.environment, { name: req.authUser?.name || role, role }, req.body || {});
    return res.json({ ok: true, entry });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to save marks entry.' });
  }
});

app.post('/api/erp/marks/bulk', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_MARKS_EDITOR_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const items = Array.isArray(req.body?.entries) ? req.body.entries : [];
    const saved = items.map((item: any) =>
      upsertMarksEntryServer(scope.institutionId, scope.environment, { name: req.authUser?.name || role, role }, item)
    );
    return res.json({ ok: true, entries: saved, count: saved.length });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Bulk marks import error.' });
  }
});

app.post('/api/erp/marks/workflow', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_MARKS_EDITOR_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const targetStatus = req.body?.targetStatus || 'SUBMITTED_TO_HOD';
    if (targetStatus === 'PUBLISHED' && !['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'EXAM_CONTROLLER'].includes(role)) {
      return res.status(403).json({ ok: false, error: 'Publishing final results requires Principal, Exam Controller, MD, or Admin authorization.' });
    }
    const result = transitionMarksWorkflowServer(
      scope.institutionId,
      scope.environment,
      { name: req.authUser?.name || role, role },
      Array.isArray(req.body?.entryIds) ? req.body.entryIds : [],
      targetStatus,
      req.body?.remarks
    );
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || role,
      actorRole: role,
      tenantId: scope.institutionId,
      action: `MARKS_WORKFLOW_${targetStatus}`,
      details: `Transitioned ${result.updatedCount} marks ledger record(s).`,
    });
    return res.json({ ok: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to transition marks workflow.' });
  }
});

app.post('/api/erp/revaluations', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const scope = resolveErpScope(req, req.authUser);
    const request = createRevaluationRequestServer(scope.institutionId, scope.environment, {
      ...(req.body || {}),
      studentId: req.body?.studentId || req.authUser?.sub,
      studentName: req.body?.studentName || req.authUser?.name,
    });
    return res.json({ ok: true, request });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to submit revaluation request.' });
  }
});

app.patch('/api/erp/revaluations/:id/review', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_EXAM_STAFF_ROLES.has(role)) return res.status(403).json({ ok: false, error: 'Forbidden.' });
    const scope = resolveErpScope(req, req.authUser);
    const request = reviewRevaluationRequestServer(
      scope.institutionId,
      scope.environment,
      req.params.id,
      { name: req.authUser?.name || role, role },
      req.body?.status || 'UNDER_REVIEW',
      req.body?.revisedExternalMarks !== undefined ? Number(req.body.revisedExternalMarks) : undefined
    );
    return res.json({ ok: true, request });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to review revaluation request.' });
  }
});

// --- ECOSYSTEM HUB: EMPLOYERS, RESEARCH HUB & DIGITAL CAMPUS TWIN ---
app.post('/api/erp/employers', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'CAREER', 'EMPLOYER', 'HOD'].includes(role)) {
      return res.status(403).json({ ok: false, error: 'Forbidden.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const posting = createEmployerPostingServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, posting });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to create placement drive.' });
  }
});

app.post('/api/erp/employers/:id/apply', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const scope = resolveErpScope(req, req.authUser);
    const posting = applyEmployerPostingServer(scope.institutionId, scope.environment, req.params.id, req.body?.studentId || req.authUser?.sub || 'USR');
    return res.json({ ok: true, posting });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to apply.' });
  }
});

app.post('/api/erp/research', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const scope = resolveErpScope(req, req.authUser);
    const project = createResearchProjectServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, project });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to register research project.' });
  }
});

app.patch('/api/erp/campus-twin/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!ERP_LEADERSHIP_ROLES.has(role) && role !== 'HOD' && role !== 'EXAM_CONTROLLER') {
      return res.status(403).json({ ok: false, error: 'Forbidden.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const zone = updateCampusTwinZoneServer(scope.institutionId, scope.environment, req.params.id, req.body || {});
    return res.json({ ok: true, zone });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to update Campus Twin zone.' });
  }
});

// --- SYSTEM OPTIMISATION & INTELLIGENCE CENTRE ---
app.get('/api/erp/system/diagnostics', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  if (!ERP_LEADERSHIP_ROLES.has(role) && role !== 'EXAM_CONTROLLER' && role !== 'HOD') {
    return res.status(403).json({ ok: false, error: 'Diagnostics require Admin, Principal, MD, HOD, or Exam Controller role.' });
  }
  return res.json({ ok: true, report: getSystemDiagnosticsReport() });
});

app.post('/api/erp/system/diagnostics/log', requireAuth, (req: AuthenticatedRequest, res) => {
  const { severity, source, message, endpoint } = req.body || {};
  const event = recordSystemErrorEvent({
    severity: severity === 'ERROR' || severity === 'WARN' ? severity : 'INFO',
    source: String(source || 'CLIENT_UI'),
    endpoint: endpoint ? String(endpoint) : undefined,
    message: String(message || 'Diagnostic check recorded'),
    institutionId: req.authUser?.tenantId,
  });
  return res.json({ ok: true, event });
});

app.get('/api/erp/system/backups', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  if (!ERP_LEADERSHIP_ROLES.has(role)) {
    return res.status(403).json({ ok: false, error: 'Backup access restricted to Super Admin, MD, Principal, or Admin.' });
  }
  return res.json({ ok: true, backups: listErpBackups() });
});

app.post('/api/erp/system/backups', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  if (!ERP_LEADERSHIP_ROLES.has(role)) {
    return res.status(403).json({ ok: false, error: 'Creating backups requires Super Admin, MD, Principal, or Admin.' });
  }
  const backup = createErpBackupSnapshot(req.authUser?.name || role);
  appendServerAuditLog({
    actorId: req.authUser?.sub || 'USR',
    actorName: req.authUser?.name || role,
    actorRole: role,
    tenantId: req.authUser?.tenantId || 'global',
    action: 'SYSTEM_BACKUP_SNAPSHOT_CREATED',
    details: `Snapshot ${backup.fileName} (${backup.sizeKb} KB · SHA ${backup.checksumSha256})`,
  });
  return res.json({ ok: true, backup });
});

app.get('/api/erp/system/backups/:id/download', requireAuth, (req: AuthenticatedRequest, res) => {
  const role = (req.authUser?.role || '').toUpperCase();
  if (!ERP_LEADERSHIP_ROLES.has(role)) {
    return res.status(403).json({ ok: false, error: 'Backup download restricted to administrators.' });
  }
  const payload = getErpBackupPayload(req.params.id);
  if (!payload) {
    return res.status(404).json({ ok: false, error: 'Backup snapshot not found.' });
  }
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="${payload.id || req.params.id}.json"`);
  return res.json(payload);
});

// =========================================================================
// SWANNEXA AI — FACULTYOS REST API (Multi-Tenant, RBAC & Rotating QR Engine)
// =========================================================================

const FACULTYOS_ADMIN_ROLES = new Set(['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'ACADEMIC_ADMIN', 'HOD']);
const FACULTYOS_TEACHING_ROLES = new Set([
  'SUPER_ADMIN',
  'MD',
  'PRINCIPAL',
  'ADMIN',
  'ACADEMIC_ADMIN',
  'HOD',
  'INSTRUCTOR',
  'TRAINER',
  'TUTOR',
  'COURSE_DIRECTOR',
]);
const FACULTYOS_LEAVE_APPROVER_ROLES = new Set(['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'HOD']);

app.get('/api/facultyos/workspace', (req, res) => {
  const token = extractBearerToken(req);
  const verified = token ? verifyAuthToken(token) : null;
  const scope = resolveErpScope(req, verified || undefined);
  const isSandboxTenant = SANDBOX_TENANT_SET.has(scope.institutionId);

  if (!isSandboxTenant && (!verified || verified.isDemo)) {
    return res.status(401).json({ ok: false, error: 'Authentication required for production FacultyOS records.' });
  }
  const workspace = getFacultyOsWorkspaceServer(scope.institutionId, scope.environment);
  return res.json({ ok: true, workspace });
});

app.post('/api/departments', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_ADMIN_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Department creation requires Principal, Admin, MD, or HOD role.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const department = createDepartmentServer(
      scope.institutionId,
      scope.environment,
      { name: req.authUser?.name || role, role },
      req.body || {}
    );
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || role,
      actorRole: role,
      tenantId: scope.institutionId,
      action: 'FACULTYOS_DEPARTMENT_CREATED',
      details: `${department.code} · ${department.name}`,
    });
    return res.json({ ok: true, department });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to create department.' });
  }
});

app.put('/api/departments/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_ADMIN_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Department updates require administrative or HOD permissions.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const department = updateDepartmentServer(
      scope.institutionId,
      scope.environment,
      req.params.id,
      { name: req.authUser?.name || role, role },
      req.body || {}
    );
    return res.json({ ok: true, department });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to update department.' });
  }
});

app.get('/api/faculty', requireAuth, (req: AuthenticatedRequest, res) => {
  const scope = resolveErpScope(req, req.authUser);
  const faculty = listFacultyServer(scope.institutionId, scope.environment, {
    departmentId: typeof req.query.departmentId === 'string' ? req.query.departmentId : undefined,
    status: typeof req.query.status === 'string' ? req.query.status : undefined,
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
  });
  return res.json({ ok: true, faculty });
});

app.post('/api/faculty', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_ADMIN_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Faculty registration requires Admin, Principal, MD, or HOD authorization.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const facultyMember = createFacultyServer(
      scope.institutionId,
      scope.environment,
      { name: req.authUser?.name || role, role },
      req.body || {}
    );
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || role,
      actorRole: role,
      tenantId: scope.institutionId,
      action: 'FACULTYOS_FACULTY_CREATED',
      details: `${facultyMember.employeeId} · ${facultyMember.name}`,
    });
    return res.json({ ok: true, faculty: facultyMember });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to register faculty member.' });
  }
});

app.put('/api/faculty/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_ADMIN_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Modifying faculty allocation/status requires Admin, Principal, MD, or HOD authorization.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const facultyMember = updateFacultyServer(
      scope.institutionId,
      scope.environment,
      req.params.id,
      { name: req.authUser?.name || role, role },
      req.body || {}
    );
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || role,
      actorRole: role,
      tenantId: scope.institutionId,
      action: 'FACULTYOS_FACULTY_UPDATED',
      details: `${facultyMember.employeeId} · status=${facultyMember.employmentStatus}`,
    });
    return res.json({ ok: true, faculty: facultyMember });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to update faculty profile.' });
  }
});

app.get('/api/faculty/:id/workload', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const scope = resolveErpScope(req, req.authUser);
    const workload = getFacultyWorkloadServer(scope.institutionId, scope.environment, req.params.id);
    return res.json({ ok: true, workload });
  } catch (err: any) {
    return res.status(404).json({ ok: false, error: err?.message || 'Workload not found.' });
  }
});

app.post('/api/facultyos/staff', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_ADMIN_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Staff onboarding requires Admin, Principal, MD, or HOD authorization.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const staffMember = createStaffServer(
      scope.institutionId,
      scope.environment,
      { name: req.authUser?.name || role, role },
      req.body || {}
    );
    return res.json({ ok: true, staff: staffMember });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to register non-teaching staff.' });
  }
});

app.put('/api/facultyos/staff/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_ADMIN_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Staff updates require Admin, Principal, MD, or HOD authorization.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const staffMember = updateStaffServer(
      scope.institutionId,
      scope.environment,
      req.params.id,
      { name: req.authUser?.name || role, role },
      req.body || {}
    );
    return res.json({ ok: true, staff: staffMember });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to update staff record.' });
  }
});

app.get('/api/timetable', requireAuth, (req: AuthenticatedRequest, res) => {
  const scope = resolveErpScope(req, req.authUser);
  const periods = getTimetableServer(scope.institutionId, scope.environment, {
    departmentId: typeof req.query.departmentId === 'string' ? req.query.departmentId : undefined,
    facultyId: typeof req.query.facultyId === 'string' ? req.query.facultyId : undefined,
    semester: typeof req.query.semester === 'string' ? req.query.semester : undefined,
  });
  return res.json({ ok: true, periods });
});

app.post('/api/timetable', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_ADMIN_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Timetable creation requires Admin, Principal, MD, or HOD permissions.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const period = createTimetablePeriodServer(
      scope.institutionId,
      scope.environment,
      { name: req.authUser?.name || role, role },
      req.body || {}
    );
    return res.json({ ok: true, period });
  } catch (err: any) {
    const msg = err?.message || 'Unable to schedule timetable period.';
    const status = msg.toLowerCase().includes('conflict') ? 409 : 400;
    return res.status(status).json({ ok: false, error: msg });
  }
});

app.put('/api/timetable/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_ADMIN_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Timetable updates require Admin, Principal, MD, or HOD permissions.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const period = updateTimetablePeriodServer(
      scope.institutionId,
      scope.environment,
      req.params.id,
      { name: req.authUser?.name || role, role },
      req.body || {}
    );
    return res.json({ ok: true, period });
  } catch (err: any) {
    const msg = err?.message || 'Unable to update timetable slot.';
    const status = msg.toLowerCase().includes('conflict') ? 409 : 400;
    return res.status(status).json({ ok: false, error: msg });
  }
});

app.post('/api/attendance/sessions', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_TEACHING_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Creating QR attendance sessions requires Faculty, HOD, or Admin permissions.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const session = createAttendanceSessionServer(
      scope.institutionId,
      scope.environment,
      { id: req.authUser?.sub || 'USR', name: req.authUser?.name || role, role },
      req.body || {}
    );
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || role,
      actorRole: role,
      tenantId: scope.institutionId,
      action: 'FACULTYOS_QR_SESSION_OPENED',
      details: `${session.subjectCode} · ${session.periodLabel}`,
    });
    return res.json({ ok: true, session });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to create attendance session.' });
  }
});

app.post('/api/attendance/sessions/:id/qr', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_TEACHING_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Refreshing session QR tokens requires Faculty, HOD, or Admin role.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const session = rotateAttendanceSessionQrServer(scope.institutionId, scope.environment, req.params.id);
    return res.json({ ok: true, session });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to rotate QR token.' });
  }
});

app.post('/api/attendance/scan', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const scope = resolveErpScope(req, req.authUser);
    const role = (req.authUser?.role || '').toUpperCase();
    const result = scanAttendanceQrServer(scope.institutionId, scope.environment, {
      tokenString: String(req.body?.tokenString || ''),
      studentId: req.body?.studentId || (role === 'STUDENT' ? req.authUser?.sub : undefined),
      registerNumber: req.body?.registerNumber,
      studentName: req.body?.studentName || req.authUser?.name,
    });
    return res.json({ ok: true, ...result });
  } catch (err: any) {
    const msg = err?.message || 'QR attendance verification failed.';
    const status = msg.toLowerCase().includes('duplicate') ? 409 : 400;
    return res.status(status).json({ ok: false, error: msg });
  }
});

app.post('/api/attendance/manual', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_TEACHING_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Manual roll marking requires Faculty, HOD, or Admin authorization.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const record = markManualAttendanceServer(
      scope.institutionId,
      scope.environment,
      { name: req.authUser?.name || role, role },
      req.body || {}
    );
    return res.json({ ok: true, record });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to record manual attendance.' });
  }
});

app.post('/api/attendance/sessions/:id/close', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_TEACHING_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Closing attendance sessions requires Faculty, HOD, or Admin permissions.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const result = closeAttendanceSessionServer(
      scope.institutionId,
      scope.environment,
      req.params.id,
      { name: req.authUser?.name || role, role },
      req.body?.autoMarkAbsent !== false
    );
    return res.json({ ok: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to close attendance session.' });
  }
});

app.post('/api/attendance/corrections', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const scope = resolveErpScope(req, req.authUser);
    const role = (req.authUser?.role || '').toUpperCase();
    const correction = createAttendanceCorrectionServer(
      scope.institutionId,
      scope.environment,
      { name: req.authUser?.name || role, role },
      req.body || {}
    );
    return res.json({ ok: true, correction });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to submit attendance correction.' });
  }
});

app.put('/api/attendance/corrections/:id/review', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_ADMIN_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Reviewing attendance corrections requires HOD, Principal, or Admin role.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const decision = req.body?.decision === 'REJECTED' ? 'REJECTED' : 'APPROVED';
    const correction = reviewAttendanceCorrectionServer(
      scope.institutionId,
      scope.environment,
      req.params.id,
      { name: req.authUser?.name || role, role },
      decision
    );
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || role,
      actorRole: role,
      tenantId: scope.institutionId,
      action: `FACULTYOS_CORRECTION_${decision}`,
      details: `${correction.registerNumber} (${correction.originalStatus} -> ${correction.correctedStatus})`,
    });
    return res.json({ ok: true, correction });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to review correction.' });
  }
});

app.get('/api/attendance/reports', requireAuth, (req: AuthenticatedRequest, res) => {
  const scope = resolveErpScope(req, req.authUser);
  const report = buildFacultyOsReportsServer(scope.institutionId, scope.environment, 'attendance', {
    startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
    endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined,
    departmentId: typeof req.query.departmentId === 'string' ? req.query.departmentId : undefined,
    semester: typeof req.query.semester === 'string' ? req.query.semester : undefined,
    facultyId: typeof req.query.facultyId === 'string' ? req.query.facultyId : undefined,
    studentId: typeof req.query.studentId === 'string' ? req.query.studentId : undefined,
  });
  return res.json({ ok: true, report });
});

app.post('/api/faculty-attendance/check-in', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_TEACHING_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Faculty attendance check-in requires a faculty/admin account.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const log = facultyCheckInServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, log });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Faculty QR check-in failed.' });
  }
});

app.post('/api/faculty-attendance/check-out', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_TEACHING_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Faculty attendance check-out requires a faculty/admin account.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const log = facultyCheckOutServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, log });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Faculty QR check-out failed.' });
  }
});

app.get('/api/faculty-attendance/history', requireAuth, (req: AuthenticatedRequest, res) => {
  const scope = resolveErpScope(req, req.authUser);
  const report = buildFacultyOsReportsServer(scope.institutionId, scope.environment, 'faculty', {
    departmentId: typeof req.query.departmentId === 'string' ? req.query.departmentId : undefined,
    facultyId: typeof req.query.facultyId === 'string' ? req.query.facultyId : undefined,
  });
  return res.json({ ok: true, logs: report.facultyAttendance });
});

app.post('/api/staff-attendance/check-in', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const scope = resolveErpScope(req, req.authUser);
    const log = staffCheckInServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, log });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Staff QR check-in failed.' });
  }
});

app.post('/api/staff-attendance/check-out', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const scope = resolveErpScope(req, req.authUser);
    const log = staffCheckOutServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, log });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Staff QR check-out failed.' });
  }
});

app.post('/api/leaves', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const scope = resolveErpScope(req, req.authUser);
    const leaveRequest = createLeaveRequestServer(scope.institutionId, scope.environment, req.body || {});
    return res.json({ ok: true, leaveRequest });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to submit leave request.' });
  }
});

app.get('/api/leaves', requireAuth, (req: AuthenticatedRequest, res) => {
  const scope = resolveErpScope(req, req.authUser);
  const workspace = getFacultyOsWorkspaceServer(scope.institutionId, scope.environment);
  return res.json({
    ok: true,
    leaveRequests: workspace.leaveRequests,
    leaveBalances: workspace.leaveBalances,
  });
});

app.put('/api/leaves/:id/approve', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_LEAVE_APPROVER_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Leave approval requires HOD, Principal, MD, or Institution Admin role.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const leaveRequest = approveLeaveRequestServer(
      scope.institutionId,
      scope.environment,
      req.params.id,
      { name: req.authUser?.name || role, role }
    );
    appendServerAuditLog({
      actorId: req.authUser?.sub || 'USR',
      actorName: req.authUser?.name || role,
      actorRole: role,
      tenantId: scope.institutionId,
      action: `FACULTYOS_LEAVE_${leaveRequest.workflowStatus}`,
      details: `${leaveRequest.applicantName} (${leaveRequest.leaveType} · ${leaveRequest.totalDays}d)`,
    });
    return res.json({ ok: true, leaveRequest });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to approve leave request.' });
  }
});

app.put('/api/leaves/:id/reject', requireAuth, (req: AuthenticatedRequest, res) => {
  try {
    const role = (req.authUser?.role || '').toUpperCase();
    if (!FACULTYOS_LEAVE_APPROVER_ROLES.has(role)) {
      return res.status(403).json({ ok: false, error: 'Leave rejection requires HOD, Principal, MD, or Institution Admin role.' });
    }
    const scope = resolveErpScope(req, req.authUser);
    const leaveRequest = rejectLeaveRequestServer(
      scope.institutionId,
      scope.environment,
      req.params.id,
      { name: req.authUser?.name || role, role },
      String(req.body?.rejectionReason || '')
    );
    return res.json({ ok: true, leaveRequest });
  } catch (err: any) {
    return res.status(400).json({ ok: false, error: err?.message || 'Unable to reject leave request.' });
  }
});

app.post('/api/facultyos/notifications/read', requireAuth, (req: AuthenticatedRequest, res) => {
  const scope = resolveErpScope(req, req.authUser);
  const notifications = markFacultyOsNotificationsReadServer(scope.institutionId, scope.environment);
  return res.json({ ok: true, notifications });
});

app.get('/api/reports/:kind', requireAuth, (req: AuthenticatedRequest, res) => {
  const rawKind = req.params.kind;
  const kind =
    rawKind === 'institution' || rawKind === 'department' || rawKind === 'faculty' || rawKind === 'student'
      ? rawKind
      : 'institution';
  const scope = resolveErpScope(req, req.authUser);
  const report = buildFacultyOsReportsServer(scope.institutionId, scope.environment, kind, {
    startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
    endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined,
    departmentId: typeof req.query.departmentId === 'string' ? req.query.departmentId : undefined,
    semester: typeof req.query.semester === 'string' ? req.query.semester : undefined,
    facultyId: typeof req.query.facultyId === 'string' ? req.query.facultyId : undefined,
    studentId: typeof req.query.studentId === 'string' ? req.query.studentId : undefined,
  });
  return res.json({ ok: true, report });
});

// =========================================================================
// DJANGO MIGRATION AUDIT & NON-DESTRUCTIVE SANITIZED EXPORT ROUTES
// =========================================================================

function readLegacyJsonStoreSafe(filePath: string): Record<string, any> | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

const MIGRATION_ALLOWED_ROLES = new Set(['SUPER_ADMIN', 'ADMIN', 'PRINCIPAL', 'MD', 'ACADEMIC_ADMIN']);

app.get('/api/django-migration/audit', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser;
  if (!user || !MIGRATION_ALLOWED_ROLES.has(user.role)) {
    return res.status(403).json({ ok: false, error: 'Admin or leadership role required for migration audit.' });
  }

  const dataDir = path.resolve(process.cwd(), '.swanexa-data');
  const stores: Array<{
    fileName: string;
    sizeBytes: number;
    sha256: string;
    collections: Record<string, number>;
  }> = [];

  const totals = {
    filesAudited: 0,
    users: 0,
    scryptCompatibleUsers: 0,
    auditLogs: 0,
    tenants: 0,
    feeRecords: 0,
    erpRecords: 0,
    facultyOsScopes: 0,
    courseTimetableRecords: 0,
  };

  if (fs.existsSync(dataDir)) {
    const files = fs.readdirSync(dataDir).filter((f) => f.endsWith('.json')).sort();
    for (const fileName of files) {
      const fullPath = path.join(dataDir, fileName);
      const buf = fs.readFileSync(fullPath);
      const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
      const parsed = readLegacyJsonStoreSafe(fullPath) || {};
      const collections: Record<string, number> = {};

      if (fileName === 'auth_users.json') {
        const users = Array.isArray(parsed.users) ? parsed.users : [];
        const logs = Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [];
        const scryptCount = users.filter((u: any) => u?.passwordSalt && u?.passwordHash).length;
        collections.users = users.length;
        collections.auditLogs = logs.length;
        collections.scryptCompatibleUsers = scryptCount;
        totals.users += users.length;
        totals.scryptCompatibleUsers += scryptCount;
        totals.auditLogs += logs.length;
      } else if (fileName === 'saas_store.json') {
        const tenants = Array.isArray(parsed.tenants) ? parsed.tenants : [];
        collections.tenants = tenants.length;
        collections.trialRequests = Array.isArray(parsed.trialRequests) ? parsed.trialRequests.length : 0;
        collections.quoteEnquiries = Array.isArray(parsed.quoteEnquiries) ? parsed.quoteEnquiries.length : 0;
        collections.emailLogs = Array.isArray(parsed.emailLogs) ? parsed.emailLogs.length : 0;
        totals.tenants += tenants.length;
      } else if (fileName === 'fees_store.json') {
        for (const [k, v] of Object.entries(parsed)) {
          if (Array.isArray(v)) {
            collections[k] = v.length;
            totals.feeRecords += v.length;
          }
        }
      } else if (fileName === 'erp_modules_store.json') {
        for (const [k, v] of Object.entries(parsed)) {
          if (Array.isArray(v)) {
            collections[k] = v.length;
            totals.erpRecords += v.length;
          }
        }
      } else if (fileName === 'course_timetable_store.json') {
        for (const bucket of ['production', 'demo']) {
          const sub = parsed[bucket];
          if (sub && typeof sub === 'object') {
            for (const [k, v] of Object.entries(sub)) {
              if (Array.isArray(v)) {
                collections[`${bucket}.${k}`] = v.length;
                totals.courseTimetableRecords += v.length;
              }
            }
          }
        }
      } else if (fileName === 'faculty_os_store.json') {
        const datasets = parsed.datasets && typeof parsed.datasets === 'object' ? parsed.datasets : {};
        totals.facultyOsScopes = Object.keys(datasets).length;
        for (const [scopeKey, ds] of Object.entries(datasets)) {
          if (ds && typeof ds === 'object') {
            const count = Object.values(ds as Record<string, any>).reduce(
              (acc, val) => acc + (Array.isArray(val) ? val.length : 0),
              0
            );
            collections[scopeKey] = count;
          }
        }
      } else {
        for (const [k, v] of Object.entries(parsed)) {
          if (Array.isArray(v)) collections[k] = v.length;
        }
      }

      totals.filesAudited += 1;
      stores.push({
        fileName,
        sizeBytes: buf.length,
        sha256,
        collections,
      });
    }
  }

  return res.json({
    ok: true,
    generatedAt: new Date().toISOString(),
    readOnly: true,
    totals,
    stores,
    djangoAppsCount: 11,
    postgresTablesCount: 27,
    schemaReconciliations: [
      {
        area: 'faculty (001_course_timetable vs 003_facultyos)',
        legacyConflict: 'Duplicate table name with differing employee_code/employee_id & weekly hour columns.',
        postgresResolution:
          'Unified into faculty_profiles preserving weekly_target_hours, max_weekly_hours & qr_badge_code.',
      },
      {
        area: 'classrooms (001_course_timetable vs 003_facultyos)',
        legacyConflict: 'Separated campus/department attributes across migrations.',
        postgresResolution: 'Unified into classrooms with campus_id, department_id, room_code, building & capacity.',
      },
      {
        area: 'auth_users passwordHash & passwordSalt (serverAuth.ts)',
        legacyConflict: 'Node crypto.scryptSync 64-byte hex digests incompatible with stock Django PBKDF2.',
        postgresResolution: 'SwanexaScryptPasswordHasher verifies scrypt_legacy$<salt>$<hash> and upgrades on login.',
      },
    ],
  });
});

app.get('/api/django-migration/export-bundle', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = req.authUser;
  if (!user || !MIGRATION_ALLOWED_ROLES.has(user.role)) {
    return res.status(403).json({ ok: false, error: 'Admin or leadership role required.' });
  }

  const isPlatformSuperAdmin = user.role === 'SUPER_ADMIN' && !user.isDemo;
  const targetTenantId = user.tenantId;
  const dataDir = path.resolve(process.cwd(), '.swanexa-data');

  const authStore = readLegacyJsonStoreSafe(path.join(dataDir, 'auth_users.json')) || {};
  const saasStore = readLegacyJsonStoreSafe(path.join(dataDir, 'saas_store.json')) || {};

  const sanitizedUsers = (Array.isArray(authStore.users) ? authStore.users : [])
    .filter((u: any) => isPlatformSuperAdmin || u.tenantId === targetTenantId)
    .map(
      ({
        passwordHash: _ph,
        passwordSalt: _ps,
        verificationTokenHash: _vth,
        resetTokenHash: _rth,
        emailChangeTokenHash: _ect,
        ...safeUser
      }: any) => safeUser
    );

  const scopedTenants = (Array.isArray(saasStore.tenants) ? saasStore.tenants : []).filter(
    (t: any) => isPlatformSuperAdmin || t.id === targetTenantId
  );

  return res.json({
    ok: true,
    bundle: {
      exportedAt: new Date().toISOString(),
      scope: isPlatformSuperAdmin ? 'PLATFORM_ALL_TENANTS' : `TENANT:${targetTenantId}`,
      note: 'Sanitized JSON preview; run manage.py migrate_from_legacy on backend host for cryptographic scrypt migration.',
      tenants: scopedTenants,
      users: sanitizedUsers,
    },
  });
});

// Welcome Email Template
const WELCOME_EMAIL_TEMPLATE = `
<!DOCTYPE html>
<html>
<head>
<style>
  body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #333; margin: 0; padding: 0; }
  .container { max-width: 600px; margin: 20px auto; padding: 0; border: 1px solid #e0e0e0; border-radius: 8px; overflow: hidden; }
  .header { background-color: #003366; color: #ffffff; padding: 30px; text-align: center; }
  .content { padding: 30px; background-color: #ffffff; }
  .footer { text-align: center; font-size: 12px; color: #777; padding: 20px; background-color: #f9f9f9; }
  .button { display: inline-block; padding: 14px 28px; background-color: #003366; color: #ffffff !important; text-decoration: none; border-radius: 6px; margin-top: 25px; font-weight: bold; }
  ul { padding-left: 20px; }
  li { margin-bottom: 10px; }
</style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1 style="margin: 0;">Swanaya Media Academy</h1>
    </div>
    <div class="content">
      <p>Dear {{studentName}},</p>
      <p>Congratulations! You have successfully registered for the <strong>{{courseName}}</strong> at Swanaya Media Academy.</p>
      <p>We are thrilled to have you join our community of media professionals and tech innovators. Your journey towards mastering {{courseCategory}} begins now.</p>
      <p>Our LMS portal is your gateway to:
        <ul>
          <li>Accessing course materials and schedules</li>
          <li>Attending examinations and viewing results</li>
          <li>Tracking your learning progress</li>
          <li>Downloading your certificates</li>
        </ul>
      </p>
      <p style="text-align: center;">
        <a href="{{portalUrl}}" class="button">Go to Student Dashboard</a>
      </p>
      <p>If you have any questions, feel free to reply to this email or contact our academic support desk.</p>
      <p>Best regards,<br/><strong>The Swanaya Media Academy Team</strong></p>
    </div>
    <div class="footer">
      &copy; 2024 Swanaya Media Academy. All rights reserved.<br/>
      Premium EdTech & Media Science Institute
    </div>
  </div>
</body>
</html>
`;

app.post('/api/admissions/submit', (req, res) => {
  const { leadData } = req.body || {};

  if (!leadData || !leadData.name || !leadData.email || !leadData.phone) {
    return res.status(400).json({
      success: false,
      error: 'Please fill in your name, email address, and phone number.',
    });
  }

  return res.json({
    success: true,
    verifiedAt: new Date().toISOString(),
  });
});

// Express route to handle registration welcome emails
app.post('/api/registrations/welcome', async (req, res) => {
  try {
    const { studentName, studentEmail, courseTitle, courseCategory } = req.body;
    const emailHtml = WELCOME_EMAIL_TEMPLATE
      .replace('{{studentName}}', studentName || 'Student')
      .replace('{{courseName}}', courseTitle || 'Selected Course')
      .replace('{{courseCategory}}', courseCategory || 'Media Science')
      .replace('{{portalUrl}}', 'http://localhost:3000');

    const mailInfo = await transporter.sendMail({
      from: '"Swanaya Media Academy" <noreply@swanayamedia.com>',
      to: studentEmail || 'student@swanayamedia.com',
      subject: `Welcome to ${courseTitle || 'Swanaya Media Academy'}`,
      html: emailHtml,
    });

    const parsed = typeof mailInfo.message === 'string' ? JSON.parse(mailInfo.message) : mailInfo;
    console.log(`[Email] Registration welcome email sent to ${studentEmail || 'student'}`);
    return res.json({ success: true, messageId: parsed.messageId || 'SENT' });
  } catch (err: any) {
    console.error('Error in /api/registrations/welcome:', err);
    return res.status(500).json({ error: err.message });
  }
});

// Vite middleware integration & WebSocket server for full-stack dev/prod execution
async function startServer() {
  await startPythonDatabaseEngine();
  await initNeonPostgresSchema().then((r) => {
    if (r.initialized) {
      console.log('[Neon Postgres] Schema verified and ready.');
    }
  }).catch(() => undefined);

  const httpServer = http.createServer(app);
  const facilityWss = new WebSocketServer({ noServer: true });
  const facilityWsClients = new Map<WebSocket, { organizationId: string; userId: string }>();

  facilityWss.on('connection', (ws) => {
    const authTimer = setTimeout(() => {
      if (!facilityWsClients.has(ws) && ws.readyState === WebSocket.OPEN) {
        ws.close(4001, 'Authentication timeout');
      }
    }, 5000);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg?.type === 'AUTH' && typeof msg.token === 'string') {
          const session = verifyAuthToken(msg.token);
          if (!session) {
            clearTimeout(authTimer);
            ws.close(4001, 'Invalid session token');
            return;
          }
          clearTimeout(authTimer);
          const orgId = session.tenantId || 'ten-swanaya-academy';
          facilityWsClients.set(ws, { organizationId: orgId, userId: session.sub });
          ws.send(JSON.stringify({ type: 'AUTH_OK', organizationId: orgId }));
          return;
        }
        if (msg?.type === 'PING' && facilityWsClients.has(ws)) {
          ws.send(JSON.stringify({ type: 'PONG', timestamp: new Date().toISOString() }));
        }
      } catch {
        // Ignore malformed frames
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimer);
      facilityWsClients.delete(ws);
    });
    ws.on('error', () => {
      clearTimeout(authTimer);
      facilityWsClients.delete(ws);
    });
  });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const reqPath = new URL(request.url || '/', 'http://localhost').pathname;
      if (reqPath !== '/ws/facilities') {
        return;
      }
      facilityWss.handleUpgrade(request, socket, head, (ws) => {
        facilityWss.emit('connection', ws, request);
      });
    } catch {
      socket.destroy();
    }
  });

  const broadcastFacilityEvent: FacilityEventBroadcaster = (organizationId, payload) => {
    const serialized = JSON.stringify({ type: 'FACILITY_EVENT', organizationId, ...payload });
    for (const [client, meta] of facilityWsClients.entries()) {
      if (meta.organizationId === organizationId && client.readyState === WebSocket.OPEN) {
        try {
          client.send(serialized);
        } catch {
          // Socket close listener handles cleanup
        }
      }
    }
  };

  app.use('/api/neon', createNeonRouter());
  app.use('/api/google-calendar', createGoogleCalendarRouter());
  app.use('/api', createFacilityApiRouter(callPythonDb, broadcastFacilityEvent));
  app.use('/api/v1', createV1ApiRouter(callPythonDb));

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Express + WS server running on http://0.0.0.0:${PORT} (Python SQLite DB active on 127.0.0.1:${PYTHON_DB_PORT})`);
  });
}

startServer();
