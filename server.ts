import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue, Timestamp, QuerySnapshot } from 'firebase-admin/firestore';
import nodemailer from 'nodemailer';
import fs from 'fs';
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
} from './serverSaas.ts';
import {
  authenticateUserWithPassword,
  registerAccountOnServer,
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

dotenv.config();

// Initialize Firebase Admin
const firebaseConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
let appletConfig: any = {};
if (fs.existsSync(firebaseConfigPath)) {
  appletConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));
}

let db: any = null;
let adminApp: any = null;
try {
  adminApp = initializeApp({
    credential: applicationDefault(),
    projectId: appletConfig.projectId
  });
  db = appletConfig.firestoreDatabaseId ? getFirestore(adminApp, appletConfig.firestoreDatabaseId) : getFirestore(adminApp);
} catch (error) {
  try {
    db = appletConfig.firestoreDatabaseId ? getFirestore(appletConfig.firestoreDatabaseId) : getFirestore();
  } catch (e) {
    console.log('Firebase Admin Firestore fallback note:', e);
  }
}

// Email Transporter (logs structured MIME/JSON messages cleanly in dev; supports SMTP if configured)
const transporter = nodemailer.createTransport({
  jsonTransport: true
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;

app.use(express.json({ limit: '10mb' }));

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
  return res.json({ ok: true, token: result.token, user: result.user });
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

app.post('/api/auth/firebase-exchange', async (req, res) => {
  try {
    const { idToken, tenantId, roleHint } = req.body || {};
    if (!idToken || typeof idToken !== 'string') {
      return res.status(400).json({ ok: false, error: 'Missing Firebase ID token.' });
    }
    const decoded = await (adminApp ? getAuth(adminApp) : getAuth()).verifyIdToken(idToken);
    const email = (decoded.email || '').toLowerCase();
    let role: ServerUserRole = 'STUDENT';
    if (email === 'swanayamediaenterprisesadmins@gmail.com') {
      role = 'SUPER_ADMIN';
    } else if (email === 'aadithyan@swanayamedia.com') {
      role = 'MD';
    } else if (roleHint && typeof roleHint === 'string') {
      role = roleHint.toUpperCase() as ServerUserRole;
    }

    const token = signAuthToken({
      sub: decoded.uid,
      username: email.split('@')[0] || decoded.uid.slice(0, 8),
      email,
      name: decoded.name || email,
      role,
      tenantId: typeof tenantId === 'string' && tenantId.trim() ? tenantId.trim() : 'ten-swanaya-academy',
      isDemo: false,
    });

    return res.json({ ok: true, token, role });
  } catch (err: any) {
    return res.status(401).json({ ok: false, error: err?.message || 'Unable to verify Firebase session.' });
  }
});

// =========================================================================
// MULTIMODAL CHATGPT ASTRA STUDENT SUPPORT ROUTE (@google/genai)
// =========================================================================

app.post('/api/ai/chat', async (req, res) => {
  try {
    const { messages, userRole, courseContext, institutionName, imageDataUrl, imageUrl } = req.body || {};

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY is missing on the server. Please check settings.'
      });
    }

    const ai = new GoogleGenAI({
      apiKey: apiKey,
      httpOptions: {
        headers: {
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

    const candidateModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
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

// =========================================================================
// SWANNEXA AI — COURSE + TIMETABLE MANAGEMENT SYSTEM API
// =========================================================================

const TIMETABLE_EDITOR_ROLES = new Set([
  'SUPER_ADMIN',
  'MD',
  'PRINCIPAL',
  'HOD',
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
  if (!TIMETABLE_EDITOR_ROLES.has(role)) {
    return res.status(403).json({ error: 'Students and Parents have read-only access to timetables.' });
  }
  const { institutionId, environment, entry } = req.body || {};
  const scope = resolveTimetableMutationScope(req.authUser, institutionId, environment);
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
  if (!TIMETABLE_EDITOR_ROLES.has(role)) {
    return res.status(403).json({ error: 'Forbidden: Only faculty, trainers, HODs, and admins can modify schedules.' });
  }
  const { institutionId, environment, updates } = req.body || {};
  const scope = resolveTimetableMutationScope(req.authUser, institutionId, environment);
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
  if (!TIMETABLE_EDITOR_ROLES.has(role)) {
    return res.status(403).json({ error: 'Forbidden: Substitute allocation requires faculty/admin privileges.' });
  }
  const { institutionId, environment, substituteTeacherId, reason } = req.body || {};
  const scope = resolveTimetableMutationScope(req.authUser, institutionId, environment);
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
  if (!TIMETABLE_EDITOR_ROLES.has(role)) {
    return res.status(403).json({ error: 'Forbidden: Insufficient permissions for timetable workflow.' });
  }
  const { institutionId, environment, educationType, action, entryIds, remarks } = req.body || {};
  const scope = resolveTimetableMutationScope(req.authUser, institutionId, environment);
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
  if (!['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'ADMIN', 'ACADEMIC_ADMIN', 'TRAINER'].includes(role)) {
    return res.status(403).json({ error: 'Forbidden: Deletion requires HOD, Trainer, Principal, or Admin role.' });
  }
  const institutionId = typeof req.query.institutionId === 'string' ? req.query.institutionId : undefined;
  const environment = typeof req.query.environment === 'string' ? req.query.environment : undefined;
  const scope = resolveTimetableMutationScope(req.authUser, institutionId, environment);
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
  if (!['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'ADMIN', 'ACADEMIC_ADMIN'].includes(role)) {
    return res.status(403).json({ error: 'Forbidden: Only institutional coordinators or admins may configure bell schedules.' });
  }
  const { institutionId, environment, updates } = req.body || {};
  const scope = resolveTimetableMutationScope(req.authUser, institutionId, environment);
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
  if (!TIMETABLE_EDITOR_ROLES.has(role)) {
    return res.status(403).json({ error: 'Forbidden: Academic staff role required to create curriculum records.' });
  }
  const { institutionId, environment, record } = req.body || {};
  const scope = resolveTimetableMutationScope(req.authUser, institutionId, environment);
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

// "Cloud Function" Listener - Watches for new registrations
function setupRegistrationTrigger() {
  // If running without Google Cloud Application Default Credentials (ADC) or db is unavailable,
  // do not open long-polling gRPC streams that cause retry-exhaustion crashes in dev.
  if (!process.env.GOOGLE_APPLICATION_CREDENTIALS || !db) {
    console.log('[Server] Registration background trigger: Operating in dev mode without ADC credentials. Welcome emails routed via /api/registrations/welcome.');
    return;
  }

  try {
    const startTime = Date.now();

    db.collection('registrations')
      .where('createdAt', '>=', Timestamp.fromMillis(startTime))
      .onSnapshot(async (snapshot: QuerySnapshot) => {
        for (const change of snapshot.docChanges()) {
          if (change.type === 'added') {
            const registrationData = change.doc.data();
            const registrationId = change.doc.id;

            try {
              console.log(`New registration detected: ${registrationId}. Triggering welcome sequence...`);

              // 1. Fetch student details
              const studentDoc = await db.collection('users').doc(registrationData.studentId).get();
              if (!studentDoc.exists) {
                console.error(`Student ${registrationData.studentId} not found for registration ${registrationId}`);
                continue;
              }
              const student = studentDoc.data();

              // 2. Fetch course details
              const courseDoc = await db.collection('courses').doc(registrationData.courseId).get();
              const course = courseDoc.exists ? courseDoc.data() : { title: 'Selected Course', category: 'Media Science' };

              // 3. Prepare Email
              const emailHtml = WELCOME_EMAIL_TEMPLATE
                .replace('{{studentName}}', student?.name || 'Student')
                .replace('{{courseName}}', course?.title || 'Selected Course')
                .replace('{{courseCategory}}', course?.category || 'Media Science')
                .replace('{{portalUrl}}', 'http://localhost:3000');

              // 4. Send Email
              const mailInfo = await transporter.sendMail({
                from: '"Swanaya Media Academy" <noreply@swanayamedia.com>',
                to: student?.email,
                subject: `Welcome to ${course?.title} - Swanaya Media Academy`,
                html: emailHtml,
              });

              console.log(`Welcome email sent to ${student?.email}. Message ID: ${JSON.parse(mailInfo.message).messageId}`);

              // 5. Log to Audit Ledger
              await db.collection('audit_ledger').add({
                event: 'STUDENT_REGISTRATION_WELCOME_EMAIL',
                timestamp: FieldValue.serverTimestamp(),
                actorId: 'SYSTEM',
                details: {
                  registrationId,
                  studentId: registrationData.studentId,
                  studentEmail: student?.email,
                  courseId: registrationData.courseId,
                  courseTitle: course?.title,
                  emailMessageId: JSON.parse(mailInfo.message).messageId
                }
              });

              console.log(`Audit log created for registration ${registrationId}`);

            } catch (error) {
              console.error(`Error in registration trigger for ${registrationId}:`, error);
            }
          }
        }
      }, (error: Error) => {
        console.warn('Registration trigger listener note:', error.message);
      });
  } catch (err: any) {
    console.warn('Could not initialize registration background listener:', err?.message);
  }
}

// Vite middleware integration for full-stack dev execution
async function startServer() {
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Express server running on http://0.0.0.0:${PORT}`);
    
    // Start the background trigger
    setupRegistrationTrigger();
  });
}

startServer();
