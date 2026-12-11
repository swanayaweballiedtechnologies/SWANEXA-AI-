/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Cpu,
  Database,
  Download,
  Gauge,
  HardDrive,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { User } from '../db/mockDb';
import type { SystemDiagnosticsReport } from '../types/erpModules';
import {
  BackupSnapshotSummary,
  createSystemBackup,
  downloadSystemBackup,
  fetchSystemBackups,
  fetchSystemDiagnostics,
  recordDiagnosticNote,
} from '../utils/erpApi';

interface SystemOptimisationCenterProps {
  currentUser: User;
  institutionName: string;
}

export const SystemOptimisationCenter: React.FC<SystemOptimisationCenterProps> = ({
  currentUser,
  institutionName,
}) => {
  const [report, setReport] = useState<SystemDiagnosticsReport | null>(null);
  const [backups, setBackups] = useState<BackupSnapshotSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [loggingNote, setLoggingNote] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const role = String(currentUser.role || '').toUpperCase();
  const canManageBackups = ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'ACADEMIC_ADMIN'].includes(role);
  const canViewDiagnostics = canManageBackups || role === 'HOD' || role === 'EXAM_CONTROLLER';

  const loadAll = async () => {
    setLoading(true);
    setNotice(null);
    try {
      const diag = await fetchSystemDiagnostics();
      setReport(diag);
      if (canManageBackups) {
        const snapList = await fetchSystemBackups();
        setBackups(snapList);
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to retrieve diagnostics report.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (canViewDiagnostics) {
      loadAll();
    } else {
      setLoading(false);
    }
  }, [currentUser.id, role]);

  const handleCreateSnapshot = async () => {
    setCreatingBackup(true);
    setNotice(null);
    try {
      const created = await createSystemBackup();
      setNotice({
        type: 'ok',
        text: `Snapshot ${created.fileName} created (${created.sizeKb} KB · SHA-256 ${created.checksumSha256.slice(0, 12)}...).`,
      });
      const updated = await fetchSystemBackups();
      setBackups(updated);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Backup creation failed.' });
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleDownloadSnapshot = async (backupId: string) => {
    try {
      await downloadSystemBackup(backupId);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Snapshot download failed.' });
    }
  };

  const handleLogEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    setLoggingNote(true);
    try {
      await recordDiagnosticNote({
        severity: 'INFO',
        source: 'OPTIMISATION_CENTRE',
        message: noteInput.trim(),
        endpoint: '/api/erp/system/diagnostics',
      });
      setNoteInput('');
      setNotice({ type: 'ok', text: 'Diagnostic check logged to centralized telemetry.' });
      await loadAll();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Unable to log diagnostic note.' });
    } finally {
      setLoggingNote(false);
    }
  };

  if (!canViewDiagnostics) {
    return (
      <div className="p-10 rounded-xl bg-rose-950/30 border border-rose-500/30 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-rose-400 mx-auto" />
        <h3 className="text-lg font-serif text-white">Restricted Infrastructure Console</h3>
        <p className="text-xs text-slate-300">
          System diagnostics, database integrity audits, and encrypted backup snapshots are accessible only to Institutional Leadership, Administrators, HODs, and Exam Controllers.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="bg-[#0b132b]/85 border border-blue-500/20 rounded-xl p-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-amber-400 text-xs font-mono uppercase tracking-wider mb-1">
              <Cpu className="w-4 h-4" />
              <span>System Optimisation & Intelligence Centre</span>
            </div>
            <h2 className="text-2xl font-serif text-white tracking-tight">
              {institutionName} — Performance, Integrity & Backup Hub
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Real-time API latency telemetry, relational integrity checks, error monitoring, optimization advisories, and non-destructive JSON snapshots.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadAll}
              disabled={loading}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-lg text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              Run Live Diagnostics
            </button>
            {canManageBackups && (
              <button
                type="button"
                onClick={handleCreateSnapshot}
                disabled={creatingBackup}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-xs font-bold flex items-center gap-2 cursor-pointer"
              >
                {creatingBackup ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Archive className="w-3.5 h-3.5" />}
                Create Safe Backup
              </button>
            )}
          </div>
        </div>

        {notice && (
          <div
            className={`mt-4 px-4 py-2.5 rounded-lg border text-xs flex items-center justify-between ${
              notice.type === 'ok'
                ? 'bg-emerald-950/50 border-emerald-500/30 text-emerald-200'
                : 'bg-rose-950/50 border-rose-500/30 text-rose-200'
            }`}
          >
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="text-[11px] underline ml-3 cursor-pointer">
              Dismiss
            </button>
          </div>
        )}
      </div>

      {loading && !report ? (
        <div className="p-12 text-center text-slate-400 bg-[#0b132b]/70 border border-slate-800 rounded-xl">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-amber-400" />
          Collecting live telemetry & integrity checks...
        </div>
      ) : report ? (
        <>
          {/* KPI ROW */}
          <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="p-4 rounded-xl bg-[#0b132b]/80 border border-slate-800">
              <p className="text-[10px] font-mono uppercase text-slate-400">Uptime</p>
              <p className="text-xl font-bold text-white mt-1">{Math.floor(report.uptimeSeconds / 60)}m {report.uptimeSeconds % 60}s</p>
              <p className="text-[10px] text-slate-500 font-mono">{report.nodeVersion}</p>
            </div>
            <div className="p-4 rounded-xl bg-[#0b132b]/80 border border-slate-800">
              <p className="text-[10px] font-mono uppercase text-slate-400">Memory RSS / Heap</p>
              <p className="text-xl font-bold text-sky-400 mt-1">{report.memoryRssMb} MB</p>
              <p className="text-[10px] text-slate-500 font-mono">Heap Used: {report.heapUsedMb} MB</p>
            </div>
            <div className="p-4 rounded-xl bg-[#0b132b]/80 border border-slate-800">
              <p className="text-[10px] font-mono uppercase text-slate-400">Avg API Latency</p>
              <p className="text-xl font-bold text-emerald-400 mt-1">{report.avgLatencyMs} ms</p>
              <p className="text-[10px] text-slate-500 font-mono">{report.totalApiRequests} sampled reqs</p>
            </div>
            <div className="p-4 rounded-xl bg-[#0b132b]/80 border border-slate-800">
              <p className="text-[10px] font-mono uppercase text-slate-400">P95 Latency</p>
              <p className="text-xl font-bold text-amber-400 mt-1">{report.p95LatencyMs} ms</p>
              <p className="text-[10px] text-slate-500 font-mono">95th percentile</p>
            </div>
            <div className="p-4 rounded-xl bg-[#0b132b]/80 border border-slate-800">
              <p className="text-[10px] font-mono uppercase text-slate-400">24h Errors</p>
              <p className={`text-xl font-bold mt-1 ${report.errorCount24h > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                {report.errorCount24h}
              </p>
              <p className="text-[10px] text-slate-500 font-mono">Centralized Monitor</p>
            </div>
            <div className="p-4 rounded-xl bg-[#0b132b]/80 border border-slate-800">
              <p className="text-[10px] font-mono uppercase text-slate-400">Integrity Checks</p>
              <p className="text-xl font-bold text-emerald-400 mt-1">
                {report.integrityChecks.filter((c) => c.status === 'PASS').length}/{report.integrityChecks.length}
              </p>
              <p className="text-[10px] text-slate-500 font-mono">Relational Consistency</p>
            </div>
          </div>

          {/* DATA STORES + INTEGRITY CHECKS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#0b132b]/80 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Database className="w-4 h-4 text-amber-400" />
                Database Integrity & Cross-Module Consistency
              </h3>
              <div className="space-y-2.5">
                {report.integrityChecks.map((chk) => (
                  <div key={chk.checkName} className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-white">{chk.checkName}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">{chk.details}</p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 ${
                        chk.status === 'PASS'
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                          : chk.status === 'WARN'
                          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                          : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                      }`}
                    >
                      {chk.status} ({chk.affectedCount})
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#0b132b]/80 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-blue-400" />
                Persistent Store Health & Slowest Endpoints
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-[10px] font-mono uppercase text-slate-500 border-b border-slate-800">
                      <th className="py-2">Store</th>
                      <th className="py-2">Size</th>
                      <th className="py-2">Records</th>
                      <th className="py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {report.dataStores.map((st) => (
                      <tr key={st.name}>
                        <td className="py-2 font-mono text-slate-200">{st.name}</td>
                        <td className="py-2 text-slate-400">{st.sizeKb} KB</td>
                        <td className="py-2 text-slate-300">{st.recordCount}</td>
                        <td className="py-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                              st.status === 'HEALTHY'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {st.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="pt-2 border-t border-slate-800">
                <p className="text-[11px] font-mono uppercase text-slate-400 mb-2 flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-amber-400" /> Endpoint Latency Profile
                </p>
                {report.slowEndpoints.length === 0 ? (
                  <p className="text-xs text-slate-500">No endpoint latency samples recorded yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {report.slowEndpoints.map((ep) => (
                      <div key={ep.path} className="flex items-center justify-between text-xs bg-slate-950/60 px-3 py-1.5 rounded border border-slate-800/80">
                        <span className="font-mono text-slate-300 truncate max-w-[260px]">{ep.path}</span>
                        <span className="font-mono text-amber-300 shrink-0">{ep.avgMs} ms · {ep.calls} calls</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RECOMMENDATIONS & TELEMETRY EVENTS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#0b132b]/80 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                Actionable Optimisation Advisories
              </h3>
              <div className="space-y-2.5">
                {report.recommendations.map((rec) => (
                  <div key={rec.id} className="p-3.5 rounded-lg bg-slate-950/70 border border-slate-800 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-white">{rec.title}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                          rec.priority === 'HIGH'
                            ? 'bg-rose-500/20 text-rose-300'
                            : rec.priority === 'MEDIUM'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-blue-500/20 text-blue-300'
                        }`}
                      >
                        {rec.priority}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{rec.action}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#0b132b]/80 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-rose-400" />
                Centralized Error & Event Monitor
              </h3>
              <form onSubmit={handleLogEvent} className="flex gap-2">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Record manual diagnostic audit note..."
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-600"
                />
                <button
                  type="submit"
                  disabled={loggingNote || !noteInput.trim()}
                  className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {loggingNote ? 'Saving...' : 'Log Event'}
                </button>
              </form>
              <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                {report.recentErrors.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-lg">
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 mx-auto mb-1" />
                    No centralized error events logged.
                  </div>
                ) : (
                  report.recentErrors.map((ev) => (
                    <div key={ev.id} className="p-3 rounded-lg bg-slate-950/70 border border-slate-800 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] text-slate-400">
                          {ev.source} {ev.endpoint ? `· ${ev.endpoint}` : ''}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                            ev.severity === 'ERROR'
                              ? 'bg-rose-500/20 text-rose-300'
                              : ev.severity === 'WARN'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-blue-500/20 text-blue-300'
                          }`}
                        >
                          {ev.severity}
                        </span>
                      </div>
                      <p className="text-slate-200">{ev.message}</p>
                      <p className="text-[10px] text-slate-500 font-mono">{new Date(ev.timestamp).toLocaleString()}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* BACKUP SNAPSHOTS */}
          {canManageBackups && (
            <div className="bg-[#0b132b]/80 border border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400" />
                  Non-Destructive Backup & Recovery Vault ({backups.length})
                </h3>
                <span className="text-[11px] font-mono text-slate-400">SHA-256 Verified JSON Snapshots</span>
              </div>
              {backups.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No snapshots generated yet. Click &ldquo;Create Safe Backup&rdquo; above to capture an immutable institutional snapshot.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="text-[10px] font-mono uppercase text-slate-500 border-b border-slate-800">
                        <th className="py-2">Snapshot ID</th>
                        <th className="py-2">Created By</th>
                        <th className="py-2">Timestamp</th>
                        <th className="py-2">Size</th>
                        <th className="py-2">SHA-256 Checksum</th>
                        <th className="py-2 text-right">Export</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60">
                      {backups.map((bk) => (
                        <tr key={bk.id}>
                          <td className="py-2.5 font-mono text-amber-300">{bk.id}</td>
                          <td className="py-2.5 text-slate-200">{bk.createdBy}</td>
                          <td className="py-2.5 text-slate-400">{new Date(bk.createdAt).toLocaleString()}</td>
                          <td className="py-2.5 text-slate-300">{bk.sizeKb} KB</td>
                          <td className="py-2.5 font-mono text-[11px] text-slate-400">{bk.checksumSha256.slice(0, 18)}...</td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleDownloadSnapshot(bk.id)}
                              className="px-3 py-1 rounded bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-200 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3 h-3" /> Download JSON
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      ) : null}
    </div>
  );
};
