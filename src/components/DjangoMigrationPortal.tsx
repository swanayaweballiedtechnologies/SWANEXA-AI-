/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Database,
  Download,
  FileCode2,
  FolderGit2,
  Layers,
  Lock,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  DJANGO_MODULES_CATALOG,
  LEGACY_TO_DJANGO_ROUTE_MAP,
  getActiveBackendMode,
  getConfiguredDjangoBaseUrl,
  requestDjangoEndpoint,
} from '../services/djangoApiAdapter';
import { getAuthHeaders, getSuperAdminAuthHeaders } from '../utils/authSession';

interface LegacyStoreSummary {
  fileName: string;
  sizeBytes: number;
  sha256: string;
  collections: Record<string, number>;
}

interface DjangoAuditPayload {
  ok: boolean;
  generatedAt: string;
  readOnly: boolean;
  totals: {
    filesAudited: number;
    users: number;
    scryptCompatibleUsers: number;
    auditLogs: number;
    tenants: number;
    feeRecords: number;
    erpRecords: number;
    facultyOsScopes: number;
    courseTimetableRecords: number;
  };
  stores: LegacyStoreSummary[];
  djangoAppsCount: number;
  postgresTablesCount: number;
  schemaReconciliations: Array<{
    area: string;
    legacyConflict: string;
    postgresResolution: string;
  }>;
}

interface DjangoMigrationPortalProps {
  useSuperAdminAuth?: boolean;
  tenantId?: string;
}

type MigrationTab = 'audit' | 'modules' | 'schema' | 'adapter';

export const DjangoMigrationPortal: React.FC<DjangoMigrationPortalProps> = ({
  useSuperAdminAuth = false,
  tenantId,
}) => {
  const [activeTab, setActiveTab] = useState<MigrationTab>('audit');
  const [audit, setAudit] = useState<DjangoAuditPayload | null>(null);
  const [pythonDb, setPythonDb] = useState<{
    ok: boolean;
    engine: string;
    pythonVersion: string;
    sqliteVersion: string;
    dbFile: string;
    dbSizeBytes: number;
    tables: string[];
    counts: { institutions: number; rbacUsers: number; uploadedFiles: number; auditLedger: number };
  } | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [moduleFilter, setModuleFilter] = useState<string>('');
  const [exporting, setExporting] = useState<boolean>(false);

  const [probeUrl, setProbeUrl] = useState<string>(getConfiguredDjangoBaseUrl() || 'http://127.0.0.1:8000');
  const [probeResult, setProbeResult] = useState<{
    checkedAt: string;
    ok: boolean;
    message: string;
    latencyMs: number;
  } | null>(null);
  const [probing, setProbing] = useState<boolean>(false);

  const authHeaders = () => (useSuperAdminAuth ? getSuperAdminAuthHeaders() : getAuthHeaders());

  const fetchAudit = async () => {
    setLoading(true);
    setError(null);
    try {
      const [auditRes, pyHealthRes] = await Promise.all([
        fetch('/api/django-migration/audit', { headers: authHeaders() }),
        fetch('/api/pydb/health'),
      ]);
      const data = await auditRes.json();
      if (!auditRes.ok || !data?.ok) {
        throw new Error(data?.error || `Audit request failed (HTTP ${auditRes.status})`);
      }
      setAudit(data);
      const pyData = await pyHealthRes.json().catch(() => null);
      if (pyHealthRes.ok && pyData?.ok) {
        setPythonDb(pyData);
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load non-destructive migration audit.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchAudit();
  }, []);

  const handleDownloadSanitizedBundle = async () => {
    setExporting(true);
    try {
      const res = await fetch('/api/django-migration/export-bundle', { headers: authHeaders() });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || `Export failed (HTTP ${res.status})`);
      }
      const blob = new Blob([JSON.stringify(data.bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `swanexa-django-migration-bundle-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err?.message || 'Unable to download sanitized export bundle.');
    } finally {
      setExporting(false);
    }
  };

  const handleProbeDjango = async () => {
    setProbing(true);
    const result = await requestDjangoEndpoint('/health/', {
      baseUrl: probeUrl,
      tenantId,
      useSuperAdminToken: useSuperAdminAuth,
    });
    setProbeResult({
      checkedAt: new Date().toLocaleTimeString(),
      ok: result.ok,
      message: result.ok
        ? `Connected to Django ERP API (${result.status})`
        : result.error || 'Connection refused',
      latencyMs: result.latencyMs,
    });
    setProbing(false);
  };

  const filteredModules = useMemo(() => {
    const q = moduleFilter.trim().toLowerCase();
    if (!q) return DJANGO_MODULES_CATALOG;
    return DJANGO_MODULES_CATALOG.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.app.toLowerCase().includes(q) ||
        m.apiPrefix.toLowerCase().includes(q) ||
        m.models.some((model) => model.toLowerCase().includes(q))
    );
  }, [moduleFilter]);

  const backendMode = getActiveBackendMode();

  return (
    <div className="space-y-6 text-slate-200">
      {/* Header */}
      <div className="bg-[#091128] border border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-blue-400">
            <Server className="w-4 h-4" />
            <span>SWANNEXA AI · Django + DRF + PostgreSQL Architecture</span>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            Django Framework Migration &amp; Dual-Backend Control Centre
          </h2>
          <p className="text-xs text-slate-400">
            Non-destructive read-only audit of live `.swanexa-data` stores, unified PostgreSQL 16 schema, and DRF adapter bridge.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={fetchAudit}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#050918] border border-slate-700 hover:border-blue-400 text-xs font-semibold text-slate-200 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Re-run Audit</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadSanitizedBundle}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exporting ? 'Preparing Bundle...' : 'Export Sanitized Bundle'}</span>
          </button>
        </div>
      </div>

      {/* Error Notice */}
      {error && (
        <div className="bg-red-950/40 border border-red-800/70 rounded-lg px-4 py-3 text-xs text-red-200 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-red-300 underline cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Grid (Strict 4-column ceiling, tabular-nums, hairline border) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#091128] border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Legacy Stores Audited</span>
            <Database className="w-4 h-4 text-blue-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">
            {audit ? audit.totals.filesAudited : '—'}
          </p>
          <p className="text-[11px] text-emerald-400 font-mono">READ-ONLY · ZERO MUTATIONS</p>
        </div>

        <div className="bg-[#091128] border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>RBAC Users (Scrypt Parity)</span>
            <Lock className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">
            {audit ? `${audit.totals.scryptCompatibleUsers} / ${audit.totals.users}` : '—'}
          </p>
          <p className="text-[11px] text-slate-400 font-mono">
            {audit ? `${audit.totals.tenants} Institutional Tenants` : 'Loading...'}
          </p>
        </div>

        <div className="bg-[#091128] border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Modular Django Apps</span>
            <Layers className="w-4 h-4 text-violet-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">
            {audit?.djangoAppsCount ?? DJANGO_MODULES_CATALOG.length}
          </p>
          <p className="text-[11px] text-slate-400 font-mono">
            {audit?.postgresTablesCount ?? 27} PostgreSQL Tables
          </p>
        </div>

        <div className="bg-[#091128] border border-slate-800 rounded-xl p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Active Python Backend DB</span>
            <Activity className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-white tabular-nums">
            {pythonDb ? `Python ${pythonDb.pythonVersion}` : backendMode}
          </p>
          <p className="text-[11px] text-emerald-400 font-mono truncate">
            {pythonDb
              ? `SQLite ${pythonDb.sqliteVersion} · ${pythonDb.tables.length} Tables (${(pythonDb.dbSizeBytes / 1024).toFixed(1)} KB)`
              : getConfiguredDjangoBaseUrl() || 'Express + Python DB Bridge'}
          </p>
        </div>
      </div>

      {pythonDb && (
        <div className="bg-[#091128] border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-bold text-white">
              Embedded Python Database Active ({pythonDb.dbFile}) · Firebase JSON Removed
            </p>
            <p className="text-[11px] font-mono text-slate-400 tabular-nums">
              Tables: {pythonDb.tables.join(', ')} · Institutions: {pythonDb.counts.institutions} · Users: {pythonDb.counts.rbacUsers} · Files: {pythonDb.counts.uploadedFiles}
            </p>
          </div>
          <span className="text-[11px] font-mono text-emerald-300 shrink-0">WAL MODE · LIVE LOOPBACK</span>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 bg-[#050918] border border-slate-800 p-1.5 rounded-xl">
        {[
          { id: 'audit', label: 'Legacy Store Audit', icon: ShieldCheck },
          { id: 'modules', label: 'Django Modules & Endpoints', icon: FolderGit2 },
          { id: 'schema', label: 'PostgreSQL Schema & ETL', icon: FileCode2 },
          { id: 'adapter', label: 'React API Adapter & Cutover', icon: Terminal },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              type="button"
              key={tab.id}
              onClick={() => setActiveTab(tab.id as MigrationTab)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: NON-DESTRUCTIVE LEGACY STORE AUDIT */}
      {activeTab === 'audit' && (
        <div className="bg-[#091128] border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">Live `.swanexa-data` Integrity Ledger</h3>
              <p className="text-xs text-slate-400">
                Audited live from disk without touching production JSON documents or Firestore collections.
              </p>
            </div>
            {audit && (
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                Snapshot: {new Date(audit.generatedAt).toLocaleString()}
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#050918] text-slate-400 font-mono uppercase text-[10px] border-b border-slate-800">
                <tr>
                  <th className="px-4 py-3">Data Store File</th>
                  <th className="px-4 py-3">Size</th>
                  <th className="px-4 py-3">SHA-256 Digest (Prefix)</th>
                  <th className="px-4 py-3">Record Breakdown</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {(audit?.stores || []).map((store) => (
                  <tr key={store.fileName} className="hover:bg-slate-900/40">
                    <td className="px-4 py-3 font-mono font-semibold text-blue-300">{store.fileName}</td>
                    <td className="px-4 py-3 font-mono text-slate-300 tabular-nums">
                      {(store.sizeBytes / 1024).toFixed(1)} KB
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-400">
                      {store.sha256.slice(0, 16)}...
                    </td>
                    <td className="px-4 py-3 text-slate-300">
                      <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums">
                        {Object.entries(store.collections).map(([col, count]) => (
                          <span key={col}>
                            <span className="text-slate-400">{col}:</span>{' '}
                            <strong className="text-white">{count}</strong>
                          </span>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && (!audit || audit.stores.length === 0) && (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                      No legacy store files detected.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: DJANGO MODULES & ENDPOINTS */}
      {activeTab === 'modules' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-xs text-slate-400">
              All {DJANGO_MODULES_CATALOG.length} modular Django apps under `/django_backend/apps/` mapped to OpenAPI `/api/v1/*`.
            </p>
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={moduleFilter}
                onChange={(e) => setModuleFilter(e.target.value)}
                placeholder="Filter app, model, or endpoint..."
                className="w-full bg-[#091128] border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredModules.map((mod) => (
              <div
                key={mod.id}
                className="bg-[#091128] border border-slate-800 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-mono text-blue-400">{mod.app}</p>
                    <h4 className="text-sm font-bold text-white mt-0.5">{mod.title}</h4>
                  </div>
                  <code className="text-[11px] font-mono bg-[#050918] border border-slate-800 px-2 py-1 rounded text-emerald-300 shrink-0">
                    {mod.apiPrefix}
                  </code>
                </div>
                <div className="text-xs text-slate-300">
                  <span className="text-slate-500 font-mono text-[11px]">Models: </span>
                  <span className="font-mono text-[11px]">{mod.models.join(', ')}</span>
                </div>
                <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400 font-mono">
                  <span>RBAC: {mod.roles.join(', ')}</span>
                  <span className="text-slate-300">{mod.asyncTasks[0]}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: POSTGRESQL SCHEMA RECONCILIATION & ETL */}
      {activeTab === 'schema' && (
        <div className="space-y-4">
          <div className="bg-[#091128] border border-slate-800 rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-white">Legacy SQL Overlap Reconciliations</h3>
            <div className="space-y-3">
              {(audit?.schemaReconciliations || [
                {
                  area: 'faculty (001_course_timetable vs 003_facultyos)',
                  legacyConflict: 'Duplicate table name with differing employee_code/employee_id & weekly hour columns.',
                  postgresResolution: 'Unified into faculty_profiles preserving both weekly_target_hours, max_weekly_hours & qr_badge_code.',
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
              ]).map((rec) => (
                <div key={rec.area} className="bg-[#050918] border border-slate-800 rounded-lg p-3.5 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-white">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{rec.area}</span>
                  </div>
                  <p className="text-xs text-slate-400">Conflict: {rec.legacyConflict}</p>
                  <p className="text-xs text-emerald-300">Resolution: {rec.postgresResolution}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#091128] border border-slate-800 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Non-Destructive PostgreSQL Migration Runbook</h3>
            <pre className="bg-[#050918] border border-slate-800 rounded-lg p-4 text-[11px] font-mono text-slate-200 overflow-x-auto leading-relaxed">
{`# 1. Verify read-only JSON integrity against .swanexa-data
python3 django_backend/scripts/audit_legacy_store.py --data-dir .swanexa-data --verify

# 2. Apply unified PostgreSQL 16 schema & Django migrations
cd django_backend && python3 manage.py migrate

# 3. Dry-run ETL migration before committing
python3 manage.py migrate_from_legacy --dry-run

# 4. Execute idempotent ETL preserving existing users & scrypt passwords
python3 manage.py migrate_from_legacy`}
            </pre>
          </div>
        </div>
      )}

      {/* TAB 4: REACT ADAPTER & CUTOVER */}
      {activeTab === 'adapter' && (
        <div className="space-y-4">
          <div className="bg-[#091128] border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="space-y-1">
              <h3 className="text-sm font-bold text-white">Live Django DRF Connectivity Probe</h3>
              <p className="text-xs text-slate-400">
                Test connectivity from this React frontend (`src/services/djangoApiAdapter.ts`) to any deployed Django + Gunicorn instance.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="url"
                value={probeUrl}
                onChange={(e) => setProbeUrl(e.target.value)}
                placeholder="https://api.swanexa.ai"
                className="flex-1 bg-[#050918] border border-slate-700 rounded-lg px-3.5 py-2 text-xs font-mono text-slate-100 focus:outline-none focus:border-blue-400"
              />
              <button
                type="button"
                onClick={handleProbeDjango}
                disabled={probing}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {probing ? 'Testing /health/...' : 'Test Django /health/'}
              </button>
            </div>

            {probeResult && (
              <div
                className={`p-3 rounded-lg border text-xs font-mono flex items-center justify-between ${
                  probeResult.ok
                    ? 'bg-emerald-950/30 border-emerald-700 text-emerald-300'
                    : 'bg-amber-950/30 border-amber-700 text-amber-200'
                }`}
              >
                <span>
                  [{probeResult.checkedAt}] {probeResult.message}
                </span>
                <span className="tabular-nums">{probeResult.latencyMs}ms</span>
              </div>
            )}
          </div>

          <div className="bg-[#091128] border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800">
              <h3 className="text-sm font-bold text-white">Express-to-Django Endpoint Bridge Map</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#050918] text-slate-400 font-mono uppercase text-[10px] border-b border-slate-800">
                  <tr>
                    <th className="px-4 py-2.5">Express Route (Port 3000)</th>
                    <th className="px-4 py-2.5">Django DRF Target (/api/v1/*)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 font-mono text-[11px]">
                  {Object.entries(LEGACY_TO_DJANGO_ROUTE_MAP).map(([src, dst]) => (
                    <tr key={src}>
                      <td className="px-4 py-2.5 text-slate-300">{src}</td>
                      <td className="px-4 py-2.5 text-emerald-300">{dst}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DjangoMigrationPortal;
