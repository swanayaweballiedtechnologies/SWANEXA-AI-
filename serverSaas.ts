/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import type { Transporter } from 'nodemailer';
import type {
  Tenant,
  TrialRequest,
  QuoteEnquiry,
  EmailLog,
  InstitutionType,
  PackageType,
  TenantStatus,
  QuoteEnquiryStatus,
  PublicTenantSummary,
  EducationType,
} from './src/types/saas.ts';
import { COLLEGE_CORE_MODULES, ACADEMY_CORE_MODULES } from './src/types/saas.ts';

interface SaasStore {
  tenants: Tenant[];
  trialRequests: TrialRequest[];
  quoteEnquiries: QuoteEnquiry[];
  emailLogs: EmailLog[];
  sandboxCampusConfigs?: Record<string, Partial<Tenant>>;
}

const SANDBOX_TENANT_FALLBACKS: Record<string, Tenant> = {
  'ten-demo-sandbox': {
    id: 'ten-demo-sandbox',
    slug: 'swanexa-demo-university',
    institutionName: 'SWANNEXA Demo University (Synthetic Sandbox)',
    institutionCode: 'DEMO-2026',
    institutionType: 'UNIVERSITY',
    educationType: 'COLLEGE',
    packageType: 'COMPLETE',
    status: 'TRIAL_ACTIVE',
    officialEmail: 'demo@swanexa.edu',
    contactPerson: 'Dr. Kavitha Nair (Demo Principal)',
    phone: '+91 94460 99000',
    websiteDomain: 'demo.swanexa.ai',
    tagline: 'Isolated Synthetic Product Demonstration Environment',
    city: 'Bengaluru, Karnataka',
    adminUsername: 'demo.admin',
    accessCode: 'DEMO-2026',
    subscriptionPlan: 'CAMPUS_COMPLETE',
    maxStudentsLimit: 500,
    restrictedPermissions: false,
    sampleDataSeeded: true,
    addon3dNavigation: true,
    addon3dModelingStatus: 'ACTIVE',
    addonVirtualTourVideo: true,
    campusNavActivated: true,
    createdAt: '2026-01-15T00:00:00.000Z',
    updatedAt: new Date().toISOString(),
  },
  'ten-early-college': {
    id: 'ten-early-college',
    slug: 'swannexa-early-college',
    institutionName: 'SWANNEXA Early Access College (Sandbox)',
    institutionCode: 'EA-COL-2026',
    institutionType: 'COLLEGE',
    educationType: 'COLLEGE',
    packageType: 'COMPLETE',
    status: 'EARLY_ACCESS_SANDBOX',
    officialEmail: 'early-college@swanexa.edu',
    contactPerson: 'Dr. Kavitha Nair (Principal Desk)',
    phone: '+91 8289900297',
    websiteDomain: 'early-college.swanexa.ai',
    tagline: 'Early Access College ERP · Isolated Preview Workspace',
    city: 'Kochi, Kerala',
    adminUsername: 'ea.college.admin',
    accessCode: 'EA-COLLEGE-2026',
    subscriptionPlan: 'CAMPUS_COMPLETE',
    maxStudentsLimit: 1200,
    restrictedPermissions: false,
    sampleDataSeeded: true,
    addon3dNavigation: true,
    addon3dModelingStatus: 'ACTIVE',
    addonVirtualTourVideo: true,
    campusNavActivated: true,
    createdAt: '2026-02-01T00:00:00.000Z',
    updatedAt: new Date().toISOString(),
  },
  'ten-early-academy': {
    id: 'ten-early-academy',
    slug: 'swannexa-early-academy',
    institutionName: 'SWANNEXA Early Access Academy (Sandbox)',
    institutionCode: 'EA-ACA-2026',
    institutionType: 'MEDIA_ACADEMY',
    educationType: 'ACADEMY',
    packageType: 'COMPLETE',
    status: 'EARLY_ACCESS_SANDBOX',
    officialEmail: 'early-academy@swanexa.edu',
    contactPerson: 'Rohan Varma (Academy Director)',
    phone: '+91 8289900297',
    websiteDomain: 'early-academy.swanexa.ai',
    tagline: 'Early Access Academy ERP & LMS · Isolated Preview Workspace',
    city: 'Thiruvananthapuram, Kerala',
    adminUsername: 'ea.academy.admin',
    accessCode: 'EA-ACADEMY-2026',
    subscriptionPlan: 'CAMPUS_COMPLETE',
    maxStudentsLimit: 600,
    restrictedPermissions: false,
    sampleDataSeeded: true,
    addon3dNavigation: true,
    addon3dModelingStatus: 'ACTIVE',
    addonVirtualTourVideo: true,
    campusNavActivated: true,
    createdAt: '2026-02-01T00:00:00.000Z',
    updatedAt: new Date().toISOString(),
  },
};

const DATA_DIR = path.resolve(process.cwd(), '.swanexa-data');
const STORE_PATH = path.join(DATA_DIR, 'saas_store.json');

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || `campus-${Date.now().toString(36)}`;
}

function buildInitialStore(): SaasStore {
  const now = new Date().toISOString();
  return {
    tenants: [
      {
        id: 'ten-swanaya-academy',
        slug: 'swanaya-media-academy',
        institutionName: 'Swanaya Media Academy',
        institutionCode: 'SMA-ENT-01',
        institutionType: 'MEDIA_ACADEMY',
        packageType: 'COMPLETE',
        status: 'ACTIVE_PAID',
        officialEmail: 'academy@swanayamedia.com',
        contactPerson: 'Aadithyan M Menon',
        phone: '+91 8289900297',
        websiteDomain: 'academy.swanexa.ai',
        tagline: 'Media Engineering, Cinema & AI Enterprise Institute',
        city: 'Thiruvananthapuram, Kerala',
        adminUsername: 'aadithyan',
        accessCode: 'SWANAYA2026',
        subscriptionPlan: 'ENTERPRISE_CUSTOM',
        maxStudentsLimit: 5000,
        restrictedPermissions: false,
        sampleDataSeeded: true,
        addon3dNavigation: true,
        addon3dModelingStatus: 'ACTIVE',
        addonVirtualTourVideo: true,
        campusNavActivated: true,
        campusNavSummary: {
          campusName: 'Swanaya Media & AI Heritage Campus',
          buildingCount: 3,
          floorCount: 6,
          hallCount: 3,
          qrPrefix: 'SMA-NAV',
          hasCustomMap: true,
          has3dModel: true,
          hasWalkthroughVideo: true,
        },
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: now,
      },
      {
        id: 'ten-st-thomas-tech',
        slug: 'st-thomas-institute',
        institutionName: 'St. Thomas Institute of Media & Tech',
        institutionCode: 'STIMT-TRIAL-02',
        institutionType: 'COLLEGE',
        packageType: 'COMPLETE',
        status: 'TRIAL_ACTIVE',
        officialEmail: 'principal@stthomasmedia.edu.in',
        contactPerson: 'Dr. Meera Krishnan',
        phone: '+91 98470 55112',
        websiteDomain: 'stthomas.swanexa.ai',
        tagline: 'Autonomous Undergraduate & Media Science Campus',
        city: 'Kochi, Kerala',
        adminUsername: 'stthomas_admin',
        accessCode: 'TRIAL-STIMT',
        trialStartsAt: now,
        trialExpiresAt: addDaysIso(14),
        subscriptionPlan: 'TRIAL',
        maxStudentsLimit: 50,
        restrictedPermissions: true,
        sampleDataSeeded: true,
        addon3dNavigation: false,
        addon3dModelingStatus: 'PREVIEW',
        addonVirtualTourVideo: false,
        campusNavActivated: true,
        campusNavSummary: {
          campusName: 'St. Thomas Main Academic Complex',
          buildingCount: 2,
          floorCount: 4,
          hallCount: 2,
          qrPrefix: 'STIMT-NAV',
          hasCustomMap: true,
          has3dModel: false,
          hasWalkthroughVideo: false,
        },
        createdAt: now,
        updatedAt: now,
      },
    ],
    trialRequests: [
      {
        id: 'tr-1001',
        institutionName: 'Crescent Arts & Science College',
        officialEmail: 'registrar@crescentcollege.edu.in',
        contactPerson: 'Prof. Rajeshwar Nair',
        phone: '+91 94471 88230',
        institutionType: 'COLLEGE',
        packageType: 'COMPLETE',
        city: 'Calicut, Kerala',
        notes: 'Looking to evaluate unified ERP attendance, online semester exams, and a modern admissions portal for 1,800 UG/PG students.',
        status: 'PENDING',
        captchaVerifiedAt: now,
        createdAt: now,
      },
    ],
    quoteEnquiries: [
      {
        id: 'qe-2001',
        institutionName: 'Bharathiar Polytechnic & Design Campus',
        contactPerson: 'Suresh Menon',
        officialEmail: 'director@bharathiarpoly.ac.in',
        phone: '+91 98950 44120',
        existingWebsiteUrl: 'https://bharathiarpoly.example.edu',
        studentCount: '1,000 - 3,000 Students',
        requiredServices: ['Institution ERP', 'Digital LMS', 'Custom College Website', 'AI Campus Assistant'],
        customRequirements: 'Need multi-department HOD dashboards, automated fee receipt generation, and migration from legacy spreadsheets before the new semester.',
        preferredTimeline: 'Within 30 Days',
        status: 'NEW',
        captchaVerifiedAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ],
    emailLogs: [
      {
        id: 'em-boot-1',
        to: 'principal@stthomasmedia.edu.in',
        subject: 'Your SWANEXA AI 14-Day Isolated Trial Workspace is Live (STIMT-TRIAL-02)',
        category: 'TRIAL_APPROVED',
        tenantId: 'ten-st-thomas-tech',
        institutionName: 'St. Thomas Institute of Media & Tech',
        previewText: 'Isolated tenant workspace provisioned with 50-student trial sandbox, custom college website preview, and role-based logins.',
        htmlBody: '<p>Welcome to <strong>SWANEXA AI</strong>. Your isolated institution trial workspace is active for 14 days.</p>',
        messageId: 'swanexa-seed-001',
        status: 'SENT',
        sentAt: now,
      },
    ],
  };
}

function readStore(): SaasStore {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_PATH)) {
      const initial = buildInitialStore();
      fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const seedTenants = buildInitialStore().tenants;
    const rawTenants: Tenant[] = Array.isArray(parsed.tenants) ? parsed.tenants : [];
    const hydratedTenants = rawTenants.map((t) => {
      const seedMatch = seedTenants.find((s) => s.id === t.id);
      if (seedMatch && t.campusNavActivated === undefined) {
        return {
          ...t,
          addon3dNavigation: seedMatch.addon3dNavigation,
          addon3dModelingStatus: seedMatch.addon3dModelingStatus,
          addonVirtualTourVideo: seedMatch.addonVirtualTourVideo,
          campusNavActivated: seedMatch.campusNavActivated,
          campusNavSummary: t.campusNavSummary || seedMatch.campusNavSummary,
        };
      }
      return t;
    });
    return {
      tenants: hydratedTenants,
      trialRequests: Array.isArray(parsed.trialRequests) ? parsed.trialRequests : [],
      quoteEnquiries: Array.isArray(parsed.quoteEnquiries) ? parsed.quoteEnquiries : [],
      emailLogs: Array.isArray(parsed.emailLogs) ? parsed.emailLogs : [],
      sandboxCampusConfigs:
        parsed.sandboxCampusConfigs && typeof parsed.sandboxCampusConfigs === 'object'
          ? parsed.sandboxCampusConfigs
          : {},
    };
  } catch (err) {
    console.warn('[SaaS Store] Falling back to in-memory seed:', err);
    return buildInitialStore();
  }
}

function writeStore(store: SaasStore) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    console.warn('[SaaS Store] Could not persist to disk:', err);
  }
}

async function dispatchAutomatedEmail(
  transporter: Transporter,
  store: SaasStore,
  params: {
    to: string;
    subject: string;
    category: EmailLog['category'];
    tenantId?: string;
    institutionName?: string;
    previewText: string;
    htmlBody: string;
  }
): Promise<EmailLog> {
  let messageId = `msg-${Date.now()}`;
  try {
    const info = await transporter.sendMail({
      from: '"SWANEXA AI by Swanaya Media" <noreply@swanexa.ai>',
      to: params.to,
      subject: params.subject,
      html: params.htmlBody,
    });
    const parsed = typeof info.message === 'string' ? JSON.parse(info.message) : info;
    messageId = parsed.messageId || messageId;
    console.log(`[SWANEXA Mail] Dispatched "${params.subject}" -> ${params.to} (${messageId})`);
  } catch (err) {
    console.warn('[SWANEXA Mail] Transport fallback log:', err);
  }

  const logEntry: EmailLog = {
    id: `em-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    to: params.to,
    subject: params.subject,
    category: params.category,
    tenantId: params.tenantId,
    institutionName: params.institutionName,
    previewText: params.previewText,
    htmlBody: params.htmlBody,
    messageId,
    status: 'SENT',
    sentAt: new Date().toISOString(),
  };

  store.emailLogs = [logEntry, ...store.emailLogs].slice(0, 120);
  writeStore(store);
  return logEntry;
}

export function getPublicTenants(): PublicTenantSummary[] {
  const store = readStore();
  return store.tenants
    .filter((t) => t.status !== 'SUSPENDED')
    .map((t) => ({
      id: t.id,
      slug: t.slug,
      institutionName: t.institutionName,
      institutionCode: t.institutionCode,
      institutionType: t.institutionType,
      educationType: t.educationType || (t.institutionType === 'MEDIA_ACADEMY' || t.institutionType === 'TRAINING_INSTITUTE' ? 'ACADEMY' : 'COLLEGE'),
      packageType: t.packageType,
      status: t.status,
      tagline: t.tagline,
      city: t.city,
      logoUrl: t.logoUrl,
      websiteDomain: t.websiteDomain,
      trialExpiresAt: t.trialExpiresAt,
      restrictedPermissions: t.restrictedPermissions,
      maxStudentsLimit: t.maxStudentsLimit,
      activatedModules: t.activatedModules,
      addon3dNavigation: Boolean(t.addon3dNavigation),
      addon3dModelingStatus: t.addon3dModelingStatus || (t.addon3dNavigation ? 'ACTIVE' : 'PREVIEW'),
      addonVirtualTourVideo: Boolean(t.addonVirtualTourVideo),
      campusNavActivated: t.campusNavActivated ?? true,
      campusNavSummary: t.campusNavSummary,
    }));
}

export function getSuperAdminOverview() {
  const store = readStore();
  return store;
}

export function exportSaasDatabaseBackup() {
  const store = readStore();
  return {
    exportedAt: new Date().toISOString(),
    platform: 'SWANNEXA AI SaaS Multi-Tenant Store',
    schemaVersion: '2026.2',
    counts: {
      tenants: store.tenants.length,
      trialRequests: store.trialRequests.length,
      quoteEnquiries: store.quoteEnquiries.length,
      emailLogs: store.emailLogs.length,
    },
    data: store,
  };
}

export async function createTrialRequest(
  transporter: Transporter,
  payload: {
    institutionName: string;
    officialEmail: string;
    contactPerson: string;
    phone: string;
    institutionType: InstitutionType;
    packageType: PackageType;
    city?: string;
    notes?: string;
  }
) {
  const store = readStore();
  const now = new Date().toISOString();
  const request: TrialRequest = {
    id: `tr-${Date.now()}`,
    institutionName: payload.institutionName.trim(),
    officialEmail: payload.officialEmail.trim().toLowerCase(),
    contactPerson: payload.contactPerson.trim(),
    phone: payload.phone.trim(),
    institutionType: payload.institutionType,
    packageType: payload.packageType,
    city: payload.city?.trim() || '',
    notes: payload.notes?.trim() || '',
    status: 'PENDING',
    captchaVerifiedAt: now,
    createdAt: now,
  };

  store.trialRequests = [request, ...store.trialRequests];
  writeStore(store);

  await dispatchAutomatedEmail(transporter, store, {
    to: request.officialEmail,
    subject: `SWANEXA AI Trial Request Received — ${request.institutionName}`,
    category: 'TRIAL_RECEIVED',
    institutionName: request.institutionName,
    previewText: `Thank you ${request.contactPerson}. Our onboarding team is reviewing your ${request.packageType} trial request.`,
    htmlBody: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#0a0d14;color:#e2e8f0;border-radius:8px;">
        <h2 style="color:#f59e0b;margin-top:0;">SWANEXA AI — Trial Request Received</h2>
        <p>Dear ${request.contactPerson},</p>
        <p>We have received your institutional trial application for <strong>${request.institutionName}</strong> (${request.institutionType}).</p>
        <p><strong>Selected Package:</strong> ${request.packageType}</p>
        <p>Once approved by our SWANEXA Super Admin onboarding desk, you will receive your isolated institution code, dedicated college website preview URL, and role-based trial credentials.</p>
        <p style="color:#94a3b8;font-size:12px;margin-top:24px;">SWANEXA AI · An EdTech Solution by Swanaya Media Enterprises</p>
      </div>
    `,
  });

  return request;
}

export async function approveTrialRequest(
  transporter: Transporter,
  requestId: string,
  options?: { trialDays?: number; reviewedBy?: string; remarks?: string }
) {
  const store = readStore();
  const reqIdx = store.trialRequests.findIndex((r) => r.id === requestId);
  if (reqIdx === -1) {
    throw new Error('Trial request not found.');
  }
  const reqItem = store.trialRequests[reqIdx];
  if (reqItem.status === 'APPROVED' && reqItem.approvedTenantId) {
    const existingTenant = store.tenants.find((t) => t.id === reqItem.approvedTenantId);
    if (existingTenant) {
      return { request: reqItem, tenant: existingTenant };
    }
  }

  const now = new Date().toISOString();
  const trialDays = Math.max(7, Math.min(90, Number(options?.trialDays || 14)));
  const baseSlug = slugify(reqItem.institutionName);
  const uniqueSuffix = Math.floor(100 + Math.random() * 900);
  const slug = store.tenants.some((t) => t.slug === baseSlug) ? `${baseSlug}-${uniqueSuffix}` : baseSlug;
  const codePrefix = reqItem.institutionName
    .replace(/[^a-zA-Z\s]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4)
    .map((w) => w[0].toUpperCase())
    .join('') || 'INST';
  const institutionCode = `${codePrefix}-${uniqueSuffix}`;
  const adminUsername = `${slug.split('-')[0] || 'campus'}_admin`;
  const accessCode = `TRIAL-${codePrefix}${uniqueSuffix}`;

  const newTenant: Tenant = {
    id: `ten-${Date.now()}`,
    slug,
    institutionName: reqItem.institutionName,
    institutionCode,
    institutionType: reqItem.institutionType,
    packageType: reqItem.packageType,
    status: 'TRIAL_ACTIVE',
    officialEmail: reqItem.officialEmail,
    contactPerson: reqItem.contactPerson,
    phone: reqItem.phone,
    websiteDomain: `${slug}.swanexa.ai`,
    tagline: `Official Digital Campus powered by SWANEXA AI`,
    city: reqItem.city || 'India',
    adminUsername,
    accessCode,
    trialStartsAt: now,
    trialExpiresAt: addDaysIso(trialDays),
    subscriptionPlan: 'TRIAL',
    maxStudentsLimit: 50,
    restrictedPermissions: true,
    sampleDataSeeded: true,
    createdAt: now,
    updatedAt: now,
  };

  store.tenants = [newTenant, ...store.tenants];
  store.trialRequests[reqIdx] = {
    ...reqItem,
    status: 'APPROVED',
    approvedTenantId: newTenant.id,
    reviewedBy: options?.reviewedBy || 'SWANEXA Super Admin',
    reviewedAt: now,
    remarks: options?.remarks || `Activated ${trialDays}-day isolated trial workspace.`,
  };
  writeStore(store);

  await dispatchAutomatedEmail(transporter, store, {
    to: newTenant.officialEmail,
    subject: `Approved: ${newTenant.institutionName} SWANEXA AI Trial Workspace (${newTenant.institutionCode})`,
    category: 'TRIAL_APPROVED',
    tenantId: newTenant.id,
    institutionName: newTenant.institutionName,
    previewText: `Trial activated for ${trialDays} days. Institution Code: ${newTenant.institutionCode}, Admin Username: ${newTenant.adminUsername}.`,
    htmlBody: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#0a0d14;color:#e2e8f0;border-radius:8px;">
        <h2 style="color:#f59e0b;margin-top:0;">Your Isolated SWANEXA AI Trial is Active</h2>
        <p>Dear ${newTenant.contactPerson},</p>
        <p>Your <strong>${trialDays}-day free trial</strong> for <strong>${newTenant.institutionName}</strong> is now provisioned with an isolated institution database and sample campus data.</p>
        <div style="background:#111622;padding:16px;border-radius:6px;border:1px solid #1e2538;margin:16px 0;">
          <p style="margin:4px 0;"><strong>Institution Code:</strong> ${newTenant.institutionCode}</p>
          <p style="margin:4px 0;"><strong>Admin Username:</strong> ${newTenant.adminUsername}</p>
          <p style="margin:4px 0;"><strong>Trial Access Code:</strong> ${newTenant.accessCode}</p>
          <p style="margin:4px 0;"><strong>Package:</strong> ${newTenant.packageType} (Max ${newTenant.maxStudentsLimit} trial students)</p>
          <p style="margin:4px 0;"><strong>Branded Website Slug:</strong> /campus/${newTenant.slug}</p>
        </div>
        <p style="color:#94a3b8;font-size:12px;">SWANEXA AI · Transforming Education Through Intelligence · Swanaya Media Enterprises</p>
      </div>
    `,
  });

  return { request: store.trialRequests[reqIdx], tenant: newTenant };
}

export async function rejectTrialRequest(
  transporter: Transporter,
  requestId: string,
  remarks?: string,
  reviewedBy?: string
) {
  const store = readStore();
  const idx = store.trialRequests.findIndex((r) => r.id === requestId);
  if (idx === -1) throw new Error('Trial request not found.');

  const now = new Date().toISOString();
  store.trialRequests[idx] = {
    ...store.trialRequests[idx],
    status: 'REJECTED',
    reviewedBy: reviewedBy || 'SWANEXA Super Admin',
    reviewedAt: now,
    remarks: remarks || 'Declined by onboarding desk.',
  };
  writeStore(store);

  await dispatchAutomatedEmail(transporter, store, {
    to: store.trialRequests[idx].officialEmail,
    subject: `SWANEXA AI Trial Application Update — ${store.trialRequests[idx].institutionName}`,
    category: 'TRIAL_REJECTED',
    institutionName: store.trialRequests[idx].institutionName,
    previewText: remarks || 'Please contact our institutional onboarding desk for verification.',
    htmlBody: `<p>Dear ${store.trialRequests[idx].contactPerson},</p><p>Update regarding your trial request for ${store.trialRequests[idx].institutionName}: ${remarks || 'Please reply with official institutional verification details.'}</p>`,
  });

  return store.trialRequests[idx];
}

export async function createTenantDirectly(
  transporter: Transporter,
  payload: {
    institutionName: string;
    officialEmail: string;
    contactPerson: string;
    phone: string;
    institutionType: InstitutionType;
    packageType: PackageType;
    status: TenantStatus;
    trialDays?: number;
    maxStudentsLimit?: number;
    city?: string;
  }
) {
  const store = readStore();
  const now = new Date().toISOString();
  const baseSlug = slugify(payload.institutionName);
  const uniqueSuffix = Math.floor(100 + Math.random() * 900);
  const slug = store.tenants.some((t) => t.slug === baseSlug) ? `${baseSlug}-${uniqueSuffix}` : baseSlug;
  const codePrefix = payload.institutionName
    .replace(/[^a-zA-Z\s]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4)
    .map((w) => w[0].toUpperCase())
    .join('') || 'INST';
  const institutionCode = `${codePrefix}-${uniqueSuffix}`;
  const isTrial = payload.status === 'TRIAL_ACTIVE';

  const tenant: Tenant = {
    id: `ten-${Date.now()}`,
    slug,
    institutionName: payload.institutionName.trim(),
    institutionCode,
    institutionType: payload.institutionType,
    packageType: payload.packageType,
    status: payload.status,
    officialEmail: payload.officialEmail.trim().toLowerCase(),
    contactPerson: payload.contactPerson.trim(),
    phone: payload.phone.trim(),
    websiteDomain: `${slug}.swanexa.ai`,
    tagline: `Official Digital Campus powered by SWANEXA AI`,
    city: payload.city?.trim() || 'India',
    adminUsername: `${slug.split('-')[0] || 'campus'}_admin`,
    accessCode: `${isTrial ? 'TRIAL' : 'CAMPUS'}-${codePrefix}${uniqueSuffix}`,
    trialStartsAt: isTrial ? now : undefined,
    trialExpiresAt: isTrial ? addDaysIso(payload.trialDays || 14) : undefined,
    subscriptionPlan: isTrial ? 'TRIAL' : payload.packageType === 'LMS' ? 'LMS_ESSENTIAL' : 'CAMPUS_COMPLETE',
    maxStudentsLimit: payload.maxStudentsLimit || (isTrial ? 50 : 2500),
    restrictedPermissions: isTrial,
    sampleDataSeeded: true,
    createdAt: now,
    updatedAt: now,
  };

  store.tenants = [tenant, ...store.tenants];
  writeStore(store);

  await dispatchAutomatedEmail(transporter, store, {
    to: tenant.officialEmail,
    subject: `SWANEXA AI Institution Provisioned — ${tenant.institutionName}`,
    category: isTrial ? 'TRIAL_APPROVED' : 'SUBSCRIPTION_UPDATED',
    tenantId: tenant.id,
    institutionName: tenant.institutionName,
    previewText: `Provisioned ${tenant.status} tenant (${tenant.institutionCode}) for ${tenant.institutionName}.`,
    htmlBody: `<p>Your SWANEXA AI workspace for <strong>${tenant.institutionName}</strong> is provisioned. Code: <strong>${tenant.institutionCode}</strong>.</p>`,
  });

  return tenant;
}

export async function registerInstitutionOnboarding(
  transporter: Transporter,
  payload: {
    educationType: EducationType;
    institutionName: string;
    institutionType: InstitutionType;
    logoUrl?: string;
    address?: string;
    officialEmail: string;
    contactNumber: string;
    websiteUrl?: string;
    city?: string;
    adminName: string;
    adminEmail: string;
    adminUsername: string;
    adminPassword?: string;
    activatedModules?: string[];
    moduleConfig?: Record<string, { enabled: boolean; assignedDepartments?: string[]; minRole?: string }>;
    addon3dNavigation?: boolean;
    addonVirtualTourVideo?: boolean;
    campusNavActivated?: boolean;
    campusNavSummary?: Tenant['campusNavSummary'];
  }
) {
  const store = readStore();
  const now = new Date().toISOString();
  const baseSlug = slugify(payload.institutionName);
  const uniqueSuffix = Math.floor(100 + Math.random() * 900);
  const slug = store.tenants.some((t) => t.slug === baseSlug) ? `${baseSlug}-${uniqueSuffix}` : baseSlug;
  const codePrefix = payload.institutionName
    .replace(/[^a-zA-Z\s]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4)
    .map((w) => w[0].toUpperCase())
    .join('') || (payload.educationType === 'COLLEGE' ? 'COL' : 'ACAD');
  const institutionCode = `${codePrefix}-${uniqueSuffix}`;

  const defaultModuleList =
    payload.educationType === 'COLLEGE'
      ? COLLEGE_CORE_MODULES.map((m) => m.id)
      : ACADEMY_CORE_MODULES.map((m) => m.id);

  const activatedModules =
    Array.isArray(payload.activatedModules) && payload.activatedModules.length > 0
      ? payload.activatedModules
      : defaultModuleList;

  const defaultModuleConfig: Record<string, { enabled: boolean; assignedDepartments?: string[]; minRole?: string }> = {};
  const baseSpecs = payload.educationType === 'COLLEGE' ? COLLEGE_CORE_MODULES : ACADEMY_CORE_MODULES;
  baseSpecs.forEach((spec) => {
    defaultModuleConfig[spec.id] = {
      enabled: activatedModules.includes(spec.id),
      assignedDepartments: spec.assignedDepartments || ['ALL'],
      minRole: spec.defaultRoles[0] || 'STUDENT',
    };
  });

  const tenant: Tenant = {
    id: `ten-${Date.now()}`,
    slug,
    institutionName: payload.institutionName.trim(),
    institutionCode,
    institutionType: payload.institutionType,
    educationType: payload.educationType,
    packageType: 'COMPLETE',
    status: 'TRIAL_ACTIVE',
    officialEmail: payload.officialEmail.trim().toLowerCase(),
    contactPerson: payload.adminName.trim(),
    phone: payload.contactNumber.trim(),
    websiteDomain: payload.websiteUrl?.trim() || `${slug}.swanexa.ai`,
    tagline:
      payload.educationType === 'COLLEGE'
        ? `Autonomous College & University Campus powered by SWANNEXA AI`
        : `Professional Academy & Training Institute powered by SWANNEXA AI`,
    city: payload.city?.trim() || (payload.address ? payload.address.split(',').pop()?.trim() : 'India'),
    address: payload.address?.trim() || '',
    logoUrl: payload.logoUrl?.trim() || '',
    adminUsername: payload.adminUsername.trim().toLowerCase(),
    accessCode: `CAMPUS-${codePrefix}${uniqueSuffix}`,
    trialStartsAt: now,
    trialExpiresAt: addDaysIso(14),
    subscriptionPlan: 'TRIAL',
    maxStudentsLimit: 500,
    restrictedPermissions: false,
    sampleDataSeeded: true,
    activatedModules,
    moduleConfig: payload.moduleConfig || defaultModuleConfig,
    addon3dNavigation: Boolean(payload.addon3dNavigation),
    addon3dModelingStatus: payload.addon3dNavigation ? 'ACTIVE' : 'PREVIEW',
    addonVirtualTourVideo: Boolean(payload.addonVirtualTourVideo),
    campusNavActivated: payload.campusNavActivated ?? true,
    campusNavSummary: payload.campusNavSummary || {
      campusName: `${payload.institutionName.trim()} Campus`,
      buildingCount: 1,
      floorCount: 2,
      hallCount: 2,
      qrPrefix: `${codePrefix}-NAV`,
      hasCustomMap: false,
      has3dModel: Boolean(payload.addon3dNavigation),
      hasWalkthroughVideo: Boolean(payload.addonVirtualTourVideo),
    },
    createdAt: now,
    updatedAt: now,
  };

  store.tenants = [tenant, ...store.tenants];
  writeStore(store);

  await dispatchAutomatedEmail(transporter, store, {
    to: tenant.officialEmail,
    subject: `Welcome to SWANNEXA AI — Workspace Provisioned for ${tenant.institutionName}`,
    category: 'TRIAL_APPROVED',
    tenantId: tenant.id,
    institutionName: tenant.institutionName,
    previewText: `Welcome to SWANNEXA AI. Your ${tenant.educationType} workspace (${tenant.institutionCode}) is ready with ${tenant.activatedModules?.length || 16} activated modules.`,
    htmlBody: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#060b1d;color:#e2e8f0;border-radius:12px;border:1px solid #1e293b;">
        <h2 style="color:#60a5fa;margin-top:0;">SWANNEXA AI — Institution Provisioned</h2>
        <p>Dear <strong>${tenant.contactPerson}</strong>,</p>
        <p>Congratulations! Your institution workspace for <strong>${tenant.institutionName}</strong> (${tenant.educationType} ERP & LMS) has been successfully activated.</p>
        <p><strong>Institution Code:</strong> ${tenant.institutionCode}<br/>
        <strong>Access Code:</strong> ${tenant.accessCode}<br/>
        <strong>Admin Username:</strong> ${tenant.adminUsername}<br/>
        <strong>Active Modules:</strong> ${tenant.activatedModules?.length || 16} modules enabled.</p>
        <p style="margin-top:20px;">You can now log in to manage your students, faculty, timetables, and academic curriculum.</p>
      </div>
    `,
  });

  return tenant;
}

export async function updateTenantModules(
  tenantId: string,
  activatedModules: string[],
  moduleConfig?: Record<string, { enabled: boolean; assignedDepartments?: string[]; minRole?: string }>
) {
  const store = readStore();
  const idx = store.tenants.findIndex((t) => t.id === tenantId);
  if (idx === -1) {
    const sandboxBase = SANDBOX_TENANT_FALLBACKS[tenantId];
    if (sandboxBase) {
      const updatedSandbox: Tenant = {
        ...sandboxBase,
        ...(store.sandboxCampusConfigs?.[tenantId] || {}),
        activatedModules: Array.isArray(activatedModules) ? activatedModules : sandboxBase.activatedModules,
        moduleConfig: moduleConfig || sandboxBase.moduleConfig,
        updatedAt: new Date().toISOString(),
      };
      store.sandboxCampusConfigs = { ...(store.sandboxCampusConfigs || {}), [tenantId]: updatedSandbox };
      writeStore(store);
      return updatedSandbox;
    }
    throw new Error('Institution tenant not found.');
  }

  const current = store.tenants[idx];
  const updated: Tenant = {
    ...current,
    activatedModules: Array.isArray(activatedModules) ? activatedModules : current.activatedModules,
    moduleConfig: moduleConfig || current.moduleConfig,
    updatedAt: new Date().toISOString(),
  };

  store.tenants[idx] = updated;
  writeStore(store);
  return updated;
}

export async function updateTenantCampusConfig(
  tenantId: string,
  updates: {
    addon3dNavigation?: boolean;
    addon3dModelingStatus?: Tenant['addon3dModelingStatus'];
    addonVirtualTourVideo?: boolean;
    campusNavActivated?: boolean;
    campusNavSummary?: Tenant['campusNavSummary'];
  }
) {
  const store = readStore();
  const idx = store.tenants.findIndex(
    (t) => t.id === tenantId || t.slug === tenantId || t.institutionCode === tenantId
  );

  if (idx === -1) {
    const sandboxBase = SANDBOX_TENANT_FALLBACKS[tenantId];
    if (sandboxBase) {
      const prevSandbox = { ...sandboxBase, ...(store.sandboxCampusConfigs?.[tenantId] || {}) };
      const next3d = updates.addon3dNavigation ?? prevSandbox.addon3dNavigation ?? true;
      const updatedSandbox: Tenant = {
        ...prevSandbox,
        addon3dNavigation: next3d,
        addon3dModelingStatus:
          updates.addon3dModelingStatus || (next3d ? 'ACTIVE' : 'PREVIEW'),
        addonVirtualTourVideo: updates.addonVirtualTourVideo ?? prevSandbox.addonVirtualTourVideo ?? false,
        campusNavActivated: updates.campusNavActivated ?? prevSandbox.campusNavActivated ?? true,
        campusNavSummary: updates.campusNavSummary
          ? { ...(prevSandbox.campusNavSummary || {}), ...updates.campusNavSummary }
          : prevSandbox.campusNavSummary,
        updatedAt: new Date().toISOString(),
      };
      store.sandboxCampusConfigs = { ...(store.sandboxCampusConfigs || {}), [tenantId]: updatedSandbox };
      writeStore(store);
      return updatedSandbox;
    }
    throw new Error('Institution tenant not found.');
  }

  const current = store.tenants[idx];
  const next3d = updates.addon3dNavigation ?? current.addon3dNavigation ?? false;
  const updated: Tenant = {
    ...current,
    addon3dNavigation: next3d,
    addon3dModelingStatus:
      updates.addon3dModelingStatus || (next3d ? 'ACTIVE' : 'PREVIEW'),
    addonVirtualTourVideo: updates.addonVirtualTourVideo ?? current.addonVirtualTourVideo ?? false,
    campusNavActivated: updates.campusNavActivated ?? current.campusNavActivated ?? true,
    campusNavSummary: updates.campusNavSummary
      ? { ...(current.campusNavSummary || {}), ...updates.campusNavSummary }
      : current.campusNavSummary,
    updatedAt: new Date().toISOString(),
  };

  store.tenants[idx] = updated;
  writeStore(store);
  return updated;
}

export async function updateTenantRecord(
  transporter: Transporter,
  tenantId: string,
  updates: {
    status?: TenantStatus;
    extendTrialDays?: number;
    subscriptionPlan?: Tenant['subscriptionPlan'];
    packageType?: PackageType;
    maxStudentsLimit?: number;
    restrictedPermissions?: boolean;
  }
) {
  const store = readStore();
  const idx = store.tenants.findIndex((t) => t.id === tenantId);
  if (idx === -1) throw new Error('Institution tenant not found.');

  const current = store.tenants[idx];
  let nextExpiry = current.trialExpiresAt;
  if (typeof updates.extendTrialDays === 'number' && updates.extendTrialDays > 0) {
    const baseTime = current.trialExpiresAt ? Math.max(Date.now(), new Date(current.trialExpiresAt).getTime()) : Date.now();
    const d = new Date(baseTime);
    d.setDate(d.getDate() + updates.extendTrialDays);
    nextExpiry = d.toISOString();
  }

  const nextStatus = updates.status || current.status;
  const isPaid = nextStatus === 'ACTIVE_PAID';

  const updated: Tenant = {
    ...current,
    status: nextStatus,
    trialExpiresAt: isPaid ? undefined : nextExpiry,
    subscriptionPlan: updates.subscriptionPlan || (isPaid && current.subscriptionPlan === 'TRIAL' ? 'CAMPUS_COMPLETE' : current.subscriptionPlan),
    packageType: updates.packageType || current.packageType,
    maxStudentsLimit: updates.maxStudentsLimit ?? (isPaid && current.maxStudentsLimit <= 50 ? 2500 : current.maxStudentsLimit),
    restrictedPermissions: updates.restrictedPermissions ?? (isPaid ? false : current.restrictedPermissions),
    updatedAt: new Date().toISOString(),
  };

  store.tenants[idx] = updated;
  writeStore(store);

  await dispatchAutomatedEmail(transporter, store, {
    to: updated.officialEmail,
    subject: `SWANEXA AI Subscription Update — ${updated.institutionName}`,
    category: 'SUBSCRIPTION_UPDATED',
    tenantId: updated.id,
    institutionName: updated.institutionName,
    previewText: `Workspace status updated to ${updated.status} (${updated.subscriptionPlan}).`,
    htmlBody: `<p>Dear ${updated.contactPerson}, your SWANEXA AI workspace status is now <strong>${updated.status}</strong> (${updated.subscriptionPlan}).</p>`,
  });

  return updated;
}

export async function createQuoteEnquiry(
  transporter: Transporter,
  payload: {
    institutionName: string;
    contactPerson: string;
    officialEmail: string;
    phone: string;
    existingWebsiteUrl?: string;
    studentCount: string;
    requiredServices: string[];
    customRequirements: string;
    preferredTimeline: string;
  }
) {
  const store = readStore();
  const now = new Date().toISOString();
  const enquiry: QuoteEnquiry = {
    id: `qe-${Date.now()}`,
    institutionName: payload.institutionName.trim(),
    contactPerson: payload.contactPerson.trim(),
    officialEmail: payload.officialEmail.trim().toLowerCase(),
    phone: payload.phone.trim(),
    existingWebsiteUrl: payload.existingWebsiteUrl?.trim() || '',
    studentCount: payload.studentCount.trim(),
    requiredServices: Array.isArray(payload.requiredServices) ? payload.requiredServices : [],
    customRequirements: payload.customRequirements.trim(),
    preferredTimeline: payload.preferredTimeline.trim(),
    status: 'NEW',
    captchaVerifiedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  store.quoteEnquiries = [enquiry, ...store.quoteEnquiries];
  writeStore(store);

  await dispatchAutomatedEmail(transporter, store, {
    to: enquiry.officialEmail,
    subject: `Custom Quote Request Received — ${enquiry.institutionName} | SWANEXA AI`,
    category: 'QUOTE_RECEIVED',
    institutionName: enquiry.institutionName,
    previewText: `Proposal request logged for ${enquiry.studentCount} (${enquiry.requiredServices.join(', ')}).`,
    htmlBody: `
      <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#0a0d14;color:#e2e8f0;border-radius:8px;">
        <h2 style="color:#f59e0b;margin-top:0;">SWANEXA AI — Institutional Quote Request</h2>
        <p>Dear ${enquiry.contactPerson},</p>
        <p>Thank you for contacting <strong>Swanaya Media Enterprises</strong> regarding a tailored SWANEXA AI deployment for <strong>${enquiry.institutionName}</strong>.</p>
        <p><strong>Student Strength:</strong> ${enquiry.studentCount}<br/>
        <strong>Requested Modules:</strong> ${enquiry.requiredServices.join(', ') || 'Complete Ecosystem'}<br/>
        <strong>Timeline:</strong> ${enquiry.preferredTimeline}</p>
        <p>A solutions architect will send your itemized deployment proposal within 1 business day.</p>
      </div>
    `,
  });

  return enquiry;
}

export async function updateQuoteEnquiry(
  transporter: Transporter,
  enquiryId: string,
  updates: { status?: QuoteEnquiryStatus; assignedNotes?: string; sendProposalEmail?: boolean }
) {
  const store = readStore();
  const idx = store.quoteEnquiries.findIndex((q) => q.id === enquiryId);
  if (idx === -1) throw new Error('Quote enquiry not found.');

  const current = store.quoteEnquiries[idx];
  const updated: QuoteEnquiry = {
    ...current,
    status: updates.status || current.status,
    assignedNotes: updates.assignedNotes !== undefined ? updates.assignedNotes : current.assignedNotes,
    updatedAt: new Date().toISOString(),
  };
  store.quoteEnquiries[idx] = updated;
  writeStore(store);

  if (updates.sendProposalEmail || updated.status === 'PROPOSAL_SENT') {
    await dispatchAutomatedEmail(transporter, store, {
      to: updated.officialEmail,
      subject: `Tailored SWANEXA AI Proposal — ${updated.institutionName}`,
      category: 'QUOTE_PROPOSAL',
      institutionName: updated.institutionName,
      previewText: `Proposal status: ${updated.status}. ${updated.assignedNotes || 'Custom institutional deployment package prepared.'}`,
      htmlBody: `<p>Dear ${updated.contactPerson},</p><p>Your tailored SWANEXA AI institutional proposal for <strong>${updated.institutionName}</strong> is ready. Notes: ${updated.assignedNotes || 'Prepared by Swanaya Media Enterprises solutions team.'}</p>`,
    });
  }

  return updated;
}

export async function logContactMessage(
  transporter: Transporter,
  payload: { name: string; email: string; institution?: string; message: string }
) {
  const store = readStore();
  return dispatchAutomatedEmail(transporter, store, {
    to: payload.email.trim().toLowerCase(),
    subject: `SWANEXA AI Support Desk — Inquiry Received`,
    category: 'CONTACT_ACK',
    institutionName: payload.institution?.trim() || 'Prospective Institution',
    previewText: `Received message from ${payload.name}: "${payload.message.slice(0, 90)}"`,
    htmlBody: `<p>Dear ${payload.name},</p><p>Thank you for reaching out to SWANEXA AI by Swanaya Media Enterprises. Our team has received your inquiry and will respond shortly.</p>`,
  });
}

export function authenticateTenantCode(params: {
  tenantId?: string;
  institutionCode?: string;
}) {
  const store = readStore();
  let found = store.tenants.find(
    (t) =>
      (params.tenantId && t.id === params.tenantId) ||
      (params.institutionCode &&
        t.institutionCode.toLowerCase() === params.institutionCode.trim().toLowerCase()) ||
      (params.institutionCode &&
        t.slug.toLowerCase() === params.institutionCode.trim().toLowerCase())
  );

  if (!found && params.tenantId && SANDBOX_TENANT_FALLBACKS[params.tenantId]) {
    found = {
      ...SANDBOX_TENANT_FALLBACKS[params.tenantId],
      ...(store.sandboxCampusConfigs?.[params.tenantId] || {}),
    } as Tenant;
  }

  if (!found) {
    return { ok: false as const, error: 'Institution not found. Check your Institution Code or start a Free Trial.' };
  }
  if (found.status === 'SUSPENDED') {
    return { ok: false as const, error: 'This institution workspace is currently suspended. Contact SWANEXA support.' };
  }
  if (found.status === 'TRIAL_ACTIVE' && found.trialExpiresAt && new Date(found.trialExpiresAt).getTime() < Date.now()) {
    // Auto-mark expired
    const idx = store.tenants.findIndex((t) => t.id === found.id);
    if (idx !== -1) {
      store.tenants[idx] = { ...found, status: 'EXPIRED', updatedAt: new Date().toISOString() };
      writeStore(store);
    }
    return { ok: false as const, error: 'Your 14-day institution trial has expired. Please request an extension or upgrade to a paid plan.' };
  }
  if (found.status === 'EXPIRED') {
    return { ok: false as const, error: 'This institution trial has expired. Please contact SWANEXA Super Admin to renew.' };
  }

  return { ok: true as const, tenant: found };
}
