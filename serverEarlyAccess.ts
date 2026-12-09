/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type {
  EarlyAccessTrack,
  EarlyAccessSessionRecord,
  EarlyAccessFeedbackRecord,
  FeatureRequestRecord,
  FeatureRequestStatus,
  FeatureRequestCategory,
  EarlyAccessAdminOverview,
} from './src/types/earlyAccess.ts';

interface EarlyAccessStore {
  sessions: EarlyAccessSessionRecord[];
  feedback: EarlyAccessFeedbackRecord[];
  featureRequests: FeatureRequestRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), '.swanexa-data');
const STORE_PATH = path.join(DATA_DIR, 'early_access_store.json');

const ALLOWED_TRACKS = new Set<EarlyAccessTrack>(['COLLEGE', 'ACADEMY']);
const ALLOWED_STATUSES = new Set<FeatureRequestStatus>([
  'UNDER_REVIEW',
  'PLANNED',
  'IN_PROGRESS',
  'SHIPPED',
]);
const ALLOWED_CATEGORIES = new Set<FeatureRequestCategory>([
  'COLLEGE_ERP',
  'ACADEMY_ERP',
  'FEES_LEDGER',
  'TIMETABLE',
  'AI_ASSISTANT',
  'GENERAL',
]);

function buildInitialStore(): EarlyAccessStore {
  const now = new Date().toISOString();
  return {
    sessions: [],
    feedback: [
      {
        id: 'eaf-seed-1',
        authorName: 'Dr. Ananya S.',
        authorRole: 'Principal Evaluator',
        institutionType: 'COLLEGE',
        rating: 5,
        module: 'Timetable & Condonation Policy',
        comment:
          'Direct sandbox access without onboarding friction made it clear how our HODs and Finance desk coordinate attendance condonations.',
        createdAt: now,
      },
      {
        id: 'eaf-seed-2',
        authorName: 'Rohan Varma',
        authorRole: 'Training Academy Director',
        institutionType: 'ACADEMY',
        rating: 5,
        module: 'Transactions Ledger & Batch LMS',
        comment:
          'Installment receipts and trainer studio schedules work seamlessly across roles in the Academy workspace.',
        createdAt: now,
      },
    ],
    featureRequests: [
      {
        id: 'fr-101',
        title: 'NAAC / NIRF Multi-Department Audit Packet Export',
        description:
          'Compile attendance compliance, faculty workload, and pass ratios by department into a single structured audit package.',
        category: 'COLLEGE_ERP',
        targetTrack: 'COLLEGE',
        status: 'SHIPPED',
        votes: 18,
        submittedBy: 'Academic Quality Cell (Early Access)',
        adminNote: 'Included in v2.4 Academic Performance Report with date-range and department filters.',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'fr-102',
        title: 'Bulk Cohort Timetable Clone Across Semesters',
        description:
          'Duplicate conflict-free Monday–Saturday timetables from previous semesters into new batches with one validation sweep.',
        category: 'TIMETABLE',
        targetTrack: 'BOTH',
        status: 'IN_PROGRESS',
        votes: 24,
        submittedBy: 'Engineering Timetable Coordinator',
        adminNote: 'Rollout scheduled for next sprint alongside automated faculty substitute alerts.',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'fr-103',
        title: 'Automated Parent WhatsApp Fee Receipt Dispatch',
        description:
          'Dispatch formatted official receipt summaries directly after Transactions Ledger reconciliation.',
        category: 'FEES_LEDGER',
        targetTrack: 'BOTH',
        status: 'PLANNED',
        votes: 15,
        submittedBy: 'Campus Bursar Office',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'fr-104',
        title: 'AI Syllabus Outcome Mapping for Diploma Credits',
        description:
          'Use Astra AI to suggest lesson credit weights and internship project milestones from uploaded syllabus PDFs.',
        category: 'AI_ASSISTANT',
        targetTrack: 'ACADEMY',
        status: 'UNDER_REVIEW',
        votes: 11,
        submittedBy: 'Media Academy Curriculum Lead',
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}

function readStore(): EarlyAccessStore {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(STORE_PATH)) {
      const initial = buildInitialStore();
      fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    return {
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      feedback: Array.isArray(parsed.feedback) ? parsed.feedback : [],
      featureRequests: Array.isArray(parsed.featureRequests) ? parsed.featureRequests : [],
    };
  } catch (err) {
    console.warn('[EarlyAccess Store] Fallback to initial store:', err);
    return buildInitialStore();
  }
}

function writeStore(store: EarlyAccessStore) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    console.warn('[EarlyAccess Store] Persist note:', err);
  }
}

export function startEarlyAccessSession(payload: {
  track?: string;
  role?: string;
  tenantId?: string;
  entrySource?: string;
}): EarlyAccessSessionRecord {
  const store = readStore();
  const track: EarlyAccessTrack = payload.track === 'ACADEMY' ? 'ACADEMY' : 'COLLEGE';
  const defaultTenant = track === 'ACADEMY' ? 'ten-early-academy' : 'ten-early-college';
  const safeTenantId =
    payload.tenantId === 'ten-early-college' ||
    payload.tenantId === 'ten-early-academy' ||
    payload.tenantId === 'ten-demo-sandbox'
      ? payload.tenantId
      : defaultTenant;

  const now = new Date().toISOString();
  const session: EarlyAccessSessionRecord = {
    id: `ea-sess-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
    track,
    role: String(payload.role || (track === 'ACADEMY' ? 'MD' : 'PRINCIPAL')).toUpperCase().slice(0, 32),
    tenantId: safeTenantId,
    entrySource: String(payload.entrySource || 'early-access-hub').slice(0, 60),
    startedAt: now,
    lastActiveAt: now,
    actionsCount: 1,
    modulesVisited: ['overview'],
    isSandbox: true,
  };

  store.sessions = [session, ...store.sessions].slice(0, 500);
  writeStore(store);
  return session;
}

export function recordEarlyAccessUsageEvent(
  sessionId: string,
  payload: { module?: string; action?: string }
): EarlyAccessSessionRecord | null {
  const store = readStore();
  const idx = store.sessions.findIndex((s) => s.id === sessionId);
  if (idx === -1) return null;

  const target = store.sessions[idx];
  const cleanModule = String(payload.module || payload.action || 'workspace')
    .trim()
    .slice(0, 48);
  const visited = target.modulesVisited.includes(cleanModule)
    ? target.modulesVisited
    : [...target.modulesVisited, cleanModule].slice(0, 30);

  const updated: EarlyAccessSessionRecord = {
    ...target,
    lastActiveAt: new Date().toISOString(),
    actionsCount: (target.actionsCount || 0) + 1,
    modulesVisited: visited,
  };
  store.sessions[idx] = updated;
  writeStore(store);
  return updated;
}

export function getPublicEarlyAccessOverview(): {
  featureRequests: FeatureRequestRecord[];
  feedbackCount: number;
  averageRating: number;
  recentFeedbackHighlights: Array<{
    id: string;
    authorName: string;
    authorRole: string;
    institutionType: EarlyAccessTrack;
    rating: number;
    module: string;
    comment: string;
    createdAt: string;
  }>;
  totalDemoSessions: number;
} {
  const store = readStore();
  const ratings = store.feedback.map((f) => Number(f.rating || 5)).filter((n) => n >= 1 && n <= 5);
  const averageRating =
    ratings.length > 0 ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)) : 5.0;

  return {
    featureRequests: store.featureRequests,
    feedbackCount: store.feedback.length,
    averageRating,
    recentFeedbackHighlights: store.feedback.slice(0, 6),
    totalDemoSessions: store.sessions.length,
  };
}

export function submitEarlyAccessFeedback(payload: {
  sessionId?: string;
  authorName: string;
  authorRole?: string;
  institutionType?: string;
  rating: number;
  module?: string;
  comment: string;
}): EarlyAccessFeedbackRecord {
  const authorName = String(payload.authorName || '').trim().slice(0, 80);
  const comment = String(payload.comment || '').trim().slice(0, 1200);
  const rating = Math.min(5, Math.max(1, Math.round(Number(payload.rating || 5))));

  if (!authorName || comment.length < 4) {
    throw new Error('Please provide your name and feedback notes (at least 4 characters).');
  }

  const institutionType: EarlyAccessTrack = ALLOWED_TRACKS.has(payload.institutionType as EarlyAccessTrack)
    ? (payload.institutionType as EarlyAccessTrack)
    : 'COLLEGE';

  const record: EarlyAccessFeedbackRecord = {
    id: `eaf-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    sessionId: payload.sessionId ? String(payload.sessionId).slice(0, 64) : undefined,
    authorName,
    authorRole: String(payload.authorRole || 'Institutional Evaluator').trim().slice(0, 60),
    institutionType,
    rating,
    module: String(payload.module || 'General Workspace').trim().slice(0, 60),
    comment,
    createdAt: new Date().toISOString(),
  };

  const store = readStore();
  store.feedback = [record, ...store.feedback].slice(0, 300);
  writeStore(store);
  return record;
}

export function submitFeatureRequest(payload: {
  title: string;
  description: string;
  category?: string;
  targetTrack?: string;
  submittedBy?: string;
}): FeatureRequestRecord {
  const title = String(payload.title || '').trim().slice(0, 120);
  const description = String(payload.description || '').trim().slice(0, 1200);
  if (title.length < 4 || description.length < 6) {
    throw new Error('Feature title and description are required.');
  }

  const category: FeatureRequestCategory = ALLOWED_CATEGORIES.has(payload.category as FeatureRequestCategory)
    ? (payload.category as FeatureRequestCategory)
    : 'GENERAL';
  const targetTrack =
    payload.targetTrack === 'COLLEGE' || payload.targetTrack === 'ACADEMY' ? payload.targetTrack : 'BOTH';

  const now = new Date().toISOString();
  const created: FeatureRequestRecord = {
    id: `fr-${Date.now().toString(36)}-${crypto.randomBytes(2).toString('hex')}`,
    title,
    description,
    category,
    targetTrack,
    status: 'UNDER_REVIEW',
    votes: 1,
    submittedBy: String(payload.submittedBy || 'Early Access Evaluator').trim().slice(0, 80),
    createdAt: now,
    updatedAt: now,
  };

  const store = readStore();
  store.featureRequests = [created, ...store.featureRequests].slice(0, 250);
  writeStore(store);
  return created;
}

export function upvoteFeatureRequest(id: string): FeatureRequestRecord | null {
  const store = readStore();
  const idx = store.featureRequests.findIndex((f) => f.id === id);
  if (idx === -1) return null;
  const updated: FeatureRequestRecord = {
    ...store.featureRequests[idx],
    votes: (store.featureRequests[idx].votes || 0) + 1,
    updatedAt: new Date().toISOString(),
  };
  store.featureRequests[idx] = updated;
  writeStore(store);
  return updated;
}

export function updateFeatureRequestAdmin(
  id: string,
  payload: { status?: string; adminNote?: string }
): FeatureRequestRecord | null {
  const store = readStore();
  const idx = store.featureRequests.findIndex((f) => f.id === id);
  if (idx === -1) return null;

  const current = store.featureRequests[idx];
  const nextStatus =
    payload.status && ALLOWED_STATUSES.has(payload.status as FeatureRequestStatus)
      ? (payload.status as FeatureRequestStatus)
      : current.status;

  const updated: FeatureRequestRecord = {
    ...current,
    status: nextStatus,
    adminNote:
      payload.adminNote !== undefined ? String(payload.adminNote).trim().slice(0, 400) : current.adminNote,
    updatedAt: new Date().toISOString(),
  };
  store.featureRequests[idx] = updated;
  writeStore(store);
  return updated;
}

export function getEarlyAccessAdminOverview(): EarlyAccessAdminOverview {
  const store = readStore();
  const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
  const activeLast24h = store.sessions.filter(
    (s) => new Date(s.lastActiveAt || s.startedAt).getTime() >= cutoff24h
  ).length;

  const collegeSessions = store.sessions.filter((s) => s.track === 'COLLEGE').length;
  const academySessions = store.sessions.filter((s) => s.track === 'ACADEMY').length;
  const totalModuleInteractions = store.sessions.reduce((acc, s) => acc + (s.actionsCount || 0), 0);

  const ratings = store.feedback.map((f) => Number(f.rating || 5)).filter((n) => n >= 1 && n <= 5);
  const averageRating =
    ratings.length > 0 ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1)) : 0;

  const moduleCounts = new Map<string, number>();
  store.sessions.forEach((s) => {
    (s.modulesVisited || []).forEach((m) => {
      moduleCounts.set(m, (moduleCounts.get(m) || 0) + 1);
    });
  });

  const moduleUsage = Array.from(moduleCounts.entries())
    .map(([module, count]) => ({ module, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return {
    stats: {
      totalSessions: store.sessions.length,
      activeLast24h,
      collegeSessions,
      academySessions,
      totalModuleInteractions,
      averageRating,
      feedbackCount: store.feedback.length,
      featureRequestCount: store.featureRequests.length,
    },
    moduleUsage,
    sessions: store.sessions.slice(0, 100),
    feedback: store.feedback,
    featureRequests: store.featureRequests,
  };
}
