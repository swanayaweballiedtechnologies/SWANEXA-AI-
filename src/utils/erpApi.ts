/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { getAuthToken } from './authSession';
import type {
  ErpModulesWorkspacePayload,
  SystemDiagnosticsReport,
} from '../types/erpModules';

export interface ErpScopeParams {
  institutionId: string;
  isDemo?: boolean;
}

function buildScopeQuery(scope: ErpScopeParams): string {
  const qs = new URLSearchParams();
  qs.set('institutionId', scope.institutionId || 'ten-swanaya-academy');
  if (scope.isDemo) {
    qs.set('environment', 'DEMO');
  }
  return qs.toString();
}

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getAuthToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(extra || {}),
  };
}

export async function fetchErpWorkspace(scope: ErpScopeParams): Promise<ErpModulesWorkspacePayload> {
  const res = await fetch(`/api/erp/workspace?${buildScopeQuery(scope)}`, {
    headers: buildAuthHeaders(),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data?.error || 'Unable to load ERP workspace.');
  }
  return data as ErpModulesWorkspacePayload;
}

export async function erpMutate<T = any>(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  scope: ErpScopeParams,
  body?: Record<string, any>
): Promise<T> {
  const payload = body
    ? {
        ...body,
        institutionId: scope.institutionId,
        ...(scope.isDemo ? { environment: 'DEMO' } : {}),
      }
    : undefined;

  const url = payload ? path : `${path}?${buildScopeQuery(scope)}`;
  const res = await fetch(url, {
    method,
    headers: buildAuthHeaders(),
    ...(payload ? { body: JSON.stringify(payload) } : {}),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data?.error || `Operation failed (${res.status}).`);
  }
  return data as T;
}

export interface BackupSnapshotSummary {
  id: string;
  fileName: string;
  createdAt: string;
  createdBy: string;
  sizeKb: number;
  checksumSha256: string;
  filesIncluded: string[];
}

export async function fetchSystemDiagnostics(): Promise<SystemDiagnosticsReport> {
  const res = await fetch('/api/erp/system/diagnostics', {
    headers: buildAuthHeaders(),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data?.error || 'Unable to load system diagnostics.');
  }
  return data.report as SystemDiagnosticsReport;
}

export async function recordDiagnosticNote(input: {
  severity: 'INFO' | 'WARN' | 'ERROR';
  source: string;
  message: string;
  endpoint?: string;
}) {
  const res = await fetch('/api/erp/system/diagnostics/log', {
    method: 'POST',
    headers: buildAuthHeaders(),
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data?.error || 'Unable to log diagnostic event.');
  }
  return data.event;
}

export async function fetchSystemBackups(): Promise<BackupSnapshotSummary[]> {
  const res = await fetch('/api/erp/system/backups', {
    headers: buildAuthHeaders(),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data?.error || 'Unable to load backups list.');
  }
  return data.backups as BackupSnapshotSummary[];
}

export async function createSystemBackup(): Promise<BackupSnapshotSummary> {
  const res = await fetch('/api/erp/system/backups', {
    method: 'POST',
    headers: buildAuthHeaders(),
    body: JSON.stringify({}),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data?.error || 'Unable to create backup snapshot.');
  }
  return data.backup as BackupSnapshotSummary;
}

export async function downloadSystemBackup(backupId: string): Promise<void> {
  const token = getAuthToken();
  const res = await fetch(`/api/erp/system/backups/${encodeURIComponent(backupId)}/download`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || 'Unable to download backup snapshot.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${backupId}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export async function fetchCampusRoute(
  scope: ErpScopeParams,
  params: { fromNodeId: string; toNodeId: string; accessibleOnly?: boolean }
) {
  const qs = new URLSearchParams();
  qs.set('institutionId', scope.institutionId);
  if (scope.isDemo) qs.set('environment', 'DEMO');
  qs.set('fromNodeId', params.fromNodeId);
  qs.set('toNodeId', params.toNodeId);
  if (params.accessibleOnly) qs.set('accessibleOnly', 'true');

  const res = await fetch(`/api/erp/campus/route?${qs.toString()}`, {
    headers: buildAuthHeaders(),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data?.error || 'No route found between the selected locations.');
  }
  return data.route;
}

export async function fetchPublicQrCampusLookup(params: {
  tenantId: string;
  nodeId?: string;
  qrSlug?: string;
  registerNumber?: string;
  accessibleOnly?: boolean;
}) {
  const qs = new URLSearchParams();
  qs.set('tenantId', params.tenantId);
  if (params.nodeId) qs.set('nodeId', params.nodeId);
  if (params.qrSlug) qs.set('qrSlug', params.qrSlug);
  if (params.registerNumber) qs.set('registerNumber', params.registerNumber);
  if (params.accessibleOnly) qs.set('accessibleOnly', 'true');

  const res = await fetch(`/api/erp/navigation/public-lookup?${qs.toString()}`);
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data?.error || 'Unable to load campus QR navigation data.');
  }
  return data;
}
