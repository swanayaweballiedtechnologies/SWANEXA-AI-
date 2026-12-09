/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type EarlyAccessTrack = 'COLLEGE' | 'ACADEMY';

export const EARLY_ACCESS_SANDBOX_TENANT_IDS = [
  'ten-early-college',
  'ten-early-academy',
  'ten-demo-sandbox',
] as const;

export const SANDBOX_TENANT_SET = new Set<string>(EARLY_ACCESS_SANDBOX_TENANT_IDS);

export function isSandboxTenantId(tenantId?: string | null): boolean {
  return Boolean(tenantId && SANDBOX_TENANT_SET.has(tenantId));
}

export type FeatureRequestStatus = 'UNDER_REVIEW' | 'PLANNED' | 'IN_PROGRESS' | 'SHIPPED';

export type FeatureRequestCategory =
  | 'COLLEGE_ERP'
  | 'ACADEMY_ERP'
  | 'FEES_LEDGER'
  | 'TIMETABLE'
  | 'AI_ASSISTANT'
  | 'GENERAL';

export interface EarlyAccessSessionRecord {
  id: string;
  track: EarlyAccessTrack;
  role: string;
  tenantId: string;
  entrySource: string;
  startedAt: string;
  lastActiveAt: string;
  actionsCount: number;
  modulesVisited: string[];
  isSandbox: true;
}

export interface EarlyAccessFeedbackRecord {
  id: string;
  sessionId?: string;
  authorName: string;
  authorRole: string;
  institutionType: EarlyAccessTrack;
  rating: number;
  module: string;
  comment: string;
  createdAt: string;
}

export interface FeatureRequestRecord {
  id: string;
  title: string;
  description: string;
  category: FeatureRequestCategory;
  targetTrack: EarlyAccessTrack | 'BOTH';
  status: FeatureRequestStatus;
  votes: number;
  submittedBy: string;
  adminNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EarlyAccessAdminOverview {
  stats: {
    totalSessions: number;
    activeLast24h: number;
    collegeSessions: number;
    academySessions: number;
    totalModuleInteractions: number;
    averageRating: number;
    feedbackCount: number;
    featureRequestCount: number;
  };
  moduleUsage: Array<{ module: string; count: number }>;
  sessions: EarlyAccessSessionRecord[];
  feedback: EarlyAccessFeedbackRecord[];
  featureRequests: FeatureRequestRecord[];
}
