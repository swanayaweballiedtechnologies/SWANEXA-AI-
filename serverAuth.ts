/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response, NextFunction } from 'express';

export type ServerUserRole =
  | 'SUPER_ADMIN'
  | 'MD'
  | 'PRINCIPAL'
  | 'HOD'
  | 'ADMIN'
  | 'ACADEMIC_ADMIN'
  | 'EXAM_CONTROLLER'
  | 'COURSE_DIRECTOR'
  | 'INSTRUCTOR'
  | 'TRAINER'
  | 'TUTOR'
  | 'EVENT_COORDINATOR'
  | 'OFFICE_STAFF'
  | 'STUDENT'
  | 'ALUMNI'
  | 'REVIEWER'
  | 'FINANCE'
  | 'COUNSELLOR'
  | 'CAREER'
  | 'EMPLOYER'
  | 'PARENT';

export interface StoredAuthUser {
  id: string;
  username: string;
  email: string;
  name: string;
  role: ServerUserRole;
  tenantId: string;
  passwordSalt: string;
  passwordHash: string;
  isDemo?: boolean;
  department?: string;
  phone?: string;
  whatsappPhone?: string;
  preferredCourseId?: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
}

export interface ServerAuditEvent {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  tenantId: string;
  action: string;
  details: string;
  timestamp: string;
}

interface AuthStoreFile {
  users: StoredAuthUser[];
  auditLogs: ServerAuditEvent[];
}

export interface AuthTokenPayload {
  jti: string;
  sub: string;
  username: string;
  email: string;
  name: string;
  role: ServerUserRole;
  tenantId: string;
  isDemo: boolean;
  exp: number;
}

const DATA_DIR = path.resolve(process.cwd(), '.swanexa-data');
const AUTH_STORE_PATH = path.join(DATA_DIR, 'auth_users.json');

// Session signing secret held in memory fallback if env var not configured
const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');
function getTokenSecret(): string {
  return process.env.AUTH_TOKEN_SECRET || EPHEMERAL_SECRET;
}

// Active revoked JWT/token IDs in memory
const revokedJtis = new Set<string>();

export function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHash, 'hex');
    if (derived.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

function timingSafeEqualString(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

export function signAuthToken(payload: Omit<AuthTokenPayload, 'jti' | 'exp'>, ttlHours = 12): string {
  const fullPayload: AuthTokenPayload = {
    ...payload,
    jti: crypto.randomUUID(),
    exp: Date.now() + ttlHours * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getTokenSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyAuthToken(token: string): AuthTokenPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', getTokenSecret()).update(encoded).digest('base64url');
    if (!timingSafeEqualString(sig, expectedSig)) return null;
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as AuthTokenPayload;
    if (!payload || !payload.sub || !payload.exp || payload.exp < Date.now()) {
      return null;
    }
    if (revokedJtis.has(payload.jti)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export function revokeAuthToken(token: string) {
  const parsed = verifyAuthToken(token);
  if (parsed?.jti) {
    revokedJtis.add(parsed.jti);
  }
}

// Pre-seeded synthetic demo accounts (distinct isolated demo sandbox only)
export const DEMO_SANDBOX_TENANT_ID = 'ten-demo-sandbox';

export interface DemoPersonaSpec {
  id: string;
  username: string;
  email: string;
  name: string;
  role: ServerUserRole;
  department?: string;
  description: string;
  demoPasscode: string;
}

export const SYNTHETIC_DEMO_PERSONAS: DemoPersonaSpec[] = [
  {
    id: 'demo-principal',
    username: 'demo.principal',
    email: 'principal@demo.swanexa.edu',
    name: 'Dr. Kavitha Nair (Demo Principal)',
    role: 'PRINCIPAL',
    department: 'Institutional Governance',
    description: 'Executive campus metrics, accreditation KPIs, exam approvals & BI analytics.',
    demoPasscode: 'Demo@2026',
  },
  {
    id: 'demo-hod',
    username: 'demo.hod',
    email: 'hod.cs@demo.swanexa.edu',
    name: 'Prof. Arvind Krishnan (Demo HOD)',
    role: 'HOD',
    department: 'Computer Science & Media Engineering',
    description: 'Department syllabus verification, faculty timetable loads & student escalations.',
    demoPasscode: 'Demo@2026',
  },
  {
    id: 'demo-admin',
    username: 'demo.admin',
    email: 'admin@demo.swanexa.edu',
    name: 'Naveen Menon (Demo Institution Admin)',
    role: 'ADMIN',
    department: 'Campus Administration',
    description: 'Complete student registry, batch management, course setup & front-page builder.',
    demoPasscode: 'Demo@2026',
  },
  {
    id: 'demo-faculty',
    username: 'demo.faculty',
    email: 'faculty@demo.swanexa.edu',
    name: 'Prof. Ananya Deshmukh (Demo Faculty)',
    role: 'INSTRUCTOR',
    department: 'AI & Full-Stack Engineering',
    description: 'Hourly attendance marking, MCQ exam builder, assignments & grade evaluation.',
    demoPasscode: 'Demo@2026',
  },
  {
    id: 'demo-trainer',
    username: 'demo.trainer',
    email: 'trainer@demo.swanexa.edu',
    name: 'Rohan Varma (Demo Academy Trainer)',
    role: 'TRAINER',
    department: 'Production Studio & Labs',
    description: 'Hands-on cohort workshops, studio rubrics, live capstone labs & industry readiness.',
    demoPasscode: 'Demo@2026',
  },
  {
    id: 'demo-student',
    username: 'demo.student',
    email: 'student@demo.swanexa.edu',
    name: 'Aisha Thomas (Demo Student)',
    role: 'STUDENT',
    department: 'B.Sc AI & Media Engineering',
    description: 'Study classroom, ChatGPT Astra multimodal tutor, timetables, exams & QR attendance.',
    demoPasscode: 'Demo@2026',
  },
  {
    id: 'demo-parent',
    username: 'demo.parent',
    email: 'parent@demo.swanexa.edu',
    name: 'Rajesh Thomas (Demo Parent)',
    role: 'PARENT',
    department: 'Guardian Oversight',
    description: 'Ward attendance register tracking, marksheets, and fee installment statements.',
    demoPasscode: 'Demo@2026',
  },
  {
    id: 'demo-finance',
    username: 'demo.finance',
    email: 'finance@demo.swanexa.edu',
    name: 'Meera Iyer (Demo Finance Officer)',
    role: 'FINANCE',
    department: 'Accounts & Fee Ledger',
    description: 'Receivables KPI dashboard, student invoices & simulated receipt logging.',
    demoPasscode: 'Demo@2026',
  },
  {
    id: 'demo-exam-controller',
    username: 'demo.controller',
    email: 'coe@demo.swanexa.edu',
    name: 'Dr. Ramesh Pillai (Exam Controller)',
    role: 'EXAM_CONTROLLER',
    department: 'Controller of Examinations',
    description: 'Exam hall seat allocation, invigilation allocation, marks lock & results validation.',
    demoPasscode: 'Demo@2026',
  },
  {
    id: 'demo-course-director',
    username: 'demo.director',
    email: 'director.acad@demo.swanexa.edu',
    name: 'Prof. Deepa Krishnan (Course Director)',
    role: 'COURSE_DIRECTOR',
    department: 'Curriculum & Syllabus Design',
    description: 'Program architecture, online syllabus creator & CO-PO outcomes mapping.',
    demoPasscode: 'Demo@2026',
  },
  {
    id: 'demo-tutor',
    username: 'demo.tutor',
    email: 'tutor@demo.swanexa.edu',
    name: 'Suresh Menon (Class Tutor)',
    role: 'TUTOR',
    department: 'B.Sc AI & Media Engineering',
    description: 'First-stage bonafide verification, mentoring & semester attendance progress.',
    demoPasscode: 'Demo@2026',
  },
  {
    id: 'demo-office',
    username: 'demo.office',
    email: 'office@demo.swanexa.edu',
    name: 'Lakshmi Devi (Office Superintendent)',
    role: 'OFFICE_STAFF',
    department: 'Administrative Registry',
    description: 'Official letter processing, certificate registry & venue resource scheduling.',
    demoPasscode: 'Demo@2026',
  },
  {
    id: 'demo-events',
    username: 'demo.events',
    email: 'events@demo.swanexa.edu',
    name: 'Karthik Rao (Event Coordinator)',
    role: 'EVENT_COORDINATOR',
    department: 'Campus Life & Cultural Affairs',
    description: 'Institutional events, registrations, budgets, venue bookings & certificates.',
    demoPasscode: 'Demo@2026',
  },
  {
    id: 'demo-employer',
    username: 'demo.employer',
    email: 'talent@apexlabs.io',
    name: 'Neha Kapoor (Recruiting Partner)',
    role: 'EMPLOYER',
    department: 'Campus Placement Drive',
    description: 'Review verified Student Intelligence Passports & shortlist campus talent.',
    demoPasscode: 'Demo@2026',
  },
  {
    id: 'demo-alumni',
    username: 'demo.alumni',
    email: 'alumni@demo.swanexa.edu',
    name: 'Aravind Nair (Alumni Scholar)',
    role: 'ALUMNI',
    department: 'Class of 2025 · Media Tech',
    description: 'Alumni placement network, mentorship & verified credential access.',
    demoPasscode: 'Demo@2026',
  },
];

function buildInitialAuthStore(): AuthStoreFile {
  const now = new Date().toISOString();
  const demoUsers: StoredAuthUser[] = SYNTHETIC_DEMO_PERSONAS.map((persona) => {
    const { salt, hash } = hashPassword(persona.demoPasscode);
    return {
      id: persona.id,
      username: persona.username,
      email: persona.email,
      name: persona.name,
      role: persona.role,
      tenantId: DEMO_SANDBOX_TENANT_ID,
      passwordSalt: salt,
      passwordHash: hash,
      isDemo: true,
      department: persona.department,
      status: 'ACTIVE',
      createdAt: now,
    };
  });

  return {
    users: demoUsers,
    auditLogs: [
      {
        id: `sa-log-init-${Date.now()}`,
        actorId: 'SYSTEM',
        actorName: 'SWANNEXA Security Engine',
        actorRole: 'SYSTEM',
        tenantId: 'global',
        action: 'AUTH_STORE_INITIALIZED',
        details: 'Initialized scrypt password store & synthetic demo sandbox personas.',
        timestamp: now,
      },
    ],
  };
}

function readAuthStore(): AuthStoreFile {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(AUTH_STORE_PATH)) {
      const initial = buildInitialAuthStore();
      fs.writeFileSync(AUTH_STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(AUTH_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const existingUsers: StoredAuthUser[] = Array.isArray(parsed.users) ? parsed.users : [];
    const existingLogs: ServerAuditEvent[] = Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [];

    // Additive check: ensure any new synthetic demo persona exists without overwriting production records
    let updated = false;
    const mergedUsers = [...existingUsers];
    for (const persona of SYNTHETIC_DEMO_PERSONAS) {
      if (!mergedUsers.some((u) => u.id === persona.id)) {
        const { salt, hash } = hashPassword(persona.demoPasscode);
        mergedUsers.push({
          id: persona.id,
          username: persona.username,
          email: persona.email,
          name: persona.name,
          role: persona.role,
          tenantId: DEMO_SANDBOX_TENANT_ID,
          passwordSalt: salt,
          passwordHash: hash,
          isDemo: true,
          department: persona.department,
          status: 'ACTIVE',
          createdAt: new Date().toISOString(),
        });
        updated = true;
      }
    }

    const store: AuthStoreFile = { users: mergedUsers, auditLogs: existingLogs };
    if (updated) {
      fs.writeFileSync(AUTH_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
    }
    return store;
  } catch (err) {
    console.warn('[Auth Store] Fallback seed:', err);
    return buildInitialAuthStore();
  }
}

function writeAuthStore(store: AuthStoreFile) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(AUTH_STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Auth Store] Could not write to disk:', err);
  }
}

export function appendServerAuditLog(event: Omit<ServerAuditEvent, 'id' | 'timestamp'>) {
  const store = readAuthStore();
  const entry: ServerAuditEvent = {
    ...event,
    id: `sa-log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
  };
  store.auditLogs = [entry, ...store.auditLogs].slice(0, 300);
  writeAuthStore(store);
  return entry;
}

export function getServerAuditLogs(tenantId?: string) {
  const store = readAuthStore();
  if (!tenantId || tenantId === 'ALL') return store.auditLogs;
  return store.auditLogs.filter((l) => l.tenantId === tenantId || l.tenantId === 'global');
}

export function sanitizeUserForClient(user: StoredAuthUser) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    name: user.name,
    role: user.role,
    tenantId: user.tenantId,
    isDemo: Boolean(user.isDemo),
    department: user.department,
    phone: user.phone,
    whatsappPhone: user.whatsappPhone,
    preferredCourseId: user.preferredCourseId,
    status: user.status,
    isVerified: true,
    createdAt: user.createdAt.split('T')[0],
  };
}

export function registerAccountOnServer(payload: {
  name: string;
  username: string;
  email: string;
  password: string;
  role?: string;
  tenantId?: string;
  phone?: string;
  whatsappPhone?: string;
  preferredCourseId?: string;
  allowInstitutionLeadership?: boolean;
}) {
  const store = readAuthStore();
  const cleanUsername = typeof payload.username === 'string' ? payload.username.trim().toLowerCase() : '';
  const cleanEmail = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const cleanName = typeof payload.name === 'string' ? payload.name.trim() : '';
  const passwordStr = typeof payload.password === 'string' ? payload.password : '';

  if (!cleanName || !cleanUsername || !cleanEmail || !passwordStr || passwordStr.length < 6) {
    return {
      ok: false as const,
      status: 400,
      error: 'Name, username, valid email, and a password of at least 6 characters are required.',
    };
  }

  // Strictly block self-registration into privileged platform/executive roles unless provisioned via leadership onboarding
  const allowedSelfRoles: ServerUserRole[] = [
    'STUDENT',
    'INSTRUCTOR',
    'TRAINER',
    'TUTOR',
    'COUNSELLOR',
    'PARENT',
    'REVIEWER',
    'ALUMNI',
    'FINANCE',
    'CAREER',
    'EMPLOYER',
    'EVENT_COORDINATOR',
    'OFFICE_STAFF',
    'COURSE_DIRECTOR',
    'EXAM_CONTROLLER',
    'HOD',
  ];
  if (payload.allowInstitutionLeadership) {
    allowedSelfRoles.push('PRINCIPAL', 'MD', 'ADMIN', 'ACADEMIC_ADMIN');
  }
  const requestedRole = (payload.role || 'STUDENT').toUpperCase() as ServerUserRole;
  const safeRole: ServerUserRole = allowedSelfRoles.includes(requestedRole) ? requestedRole : 'STUDENT';
  const tenantId = payload.tenantId?.trim() || 'ten-swanaya-academy';

  const conflict = store.users.find(
    (u) =>
      u.tenantId === tenantId &&
      (u.username.toLowerCase() === cleanUsername || u.email.toLowerCase() === cleanEmail)
  );
  if (conflict) {
    return {
      ok: false as const,
      status: 409,
      error: 'An account with this username or email already exists for this institution.',
    };
  }

  const { salt, hash } = hashPassword(payload.password);
  const newUser: StoredAuthUser = {
    id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    username: cleanUsername,
    email: cleanEmail,
    name: cleanName,
    role: safeRole,
    tenantId,
    passwordSalt: salt,
    passwordHash: hash,
    isDemo: false,
    phone: payload.phone?.trim(),
    whatsappPhone: payload.whatsappPhone?.trim() || payload.phone?.trim(),
    preferredCourseId: payload.preferredCourseId?.trim(),
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
  };

  store.users.push(newUser);
  writeAuthStore(store);

  appendServerAuditLog({
    actorId: newUser.id,
    actorName: newUser.name,
    actorRole: newUser.role,
    tenantId,
    action: 'ACCOUNT_REGISTERED',
    details: `Registered ${newUser.username} (${newUser.role})`,
  });

  const token = signAuthToken({
    sub: newUser.id,
    username: newUser.username,
    email: newUser.email,
    name: newUser.name,
    role: newUser.role,
    tenantId: newUser.tenantId,
    isDemo: false,
  });

  return {
    ok: true as const,
    token,
    user: sanitizeUserForClient(newUser),
  };
}

export function authenticateUserWithPassword(payload: {
  usernameOrEmail: string;
  password: string;
  tenantId?: string;
}) {
  const store = readAuthStore();
  const cleanId = (payload.usernameOrEmail || '').trim().toLowerCase();
  const pwd = payload.password || '';

  if (!cleanId || !pwd) {
    return {
      ok: false as const,
      status: 400,
      error: 'Please enter both your username (or email) and password.',
    };
  }

  // Delegate Super Admin sign-in attempts to server Super Admin verifier
  const expectedSuperUsername = (process.env.SUPERADMIN_USERNAME || 'AADITHYAN M MENON').trim().toLowerCase();
  if (cleanId === expectedSuperUsername) {
    return authenticateSuperAdmin({ username: payload.usernameOrEmail, password: pwd });
  }

  // Match across requested tenant or demo sandbox
  const candidate = store.users.find(
    (u) =>
      (!payload.tenantId || u.tenantId === payload.tenantId || u.isDemo) &&
      (u.username.toLowerCase() === cleanId || u.email.toLowerCase() === cleanId)
  );

  if (!candidate) {
    return {
      ok: false as const,
      status: 401,
      error: 'Invalid username/email or password.',
    };
  }

  if (candidate.status !== 'ACTIVE') {
    return {
      ok: false as const,
      status: 403,
      error: 'This account is inactive. Contact your institution administrator.',
    };
  }

  if (!verifyPassword(pwd, candidate.passwordSalt, candidate.passwordHash)) {
    appendServerAuditLog({
      actorId: candidate.id,
      actorName: candidate.username,
      actorRole: candidate.role,
      tenantId: candidate.tenantId,
      action: 'LOGIN_FAILED',
      details: `Failed password attempt for ${cleanId}`,
    });
    return {
      ok: false as const,
      status: 401,
      error: 'Invalid username/email or password.',
    };
  }

  const token = signAuthToken({
    sub: candidate.id,
    username: candidate.username,
    email: candidate.email,
    name: candidate.name,
    role: candidate.role,
    tenantId: candidate.tenantId,
    isDemo: Boolean(candidate.isDemo),
  });

  appendServerAuditLog({
    actorId: candidate.id,
    actorName: candidate.name,
    actorRole: candidate.role,
    tenantId: candidate.tenantId,
    action: 'USER_LOGIN_SUCCESS',
    details: `Authenticated via username/password (${candidate.username})`,
  });

  return {
    ok: true as const,
    token,
    user: sanitizeUserForClient(candidate),
  };
}

export function authenticateDemoPersona(role: string, requestedTenantId?: string) {
  const targetRole = (role || 'STUDENT').toUpperCase();
  const sandboxTenantId =
    requestedTenantId === 'ten-early-college' ||
    requestedTenantId === 'ten-early-academy' ||
    requestedTenantId === 'ten-demo-sandbox'
      ? requestedTenantId
      : DEMO_SANDBOX_TENANT_ID;

  const store = readAuthStore();
  const candidate =
    store.users.find((u) => u.isDemo && u.role === targetRole) ||
    store.users.find((u) => u.isDemo && u.role === 'STUDENT');

  if (!candidate) {
    return { ok: false as const, status: 404, error: 'Demo persona unavailable.' };
  }

  const token = signAuthToken({
    sub: candidate.id,
    username: candidate.username,
    email: candidate.email,
    name: candidate.name,
    role: candidate.role,
    tenantId: sandboxTenantId,
    isDemo: true,
  });

  appendServerAuditLog({
    actorId: candidate.id,
    actorName: candidate.name,
    actorRole: candidate.role,
    tenantId: sandboxTenantId,
    action: 'DEMO_SANDBOX_LAUNCH',
    details: `Launched isolated sandbox session as ${candidate.role} (${sandboxTenantId})`,
  });

  return {
    ok: true as const,
    token,
    user: {
      ...sanitizeUserForClient(candidate),
      tenantId: sandboxTenantId,
    },
  };
}

// Super Admin Server Authentication & First-Time Passphrase Setup
export function isSuperAdminConfigured(): { configured: boolean; username: string; usernameHint: string } {
  const configuredUsername = (process.env.SUPERADMIN_USERNAME || 'AADITHYAN M MENON').trim();
  if (process.env.SUPERADMIN_PASSCODE && process.env.SUPERADMIN_PASSCODE.length > 0) {
    return { configured: true, username: configuredUsername, usernameHint: configuredUsername };
  }
  const store = readAuthStore();
  const hasStoredSuperAdmin = store.users.some((u) => u.role === 'SUPER_ADMIN');
  return { configured: hasStoredSuperAdmin, username: configuredUsername, usernameHint: configuredUsername };
}

export function setupSuperAdminPassphrase(payload: { username: string; password: string }) {
  const status = isSuperAdminConfigured();
  if (status.configured) {
    return {
      ok: false as const,
      status: 409,
      error: 'Super Admin credentials are already configured. Sign in with your passphrase.',
    };
  }
  const displayUsername = (process.env.SUPERADMIN_USERNAME || 'AADITHYAN M MENON').trim();
  const expectedUsername = displayUsername.toLowerCase();
  if (payload.username.trim().toLowerCase() !== expectedUsername) {
    return {
      ok: false as const,
      status: 403,
      error: `Super Admin initialization must use the authorized username (${displayUsername}).`,
    };
  }
  if (!payload.password || payload.password.length < 8) {
    return {
      ok: false as const,
      status: 400,
      error: 'Passphrase must be at least 8 characters long.',
    };
  }

  const store = readAuthStore();
  const { salt, hash } = hashPassword(payload.password);
  const superAdmin: StoredAuthUser = {
    id: 'usr-superadmin-primary',
    username: displayUsername,
    email: 'swanayamediaenterprisesadmins@gmail.com',
    name: `${displayUsername} (Super Admin)`,
    role: 'SUPER_ADMIN',
    tenantId: 'ten-swanaya-academy',
    passwordSalt: salt,
    passwordHash: hash,
    isDemo: false,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
  };

  store.users.unshift(superAdmin);
  writeAuthStore(store);

  appendServerAuditLog({
    actorId: superAdmin.id,
    actorName: superAdmin.name,
    actorRole: 'SUPER_ADMIN',
    tenantId: 'global',
    action: 'SUPERADMIN_INITIALIZED',
    details: `Super Admin account configured for ${displayUsername}`,
  });

  const token = signAuthToken({
    sub: superAdmin.id,
    username: superAdmin.username,
    email: superAdmin.email,
    name: superAdmin.name,
    role: 'SUPER_ADMIN',
    tenantId: 'ten-swanaya-academy',
    isDemo: false,
  });

  return { ok: true as const, token, user: sanitizeUserForClient(superAdmin) };
}

export function authenticateSuperAdmin(payload: { username: string; password: string }) {
  const displayUsername = (process.env.SUPERADMIN_USERNAME || 'AADITHYAN M MENON').trim();
  const expectedUsername = displayUsername.toLowerCase();
  const cleanUser = (payload.username || '').trim().toLowerCase();
  const pwd = payload.password || '';

  if (cleanUser !== expectedUsername) {
    return {
      ok: false as const,
      status: 403,
      error: 'Unauthorized Super Admin username.',
    };
  }

  // Priority 1: Check environment secret if provided
  const envPass = process.env.SUPERADMIN_PASSCODE;
  if (envPass && envPass.length > 0) {
    if (!timingSafeEqualString(pwd, envPass)) {
      appendServerAuditLog({
        actorId: 'UNKNOWN',
        actorName: cleanUser,
        actorRole: 'SUPER_ADMIN',
        tenantId: 'global',
        action: 'SUPERADMIN_LOGIN_FAILED',
        details: 'Rejected Super Admin passphrase check against environment credential.',
      });
      return { ok: false as const, status: 401, error: 'Invalid Super Admin passphrase.' };
    }
    const token = signAuthToken({
      sub: 'usr-superadmin-primary',
      username: displayUsername,
      email: 'swanayamediaenterprisesadmins@gmail.com',
      name: `${displayUsername} (Super Admin)`,
      role: 'SUPER_ADMIN',
      tenantId: 'ten-swanaya-academy',
      isDemo: false,
    });
    appendServerAuditLog({
      actorId: 'usr-superadmin-primary',
      actorName: `${displayUsername} (Super Admin)`,
      actorRole: 'SUPER_ADMIN',
      tenantId: 'global',
      action: 'SUPERADMIN_LOGIN_SUCCESS',
      details: 'Super Admin unlocked console via server verification.',
    });
    return {
      ok: true as const,
      token,
      user: {
        id: 'usr-superadmin-primary',
        username: displayUsername,
        email: 'swanayamediaenterprisesadmins@gmail.com',
        name: `${displayUsername} (Super Admin)`,
        role: 'SUPER_ADMIN' as const,
        tenantId: 'ten-swanaya-academy',
        isDemo: false,
        status: 'ACTIVE' as const,
        isVerified: true,
      },
    };
  }

  // Priority 2: Check hashed stored Super Admin credential
  const store = readAuthStore();
  const storedSuper = store.users.find(
    (u) => u.role === 'SUPER_ADMIN' && u.username.toLowerCase() === cleanUser
  );
  if (!storedSuper) {
    return {
      ok: false as const,
      status: 428,
      requiresSetup: true,
      error: 'Super Admin passphrase has not been initialized yet. Set your master passphrase to lock this console.',
    };
  }

  if (!verifyPassword(pwd, storedSuper.passwordSalt, storedSuper.passwordHash)) {
    appendServerAuditLog({
      actorId: storedSuper.id,
      actorName: storedSuper.username,
      actorRole: 'SUPER_ADMIN',
      tenantId: 'global',
      action: 'SUPERADMIN_LOGIN_FAILED',
      details: 'Invalid Super Admin passphrase.',
    });
    return { ok: false as const, status: 401, error: 'Invalid Super Admin passphrase.' };
  }

  const token = signAuthToken({
    sub: storedSuper.id,
    username: storedSuper.username,
    email: storedSuper.email,
    name: storedSuper.name,
    role: 'SUPER_ADMIN',
    tenantId: storedSuper.tenantId,
    isDemo: false,
  });

  appendServerAuditLog({
    actorId: storedSuper.id,
    actorName: storedSuper.name,
    actorRole: 'SUPER_ADMIN',
    tenantId: 'global',
    action: 'SUPERADMIN_LOGIN_SUCCESS',
    details: 'Super Admin unlocked console via scrypt credential check.',
  });

  return { ok: true as const, token, user: sanitizeUserForClient(storedSuper) };
}

// Express Auth Middleware
export interface AuthenticatedRequest extends Request {
  authUser?: AuthTokenPayload;
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  const payload = verifyAuthToken(token);
  if (!payload) {
    return res.status(401).json({ error: 'Session expired or invalid token.' });
  }
  req.authUser = payload;
  return next();
}

export function requireSuperAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Super Admin authorization token required.' });
  }
  const payload = verifyAuthToken(token);
  if (!payload || payload.role !== 'SUPER_ADMIN' || payload.isDemo) {
    return res.status(403).json({ error: 'Forbidden: Super Admin privileges required.' });
  }
  req.authUser = payload;
  return next();
}

// SSRF Protection helper for remote image URL inspection in ChatGPT Astra
export function isSafePublicImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
