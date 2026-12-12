/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Search,
  RefreshCw,
  Plus,
  ExternalLink,
  X,
  ArrowRight,
  Lock,
  Key,
  Cloud,
  Server,
  Activity,
  LogOut,
  AlertTriangle,
  Download,
  ShieldCheck,
  Eye,
  EyeOff,
  RotateCcw,
  Star,
  Sparkles,
} from 'lucide-react';
import type {
  Tenant,
  TrialRequest,
  QuoteEnquiry,
  EmailLog,
  TenantStatus,
  QuoteEnquiryStatus,
  InstitutionType,
  PackageType,
} from '../types/saas';
import type {
  EarlyAccessAdminOverview,
  FeatureRequestStatus,
} from '../types/earlyAccess';
import {
  getSuperAdminToken,
  setSuperAdminToken,
  setAuthToken,
  getSuperAdminAuthHeaders,
} from '../utils/authSession';
import DjangoMigrationPortal from './DjangoMigrationPortal';

interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  tenantId: string;
  action: string;
  details: string;
}

interface SuperAdminSaaSConsoleProps {
  onBackToLanding?: () => void;
  onLaunchTenantWorkspace?: (tenant: Tenant) => void;
}

export default function SuperAdminSaaSConsole({
  onBackToLanding,
  onLaunchTenantWorkspace,
}: SuperAdminSaaSConsoleProps) {
  // Server-backed authentication state (no hardcoded passcodes or sessionStorage bypass)
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => Boolean(getSuperAdminToken()));
  const [statusLoading, setStatusLoading] = useState<boolean>(true);
  const [configuredOnServer, setConfiguredOnServer] = useState<boolean>(true);
  const [expectedUsername, setExpectedUsername] = useState<string>('AADITHYAN M MENON');

  const [loginUsername, setLoginUsername] = useState('AADITHYAN M MENON');
  const [loginPassword, setLoginPassword] = useState('');
  const [confirmSetupPassword, setConfirmSetupPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Cloud Platform Selector State
  const [selectedPlatform, setSelectedPlatform] = useState<string>('gcp-cloudrun');
  const [selectedRegion, setSelectedRegion] = useState<string>('asia-southeast1');
  const [scaleToZero, setScaleToZero] = useState<boolean>(true);
  const [sslActive, setSslActive] = useState<boolean>(true);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);

  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [trialRequests, setTrialRequests] = useState<TrialRequest[]>([]);
  const [quoteEnquiries, setQuoteEnquiries] = useState<QuoteEnquiry[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailLog[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [earlyAccessOverview, setEarlyAccessOverview] = useState<EarlyAccessAdminOverview | null>(null);

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<
    'trials' | 'tenants' | 'quotes' | 'early-access' | 'emails' | 'audit-logs' | 'cloud-platform' | 'django-migration'
  >('trials');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modal states
  const [selectedTrialForApproval, setSelectedTrialForApproval] = useState<TrialRequest | null>(null);
  const [approvalDays, setApprovalDays] = useState(14);
  const [approvalRemarks, setApprovalRemarks] = useState('');
  const [processingAction, setProcessingAction] = useState(false);

  // Direct tenant provision modal
  const [isNewTenantModalOpen, setIsNewTenantModalOpen] = useState(false);
  const [newTenantForm, setNewTenantForm] = useState({
    institutionName: '',
    officialEmail: '',
    contactPerson: '',
    phone: '',
    institutionType: 'COLLEGE' as InstitutionType,
    packageType: 'COMPLETE' as PackageType,
    status: 'TRIAL_ACTIVE' as TenantStatus,
    trialDays: 14,
    maxStudentsLimit: 100,
    city: 'India',
  });

  // Check if Super Admin passphrase has been configured on the backend
  useEffect(() => {
    let active = true;
    fetch('/api/auth/superadmin/status')
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        setConfiguredOnServer(Boolean(data.configured));
        if (data.username) {
          setExpectedUsername(data.username);
          setLoginUsername(data.username);
        }
      })
      .catch(() => {
        if (active) setConfiguredOnServer(true);
      })
      .finally(() => {
        if (active) setStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  const handleUnauthorizedResponse = () => {
    setSuperAdminToken(null);
    setIsAuthenticated(false);
    setLoginError('Session expired or unauthorized. Please sign in again.');
  };

  const handleSuperAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    if (!configuredOnServer && loginPassword !== confirmSetupPassword) {
      setLoginError('Passphrases do not match.');
      return;
    }

    setAuthSubmitting(true);
    try {
      const endpoint = configuredOnServer
        ? '/api/auth/superadmin/login'
        : '/api/auth/superadmin/setup';

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername.trim(),
          password: loginPassword,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (data.requiresSetup) {
          setConfiguredOnServer(false);
        }
        setLoginError(data.error || 'Authentication rejected.');
        return;
      }

      setSuperAdminToken(data.token || null);
      setAuthToken(data.token || null);
      setIsAuthenticated(true);
      setLoginPassword('');
      setConfirmSetupPassword('');
    } catch {
      setLoginError('Unable to reach server authentication endpoint.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSuperAdminLogout = async () => {
    const token = getSuperAdminToken();
    if (token) {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setSuperAdminToken(null);
    setIsAuthenticated(false);
    setLoginPassword('');
    setConfirmSetupPassword('');
  };

  const fetchOverview = async () => {
    setLoading(true);
    try {
      const [overviewRes, auditRes, eaRes] = await Promise.all([
        fetch('/api/saas/super-admin/overview', {
          headers: getSuperAdminAuthHeaders(),
        }),
        fetch('/api/saas/super-admin/audit-logs', {
          headers: getSuperAdminAuthHeaders(),
        }),
        fetch('/api/early-access/admin/overview', {
          headers: getSuperAdminAuthHeaders(),
        }),
      ]);

      if (overviewRes.status === 401 || overviewRes.status === 403) {
        handleUnauthorizedResponse();
        return;
      }

      if (overviewRes.ok) {
        const data = await overviewRes.json();
        setTenants(data.tenants || []);
        setTrialRequests(data.trialRequests || []);
        setQuoteEnquiries(data.quoteEnquiries || []);
        setEmailLogs(data.emailLogs || []);
      }

      if (auditRes.ok) {
        const auditData = await auditRes.json();
        setAuditLogs(auditData.auditLogs || []);
      }

      if (eaRes.ok) {
        const eaData = await eaRes.json();
        setEarlyAccessOverview({
          stats: eaData.stats,
          moduleUsage: eaData.moduleUsage || [],
          sessions: eaData.sessions || [],
          feedback: eaData.feedback || [],
          featureRequests: eaData.featureRequests || [],
        });
      }
    } catch (err: any) {
      console.warn('Could not fetch SaaS overview:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchOverview();
    }
  }, [isAuthenticated]);

  const handleDownloadBackup = async () => {
    setActionNotice(null);
    try {
      const res = await fetch('/api/saas/super-admin/backup', {
        headers: getSuperAdminAuthHeaders(),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorizedResponse();
        return;
      }
      const backupPayload = await res.json();
      const blob = new Blob([JSON.stringify(backupPayload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `swannexa-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setActionNotice({ type: 'success', text: 'Encrypted-store JSON backup downloaded and audit logged.' });
      fetchOverview();
    } catch {
      setActionNotice({ type: 'error', text: 'Failed to export database snapshot.' });
    }
  };

  // Super Admin Lock / First-Run Setup Screen
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-[#050918] text-slate-100 flex flex-col items-center justify-center p-6 font-sans">
        <div className="w-full max-w-md bg-[#060b1d] border border-blue-500/25 rounded-2xl shadow-2xl overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-blue-500 via-violet-500 to-blue-400" />

          <div className="p-8 space-y-6">
            <div className="text-center space-y-2">
              <div className="w-14 h-14 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center mx-auto text-blue-300">
                <Lock className="w-7 h-7" />
              </div>
              <span className="text-[10px] font-mono uppercase tracking-widest text-blue-400 font-bold block">
                SWANNEXA AI · SERVER-VERIFIED GATEWAY
              </span>
              <h1 className="text-2xl font-serif font-bold text-white">
                {configuredOnServer ? 'Super Admin Console Locked' : 'Initialize Super Admin Passphrase'}
              </h1>
              <p className="text-xs text-slate-400">
                {configuredOnServer
                  ? `Authenticate as ${expectedUsername} to manage multi-tenant campuses, trials, audit logs, and backups.`
                  : `First-time setup: create your master 8+ character passphrase for Super Admin (${expectedUsername}). Stored via scrypt hash on the server.`}
              </p>
            </div>

            {loginError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs rounded-lg flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            {statusLoading ? (
              <p className="text-center text-xs text-slate-400 font-mono py-4">Checking server security status...</p>
            ) : (
              <form onSubmit={handleSuperAdminSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                    Super Admin Username *
                  </label>
                  <div className="relative">
                    <Key className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                    <input
                      type="text"
                      required
                      value={loginUsername}
                      onChange={(e) => setLoginUsername(e.target.value)}
                      placeholder={expectedUsername}
                      className="w-full bg-[#0b132b] border border-slate-700 rounded-lg pl-10 pr-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-400 font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                    {configuredOnServer ? 'Passphrase *' : 'Create Passphrase (8+ chars) *'}
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={configuredOnServer ? 1 : 8}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter passphrase"
                      className="w-full bg-[#0b132b] border border-slate-700 rounded-lg pl-10 pr-10 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-400 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200 cursor-pointer"
                      aria-label={showPassword ? 'Hide passphrase' : 'Show passphrase'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {!configuredOnServer && (
                  <div className="space-y-1.5">
                    <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                      Confirm Passphrase *
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={confirmSetupPassword}
                        onChange={(e) => setConfirmSetupPassword(e.target.value)}
                        placeholder="Re-enter passphrase"
                        className="w-full bg-[#0b132b] border border-slate-700 rounded-lg pl-10 pr-10 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-400 font-mono"
                      />
                    </div>
                  </div>
                )}

                <div className="pt-2 flex items-center justify-between gap-3">
                  {onBackToLanding && (
                    <button
                      type="button"
                      onClick={onBackToLanding}
                      className="px-4 py-2.5 rounded-lg bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
                    >
                      ← Back
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={authSubmitting}
                    className="flex-grow px-6 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-50 text-white text-xs font-mono font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-2"
                  >
                    <span>
                      {authSubmitting
                        ? 'Verifying...'
                        : configuredOnServer
                        ? 'Unlock Console'
                        : 'Configure & Unlock'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  const handleApproveTrial = async () => {
    if (!selectedTrialForApproval) return;
    setProcessingAction(true);
    setActionNotice(null);
    try {
      const res = await fetch(`/api/saas/super-admin/trials/${selectedTrialForApproval.id}/approve`, {
        method: 'POST',
        headers: getSuperAdminAuthHeaders(),
        body: JSON.stringify({
          trialDays: approvalDays,
          remarks: approvalRemarks || `Approved for a ${approvalDays}-day isolated evaluation sandbox.`,
          reviewedBy: `${expectedUsername} (Super Admin)`,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorizedResponse();
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Approval failed');
      }

      setActionNotice({
        type: 'success',
        text: `Approved trial for ${data.tenant.institutionName}. Tenant code ${data.tenant.institutionCode} provisioned.`,
      });
      setSelectedTrialForApproval(null);
      setApprovalRemarks('');
      fetchOverview();
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err.message });
    } finally {
      setProcessingAction(false);
    }
  };

  const handleRejectTrial = async (trialId: string) => {
    const reason = prompt('Enter rejection remarks for this institution application:');
    if (reason === null) return;
    setProcessingAction(true);
    try {
      const res = await fetch(`/api/saas/super-admin/trials/${trialId}/reject`, {
        method: 'POST',
        headers: getSuperAdminAuthHeaders(),
        body: JSON.stringify({ remarks: reason || 'Not approved at this time.' }),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorizedResponse();
        return;
      }
      const data = await res.json();
      if (res.ok && data.success) {
        setActionNotice({ type: 'success', text: 'Trial request declined and logged.' });
        fetchOverview();
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err.message });
    } finally {
      setProcessingAction(false);
    }
  };

  const handleCreateTenant = async (e: React.FormEvent) => {
    e.preventDefault();
    setProcessingAction(true);
    try {
      const res = await fetch('/api/saas/super-admin/tenants', {
        method: 'POST',
        headers: getSuperAdminAuthHeaders(),
        body: JSON.stringify(newTenantForm),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorizedResponse();
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to provision institution');
      }
      setIsNewTenantModalOpen(false);
      setActionNotice({
        type: 'success',
        text: `Provisioned ${data.tenant.institutionName} (${data.tenant.institutionCode}).`,
      });
      fetchOverview();
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err.message });
    } finally {
      setProcessingAction(false);
    }
  };

  const handleUpdateTenantStatus = async (tenantId: string, status: TenantStatus) => {
    setProcessingAction(true);
    try {
      const res = await fetch(`/api/saas/super-admin/tenants/${tenantId}`, {
        method: 'PATCH',
        headers: getSuperAdminAuthHeaders(),
        body: JSON.stringify({ status }),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorizedResponse();
        return;
      }
      const data = await res.json();
      if (res.ok && data.success) {
        setActionNotice({ type: 'success', text: `Updated tenant status to ${status}.` });
        fetchOverview();
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err.message });
    } finally {
      setProcessingAction(false);
    }
  };

  const handleExtendTrial = async (tenantId: string) => {
    const daysStr = prompt('Additional trial days to add:', '14');
    if (!daysStr) return;
    const days = parseInt(daysStr, 10);
    if (isNaN(days) || days <= 0) return;

    setProcessingAction(true);
    try {
      const res = await fetch(`/api/saas/super-admin/tenants/${tenantId}`, {
        method: 'PATCH',
        headers: getSuperAdminAuthHeaders(),
        body: JSON.stringify({ extendTrialDays: days, status: 'TRIAL_ACTIVE' }),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorizedResponse();
        return;
      }
      const data = await res.json();
      if (res.ok && data.success) {
        setActionNotice({ type: 'success', text: `Trial extended by ${days} days.` });
        fetchOverview();
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err.message });
    } finally {
      setProcessingAction(false);
    }
  };

  const handleToggleTenant3dAddon = async (tenantId: string, enable3d: boolean) => {
    setProcessingAction(true);
    try {
      const res = await fetch(`/api/saas/tenants/${tenantId}/campus-config`, {
        method: 'PATCH',
        headers: getSuperAdminAuthHeaders(),
        body: JSON.stringify({
          addon3dNavigation: enable3d,
          addon3dModelingStatus: enable3d ? 'ACTIVE' : 'PREVIEW',
          campusNavActivated: true,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorizedResponse();
        return;
      }
      const data = await res.json();
      if (res.ok && data.ok) {
        setActionNotice({
          type: 'success',
          text: `Updated 3D Campus Navigation Add-on to ${enable3d ? 'ACTIVE' : 'Standard 2D + Preview'}.`,
        });
        fetchOverview();
      } else {
        throw new Error(data.error || 'Failed to update 3D campus configuration.');
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err?.message || 'Unable to update 3D add-on.' });
    } finally {
      setProcessingAction(false);
    }
  };

  const handleUpdateQuote = async (enquiryId: string, status: QuoteEnquiryStatus) => {
    const notes = prompt(`Update quote to ${status}. Internal remarks:`, '');
    if (notes === null) return;

    setProcessingAction(true);
    try {
      const res = await fetch(`/api/saas/super-admin/quotes/${enquiryId}`, {
        method: 'PATCH',
        headers: getSuperAdminAuthHeaders(),
        body: JSON.stringify({
          status,
          assignedNotes: notes,
          sendProposalEmail: status === 'PROPOSAL_SENT',
        }),
      });
      if (res.status === 401 || res.status === 403) {
        handleUnauthorizedResponse();
        return;
      }
      const data = await res.json();
      if (res.ok && data.success) {
        setActionNotice({ type: 'success', text: `Quote status updated to ${status}.` });
        fetchOverview();
      }
    } catch (err: any) {
      setActionNotice({ type: 'error', text: err.message });
    } finally {
      setProcessingAction(false);
    }
  };

  const filteredTenants = tenants.filter(
    (t) =>
      t.institutionName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.officialEmail.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.institutionCode.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredTrials = trialRequests.filter(
    (tr) =>
      tr.institutionName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tr.officialEmail.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredQuotes = quoteEnquiries.filter(
    (q) =>
      q.institutionName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      q.officialEmail.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const filteredEmails = emailLogs.filter(
    (el) =>
      el.to.toLowerCase().includes(searchQuery.toLowerCase()) ||
      el.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (el.institutionName && el.institutionName.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const filteredAudits = auditLogs.filter(
    (a) =>
      a.action.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.actorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.details.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#050918] text-slate-100 flex flex-col font-sans">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-[#060b1d]/95 border-b border-blue-500/20 px-6 py-4 flex items-center justify-between gap-4 backdrop-blur-md">
        <div className="flex items-center gap-3">
          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="px-3 py-1.5 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
            >
              ← Landing
            </button>
          )}
          <div className="flex items-center gap-2 border-l border-slate-800 pl-3">
            <span className="text-base font-serif font-bold tracking-widest text-blue-300">
              SWANNEXA AI
            </span>
            <span className="text-[10px] tracking-wider text-violet-300 font-mono uppercase">
              Super Admin (@{expectedUsername})
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="px-3 py-1.5 bg-[#0b132b] hover:bg-blue-500/15 border border-blue-500/30 rounded-lg text-blue-200 text-xs font-mono font-semibold cursor-pointer flex items-center gap-1.5"
            title="Export JSON database backup snapshot"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Backup JSON</span>
          </button>

          <button
            type="button"
            onClick={fetchOverview}
            disabled={loading}
            className="p-2 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 rounded-lg text-slate-300 hover:text-blue-300 transition-colors cursor-pointer"
            title="Refresh SaaS Overview"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => setIsNewTenantModalOpen(true)}
            className="px-3.5 py-1.5 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-mono font-bold uppercase rounded-lg cursor-pointer transition-all flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Provision Tenant</span>
          </button>

          <button
            type="button"
            onClick={handleSuperAdminLogout}
            className="px-3 py-1.5 bg-[#0b132b] hover:bg-rose-500/15 border border-slate-700 hover:border-rose-500/35 text-rose-300 rounded-lg text-xs font-mono font-bold transition-colors cursor-pointer flex items-center gap-1.5"
            title="Lock Super Admin Console"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Lock Portal</span>
          </button>
        </div>
      </header>

      {/* Overview Stat Banners */}
      <div className="bg-[#060b1d] border-b border-slate-800/80 px-6 py-4">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-3.5 glass-card rounded-xl">
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider block">
              Trial Requests
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold font-mono tabular-nums text-blue-300">
                {trialRequests.filter((tr) => tr.status === 'PENDING').length}
              </span>
              <span className="text-xs text-slate-400">pending review</span>
            </div>
          </div>

          <div className="p-3.5 glass-card rounded-xl">
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider block">
              Institution Tenants
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold font-mono tabular-nums text-emerald-400">
                {tenants.length}
              </span>
              <span className="text-xs text-slate-400">isolated sandboxes</span>
            </div>
          </div>

          <div className="p-3.5 glass-card rounded-xl">
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider block">
              Quote Enquiries
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold font-mono tabular-nums text-violet-300">
                {quoteEnquiries.length}
              </span>
              <span className="text-xs text-slate-400">sales requests</span>
            </div>
          </div>

          <div className="p-3.5 glass-card rounded-xl">
            <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider block">
              Security Audit Events
            </span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-2xl font-bold font-mono tabular-nums text-sky-300">
                {auditLogs.length}
              </span>
              <span className="text-xs text-slate-400">server log entries</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl mx-auto w-full p-6 space-y-6">
        {actionNotice && (
          <div
            className={`p-3.5 rounded-lg border flex items-center justify-between text-xs font-medium ${
              actionNotice.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            <span>{actionNotice.text}</span>
            <button type="button" onClick={() => setActionNotice(null)} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Tab Selection */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-3">
          <div className="flex flex-wrap bg-[#091128] p-1 border border-slate-800 rounded-xl text-xs font-semibold gap-1">
            {[
              { id: 'trials', label: `Trial Requests (${trialRequests.length})` },
              { id: 'tenants', label: `Tenants (${tenants.length})` },
              { id: 'quotes', label: `Sales Quotes (${quoteEnquiries.length})` },
              {
                id: 'early-access',
                label: `Early Access Admin (${earlyAccessOverview?.stats.totalSessions || 0})`,
              },
              { id: 'emails', label: `Emails (${emailLogs.length})` },
              { id: 'audit-logs', label: `Audit Logs (${auditLogs.length})` },
            ].map((tab) => (
              <button
                type="button"
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setActiveTab('cloud-platform')}
              className={`px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'cloud-platform'
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white font-bold'
                  : 'text-blue-300 hover:text-white hover:bg-blue-500/10'
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Cloud Platform Selector</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('django-migration')}
              className={`px-3.5 py-1.5 rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'django-migration'
                  ? 'bg-gradient-to-r from-blue-600 to-violet-600 text-white font-bold'
                  : 'text-emerald-300 hover:text-white hover:bg-emerald-500/10'
              }`}
            >
              <Server className="w-3.5 h-3.5" />
              <span>Django &amp; Postgres Migration</span>
            </button>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search college, email, or event..."
              className="w-full bg-[#091128] border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-400"
            />
          </div>
        </div>

        {/* TAB 1: TRIAL REQUESTS */}
        {activeTab === 'trials' && (
          <div className="glass-card rounded-xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-800">
              <h2 className="text-base font-serif font-bold text-white">Free Trial Onboarding Queue</h2>
              <p className="text-xs text-slate-400">Approve institutional registrations to provision isolated sandboxes.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-[#050918] text-slate-400 uppercase font-mono text-[10px] tracking-wider border-b border-slate-800">
                  <tr>
                    <th className="p-3.5">Institution / Contact</th>
                    <th className="p-3.5">Type &amp; Package</th>
                    <th className="p-3.5">City</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Submitted</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredTrials.map((tr) => (
                    <tr key={tr.id} className="hover:bg-blue-500/5 transition-colors">
                      <td className="p-3.5 space-y-0.5">
                        <p className="font-bold text-white">{tr.institutionName}</p>
                        <p className="text-slate-400">
                          {tr.contactPerson} · <span className="text-blue-300">{tr.officialEmail}</span>
                        </p>
                        <p className="text-[10px] font-mono text-slate-500">{tr.phone}</p>
                      </td>
                      <td className="p-3.5">
                        <span className="text-[10px] font-mono text-slate-300 uppercase block">{tr.institutionType}</span>
                        <span className="font-semibold text-violet-300 text-[11px]">{tr.packageType}</span>
                      </td>
                      <td className="p-3.5 text-slate-400">{tr.city || 'India'}</td>
                      <td className="p-3.5 font-mono text-[10px] font-bold uppercase">
                        <span
                          className={
                            tr.status === 'APPROVED'
                              ? 'text-emerald-400'
                              : tr.status === 'REJECTED'
                              ? 'text-rose-400'
                              : 'text-blue-300'
                          }
                        >
                          {tr.status}
                        </span>
                      </td>
                      <td className="p-3.5 font-mono tabular-nums text-[11px] text-slate-400">
                        {tr.createdAt.substring(0, 10)}
                      </td>
                      <td className="p-3.5 text-right space-x-2">
                        {tr.status === 'PENDING' && (
                          <>
                            <button
                              type="button"
                              onClick={() => setSelectedTrialForApproval(tr)}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[11px] font-bold cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRejectTrial(tr.id)}
                              className="px-2.5 py-1 bg-[#0b132b] hover:bg-rose-600/20 text-rose-300 border border-slate-700 rounded text-[11px] font-bold cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        )}
                        {tr.status === 'APPROVED' && tr.approvedTenantId && (
                          <span className="text-[10px] font-mono text-emerald-400">Tenant: {tr.approvedTenantId}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filteredTrials.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-500 italic">
                        No trial requests found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 2: TENANTS */}
        {activeTab === 'tenants' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredTenants.map((t) => (
              <div key={t.id} className="glass-card rounded-xl p-5 space-y-4">
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[10px] font-mono font-bold">
                      <span className="text-blue-300">{t.institutionCode}</span>
                      <span className="text-slate-600">·</span>
                      <span
                        className={
                          t.status === 'ACTIVE_PAID' || t.status === 'TRIAL_ACTIVE'
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }
                      >
                        {t.status.replace('_', ' ')}
                      </span>
                    </div>
                    <h3 className="text-base font-serif font-bold text-white">{t.institutionName}</h3>
                    <p className="text-xs text-slate-400">
                      {t.contactPerson} · <span className="text-blue-300">{t.officialEmail}</span>
                    </p>
                  </div>

                  {onLaunchTenantWorkspace && (
                    <button
                      type="button"
                      onClick={() => onLaunchTenantWorkspace(t)}
                      className="p-2 bg-[#0b132b] hover:bg-blue-600 border border-slate-700 rounded-lg text-slate-200 transition-colors cursor-pointer"
                      title="Open Campus Workspace"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-4 gap-2 p-3 bg-[#050918]/80 rounded-lg border border-slate-800 text-xs font-mono">
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase block">Tier</span>
                    <strong className="text-slate-200">{t.packageType}</strong>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase block">Cap</span>
                    <strong className="text-slate-200 tabular-nums">{t.maxStudentsLimit}</strong>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase block">3D Campus</span>
                    <strong className={t.addon3dNavigation ? 'text-emerald-400' : 'text-amber-300'}>
                      {t.addon3dNavigation ? 'ACTIVE' : '2D ONLY'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-500 uppercase block">Expires</span>
                    <strong className="text-blue-300 tabular-nums">
                      {t.trialExpiresAt ? t.trialExpiresAt.substring(0, 10) : 'Active'}
                    </strong>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleExtendTrial(t.id)}
                      className="px-2.5 py-1 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-200 rounded font-semibold cursor-pointer"
                    >
                      Extend Trial
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleTenant3dAddon(t.id, !t.addon3dNavigation)}
                      className={`px-2.5 py-1 rounded font-semibold border cursor-pointer ${
                        t.addon3dNavigation
                          ? 'bg-blue-600/20 text-blue-300 border-blue-500/35'
                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {t.addon3dNavigation ? '3D On' : 'Enable 3D'}
                    </button>
                    {t.status === 'TRIAL_ACTIVE' && (
                      <button
                        type="button"
                        onClick={() => handleUpdateTenantStatus(t.id, 'ACTIVE_PAID')}
                        className="px-2.5 py-1 bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 rounded font-semibold cursor-pointer"
                      >
                        Activate Paid
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      handleUpdateTenantStatus(t.id, t.status === 'SUSPENDED' ? 'TRIAL_ACTIVE' : 'SUSPENDED')
                    }
                    className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                      t.status === 'SUSPENDED'
                        ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-300 border border-rose-500/25'
                    }`}
                  >
                    {t.status === 'SUSPENDED' ? 'Unsuspend' : 'Suspend'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* TAB 3: SALES QUOTES */}
        {activeTab === 'quotes' && (
          <div className="glass-card rounded-xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-[#050918] text-slate-400 uppercase font-mono text-[10px] tracking-wider border-b border-slate-800">
                  <tr>
                    <th className="p-3.5">Institution</th>
                    <th className="p-3.5">Students</th>
                    <th className="p-3.5">Modules</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Timeline</th>
                    <th className="p-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredQuotes.map((q) => (
                    <tr key={q.id} className="hover:bg-blue-500/5 transition-colors">
                      <td className="p-3.5 space-y-0.5">
                        <p className="font-bold text-white">{q.institutionName}</p>
                        <p className="text-slate-400">
                          {q.contactPerson} · <span className="text-blue-300">{q.officialEmail}</span>
                        </p>
                      </td>
                      <td className="p-3.5 font-mono text-violet-300 tabular-nums">{q.studentCount}</td>
                      <td className="p-3.5 text-[11px] text-slate-300 max-w-xs">
                        {q.requiredServices.join(' · ')}
                      </td>
                      <td className="p-3.5 font-mono text-[10px] font-bold uppercase text-blue-300">{q.status}</td>
                      <td className="p-3.5 font-mono text-slate-400 text-[11px]">{q.preferredTimeline}</td>
                      <td className="p-3.5 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => handleUpdateQuote(q.id, 'PROPOSAL_SENT')}
                          className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-[11px] font-bold cursor-pointer"
                        >
                          Mark Sent
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateQuote(q.id, 'WON')}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[11px] font-bold cursor-pointer"
                        >
                          Mark Won
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredQuotes.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-500 italic">
                        No quote enquiries found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3B: EARLY ACCESS ADMIN DASHBOARD */}
        {activeTab === 'early-access' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="text-[10px] font-mono font-bold uppercase text-amber-300 block">
                  EARLY ACCESS ADMIN CONSOLE
                </span>
                <h2 className="text-xl font-serif font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-300" />
                  <span>Early Access Usage, Sessions &amp; Roadmap Governance</span>
                </h2>
              </div>

              <button
                type="button"
                disabled={processingAction}
                onClick={async () => {
                  setProcessingAction(true);
                  try {
                    const res = await fetch('/api/early-access/workspace/reset', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({}),
                    });
                    if (res.ok) {
                      setActionNotice({
                        type: 'success',
                        text: 'All isolated Early Access & Demo sandboxes reset without affecting production data.',
                      });
                      fetchOverview();
                    }
                  } catch {
                    setActionNotice({ type: 'error', text: 'Sandbox reset failed.' });
                  } finally {
                    setProcessingAction(false);
                  }
                }}
                className="px-3.5 py-2 bg-[#0b132b] hover:bg-amber-500/15 border border-amber-400/35 text-amber-200 rounded-lg text-xs font-mono font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Sandbox Workspaces</span>
              </button>
            </div>

            {earlyAccessOverview && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                  {[
                    { label: 'Total Sessions', value: earlyAccessOverview.stats.totalSessions, color: 'text-blue-300' },
                    { label: 'Active (24h)', value: earlyAccessOverview.stats.activeLast24h, color: 'text-emerald-400' },
                    {
                      label: 'College vs Academy',
                      value: `${earlyAccessOverview.stats.collegeSessions} / ${earlyAccessOverview.stats.academySessions}`,
                      color: 'text-violet-300',
                    },
                    {
                      label: 'Module Hits',
                      value: earlyAccessOverview.stats.totalModuleInteractions,
                      color: 'text-sky-300',
                    },
                    {
                      label: 'Avg Rating',
                      value: `${earlyAccessOverview.stats.averageRating} / 5`,
                      color: 'text-amber-300',
                    },
                  ].map((stat) => (
                    <div key={stat.label} className="glass-card p-3.5 rounded-xl">
                      <span className="text-[10px] font-mono uppercase text-slate-400 block">{stat.label}</span>
                      <strong className={`text-xl font-mono tabular-nums mt-1 block ${stat.color}`}>
                        {stat.value}
                      </strong>
                    </div>
                  ))}
                </div>

                {/* Module Usage & Roadmap Status Moderation */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-5 glass-card rounded-xl p-5 space-y-4">
                    <h3 className="text-sm font-serif font-bold text-white">Popular Sandbox Modules</h3>
                    <div className="space-y-3">
                      {earlyAccessOverview.moduleUsage.map((m) => {
                        const maxHits = earlyAccessOverview.moduleUsage[0]?.count || 1;
                        const pct = Math.min(100, Math.round((m.count / maxHits) * 100));
                        return (
                          <div key={m.module} className="space-y-1 text-xs">
                            <div className="flex justify-between text-slate-300 font-mono">
                              <span>{m.module}</span>
                              <strong className="tabular-nums text-blue-300">{m.count}</strong>
                            </div>
                            <div className="h-2 bg-[#050918] rounded-full overflow-hidden border border-slate-800">
                              <div className="h-full bg-gradient-to-r from-blue-500 to-violet-500" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                      {earlyAccessOverview.moduleUsage.length === 0 && (
                        <p className="text-xs text-slate-500 italic">No module usage tracked yet.</p>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-7 glass-card rounded-xl p-5 space-y-4">
                    <h3 className="text-sm font-serif font-bold text-white">Feature Request Triage</h3>
                    <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                      {earlyAccessOverview.featureRequests.map((fr) => (
                        <div key={fr.id} className="p-3 bg-[#050918] border border-slate-800 rounded-lg space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-bold text-white">{fr.title}</p>
                              <p className="text-[11px] text-slate-400">
                                {fr.category} · {fr.targetTrack} · Votes: <strong className="text-blue-300 tabular-nums">{fr.votes}</strong>
                              </p>
                            </div>
                            <select
                              value={fr.status}
                              onChange={async (e) => {
                                const status = e.target.value as FeatureRequestStatus;
                                const res = await fetch(`/api/early-access/admin/feature-requests/${fr.id}`, {
                                  method: 'PATCH',
                                  headers: getSuperAdminAuthHeaders(),
                                  body: JSON.stringify({ status }),
                                });
                                if (res.ok) {
                                  setActionNotice({ type: 'success', text: `Feature "${fr.title}" moved to ${status}.` });
                                  fetchOverview();
                                }
                              }}
                              className="bg-[#0b132b] border border-slate-700 rounded px-2 py-1 text-[11px] font-mono text-slate-200"
                            >
                              <option value="UNDER_REVIEW">UNDER REVIEW</option>
                              <option value="PLANNED">PLANNED</option>
                              <option value="IN_PROGRESS">IN PROGRESS</option>
                              <option value="SHIPPED">SHIPPED</option>
                            </select>
                          </div>
                          <p className="text-[11px] text-slate-300">{fr.description}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Recent Sessions & Feedback Inbox */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 glass-card rounded-xl overflow-hidden">
                    <div className="p-4 border-b border-slate-800">
                      <h3 className="text-sm font-serif font-bold text-white">Tracked Early Access Sessions</h3>
                    </div>
                    <div className="overflow-x-auto max-h-80">
                      <table className="w-full text-left text-xs text-slate-300">
                        <thead className="bg-[#050918] text-slate-400 uppercase font-mono text-[10px]">
                          <tr>
                            <th className="p-3">Started</th>
                            <th className="p-3">Track / Role</th>
                            <th className="p-3">Modules Explored</th>
                            <th className="p-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/80">
                          {earlyAccessOverview.sessions.slice(0, 25).map((s) => (
                            <tr key={s.id} className="hover:bg-blue-500/5">
                              <td className="p-3 font-mono text-[11px] text-slate-400 tabular-nums">
                                {s.startedAt.substring(0, 16).replace('T', ' ')}
                              </td>
                              <td className="p-3">
                                <strong className="text-white block">{s.track} ERP</strong>
                                <span className="text-[10px] font-mono text-blue-300">{s.role}</span>
                              </td>
                              <td className="p-3 text-[11px] text-slate-300">{s.modulesVisited.join(', ')}</td>
                              <td className="p-3 text-right font-mono tabular-nums text-emerald-300">
                                {s.actionsCount}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="lg:col-span-5 glass-card rounded-xl p-4 space-y-3">
                    <h3 className="text-sm font-serif font-bold text-white flex items-center gap-2">
                      <Star className="w-4 h-4 text-amber-300" />
                      <span>Early Access Feedback Inbox</span>
                    </h3>
                    <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                      {earlyAccessOverview.feedback.map((fb) => (
                        <div key={fb.id} className="p-3 bg-[#050918] border border-slate-800 rounded-lg text-xs space-y-1">
                          <div className="flex justify-between text-[10px] font-mono">
                            <span className="text-blue-300 font-bold">{fb.authorName} · {fb.institutionType}</span>
                            <span className="text-amber-300 font-bold">{fb.rating}/5</span>
                          </div>
                          <p className="text-slate-200">{fb.comment}</p>
                          <p className="text-[10px] text-slate-500 font-mono">{fb.module}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* TAB 4: EMAIL LOGS */}
        {activeTab === 'emails' && (
          <div className="glass-card rounded-xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-[#050918] text-slate-400 uppercase font-mono text-[10px] tracking-wider border-b border-slate-800">
                  <tr>
                    <th className="p-3.5">Timestamp</th>
                    <th className="p-3.5">Category</th>
                    <th className="p-3.5">Recipient</th>
                    <th className="p-3.5">Subject</th>
                    <th className="p-3.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredEmails.map((el) => (
                    <tr key={el.id} className="hover:bg-blue-500/5 transition-colors">
                      <td className="p-3.5 font-mono tabular-nums text-slate-400 text-[11px]">
                        {el.sentAt.substring(0, 19).replace('T', ' ')}
                      </td>
                      <td className="p-3.5 font-mono text-[10px] text-violet-300 uppercase font-bold">{el.category}</td>
                      <td className="p-3.5 font-mono text-white">{el.to}</td>
                      <td className="p-3.5 text-slate-200">{el.subject}</td>
                      <td className="p-3.5 font-mono text-[10px] text-emerald-400 font-bold uppercase">{el.status}</td>
                    </tr>
                  ))}
                  {filteredEmails.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-500 italic">
                        No email logs recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 5: SERVER SECURITY AUDIT LOGS */}
        {activeTab === 'audit-logs' && (
          <div className="glass-card rounded-xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-base font-serif font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-400" />
                  Server Security &amp; Tenant Audit Ledger
                </h2>
                <p className="text-xs text-slate-400">
                  Real server-recorded trail of logins, account signups, tenant approvals, and backup exports.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="px-3 py-1.5 bg-[#0b132b] hover:bg-blue-500/15 border border-blue-500/30 rounded-lg text-xs text-blue-200 font-semibold cursor-pointer"
              >
                Download Store Backup
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-[#050918] text-slate-400 uppercase font-mono text-[10px] tracking-wider border-b border-slate-800">
                  <tr>
                    <th className="p-3.5">Timestamp</th>
                    <th className="p-3.5">Action</th>
                    <th className="p-3.5">Actor</th>
                    <th className="p-3.5">Tenant Scope</th>
                    <th className="p-3.5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredAudits.map((entry) => (
                    <tr key={entry.id} className="hover:bg-blue-500/5 transition-colors">
                      <td className="p-3.5 font-mono tabular-nums text-[11px] text-slate-400">
                        {entry.timestamp.substring(0, 19).replace('T', ' ')}
                      </td>
                      <td className="p-3.5 font-mono text-[11px] text-blue-300 font-semibold">{entry.action}</td>
                      <td className="p-3.5">
                        <span className="text-white font-semibold">{entry.actorName}</span>
                        <span className="text-[10px] font-mono text-slate-400 block">{entry.actorRole}</span>
                      </td>
                      <td className="p-3.5 font-mono text-[11px] text-violet-300">{entry.tenantId}</td>
                      <td className="p-3.5 text-slate-300">{entry.details}</td>
                    </tr>
                  ))}
                  {filteredAudits.length === 0 && (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-slate-500 italic">
                        No audit events recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 6: CLOUD PLATFORM SELECTOR */}
        {activeTab === 'cloud-platform' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-serif font-bold text-white flex items-center gap-2">
                <Cloud className="w-5 h-5 text-blue-400" />
                <span>Cloud Platform Selector &amp; Infrastructure Profile</span>
              </h2>
              <p className="text-xs text-slate-400">
                Select deployment topology preferences for SWANNEXA AI and campus tenant workloads.
              </p>
            </div>

            {cloudNotice && (
              <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 rounded-lg text-xs flex items-center justify-between">
                <span>{cloudNotice}</span>
                <button type="button" onClick={() => setCloudNotice(null)} className="cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  id: 'gcp-cloudrun',
                  name: 'Google Cloud Run + Python DB',
                  desc: 'Serverless containers with Python SQLite / PostgreSQL persistence and tenant isolation.',
                  latency: '14ms',
                },
                {
                  id: 'python-django-postgres',
                  name: 'Django + PostgreSQL + Celery',
                  desc: 'Dedicated multi-tenant Django REST cluster with Redis queues and S3 storage.',
                  latency: '16ms',
                },
                {
                  id: 'aws-ecs',
                  name: 'AWS ECS / Aurora Cluster',
                  desc: 'Dedicated multi-AZ enterprise cluster profile for institutional trusts.',
                  latency: '28ms',
                },
                {
                  id: 'vercel-edge',
                  name: 'Vercel Edge Network',
                  desc: 'Global frontend delivery paired with Node.js API microservices.',
                  latency: '18ms',
                },
                {
                  id: 'multicloud',
                  name: 'Hybrid Multi-Cloud Mesh',
                  desc: 'Active failover topology across Google Cloud and AWS availability zones.',
                  latency: '34ms',
                },
              ].map((p) => {
                const isActive = selectedPlatform === p.id;
                return (
                  <button
                    type="button"
                    key={p.id}
                    onClick={() => {
                      setSelectedPlatform(p.id);
                      setCloudNotice(`Deployment profile set to ${p.name}.`);
                    }}
                    className={`p-5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between space-y-4 ${
                      isActive
                        ? 'bg-blue-500/15 border-blue-400 ring-1 ring-blue-400/40'
                        : 'glass-card hover:border-blue-500/40'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Server className={`w-5 h-5 ${isActive ? 'text-blue-300' : 'text-slate-500'}`} />
                        <span className={`text-[10px] font-mono font-bold uppercase ${isActive ? 'text-blue-300' : 'text-slate-400'}`}>
                          {isActive ? 'Selected Profile' : 'Available'}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-white">{p.name}</h3>
                      <p className="text-[11px] text-slate-400 leading-relaxed">{p.desc}</p>
                    </div>
                    <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-[10px] font-mono text-slate-400">
                      <span>Target Region Latency: <strong className="text-slate-200">{p.latency}</strong></span>
                      <span className="text-emerald-400">TLS 1.3</span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="glass-card rounded-xl p-6 space-y-6">
              <h3 className="text-base font-serif font-bold text-white">Region &amp; Scaling Configuration</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-xs font-mono uppercase text-slate-400 font-semibold block">
                    Primary Cloud Region
                  </label>
                  <select
                    value={selectedRegion}
                    onChange={(e) => {
                      setSelectedRegion(e.target.value);
                      setCloudNotice(`Primary region target set to ${e.target.value}.`);
                    }}
                    className="w-full bg-[#050918] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-400"
                  >
                    <option value="asia-southeast1">asia-southeast1 (Singapore)</option>
                    <option value="ap-south-1">ap-south-1 (Mumbai, India)</option>
                    <option value="us-central1">us-central1 (Iowa, USA)</option>
                    <option value="eu-west1">eu-west1 (Belgium, EU)</option>
                  </select>
                </div>

                <div className="space-y-3">
                  <label className="flex items-center justify-between p-3 bg-[#050918] border border-slate-800 rounded-lg cursor-pointer">
                    <div>
                      <p className="text-xs font-semibold text-slate-200">Scale-to-Zero Idle Containers</p>
                      <p className="text-[10px] text-slate-500">Reduce compute cost during off-campus hours.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={scaleToZero}
                      onChange={(e) => setScaleToZero(e.target.checked)}
                      className="accent-blue-500 w-4 h-4 rounded"
                    />
                  </label>

                  <label className="flex items-center justify-between p-3 bg-[#050918] border border-slate-800 rounded-lg cursor-pointer">
                    <div>
                      <p className="text-xs font-semibold text-slate-200">Wildcard TLS Enforcement</p>
                      <p className="text-[10px] text-slate-500">Enforce HTTPS for all tenant subdomains.</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={sslActive}
                      onChange={(e) => setSslActive(e.target.checked)}
                      className="accent-blue-500 w-4 h-4 rounded"
                    />
                  </label>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs text-emerald-400 font-mono">
                  <Activity className="w-4 h-4" />
                  <span>Active Selection: {selectedPlatform} · {selectedRegion}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setCloudNotice('Cloud platform preference saved.')}
                  className="px-5 py-2 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-mono font-bold uppercase rounded-lg cursor-pointer"
                >
                  Save Cloud Profile
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'django-migration' && (
          <DjangoMigrationPortal useSuperAdminAuth />
        )}
      </main>

      {/* APPROVAL MODAL */}
      {selectedTrialForApproval && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="bg-[#060b1d] border border-blue-500/30 rounded-xl max-w-lg w-full p-6 space-y-5 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setSelectedTrialForApproval(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <span className="text-[10px] font-mono text-blue-400 font-bold uppercase">SANDBOX PROVISIONER</span>
              <h3 className="text-lg font-serif font-bold text-white">Approve Trial &amp; Provision Tenant</h3>
              <p className="text-xs text-slate-400">
                Approving <strong className="text-white">{selectedTrialForApproval.institutionName}</strong> creates an isolated database namespace and institution code.
              </p>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Trial Duration</label>
                <select
                  value={approvalDays}
                  onChange={(e) => setApprovalDays(parseInt(e.target.value, 10))}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none"
                >
                  <option value={7}>7 Days Evaluation</option>
                  <option value={14}>14 Days Free Trial</option>
                  <option value={30}>30 Days Extended Trial</option>
                  <option value={90}>90 Days Semester Pilot</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Approval Remarks</label>
                <textarea
                  rows={3}
                  value={approvalRemarks}
                  onChange={(e) => setApprovalRemarks(e.target.value)}
                  placeholder="Welcome to SWANNEXA AI..."
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedTrialForApproval(null)}
                  className="px-4 py-2 bg-[#0b132b] text-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={processingAction}
                  onClick={handleApproveTrial}
                  className="px-5 py-2 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-mono font-bold uppercase rounded-lg cursor-pointer"
                >
                  {processingAction ? 'Provisioning...' : 'Confirm & Provision'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* NEW TENANT DIRECT PROVISION MODAL */}
      {isNewTenantModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
          <div className="bg-[#060b1d] border border-blue-500/30 rounded-xl max-w-lg w-full p-6 space-y-5 shadow-2xl relative my-8">
            <button
              type="button"
              onClick={() => setIsNewTenantModalOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <span className="text-[10px] font-mono text-blue-400 font-bold uppercase">ENTERPRISE PROVISIONER</span>
              <h3 className="text-lg font-serif font-bold text-white">Provision New Institution Tenant</h3>
            </div>

            <form onSubmit={handleCreateTenant} className="space-y-4">
              <div>
                <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Institution Name *</label>
                <input
                  type="text"
                  required
                  value={newTenantForm.institutionName}
                  onChange={(e) => setNewTenantForm({ ...newTenantForm, institutionName: e.target.value })}
                  placeholder="Kaveri Valley University"
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 text-xs focus:outline-none focus:border-blue-400"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Official Email *</label>
                  <input
                    type="email"
                    required
                    value={newTenantForm.officialEmail}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, officialEmail: e.target.value })}
                    placeholder="admin@kaverivalley.edu.in"
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 text-xs focus:outline-none focus:border-blue-400"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Phone *</label>
                  <input
                    type="tel"
                    required
                    value={newTenantForm.phone}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, phone: e.target.value })}
                    placeholder="+91 94460 33445"
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 text-xs focus:outline-none focus:border-blue-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Contact Person *</label>
                  <input
                    type="text"
                    required
                    value={newTenantForm.contactPerson}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, contactPerson: e.target.value })}
                    placeholder="Dr. S. R. Varma"
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 text-xs focus:outline-none focus:border-blue-400"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">City</label>
                  <input
                    type="text"
                    value={newTenantForm.city}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, city: e.target.value })}
                    placeholder="Chennai, Tamil Nadu"
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 text-xs focus:outline-none focus:border-blue-400"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Type</label>
                  <select
                    value={newTenantForm.institutionType}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, institutionType: e.target.value as any })}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200 text-xs"
                  >
                    <option value="COLLEGE">College</option>
                    <option value="UNIVERSITY">University</option>
                    <option value="SCHOOL">School</option>
                    <option value="POLYTECHNIC">Polytechnic</option>
                    <option value="MEDIA_ACADEMY">Media Academy</option>
                    <option value="TRAINING_INSTITUTE">Training Institute</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Package</label>
                  <select
                    value={newTenantForm.packageType}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, packageType: e.target.value as any })}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200 text-xs"
                  >
                    <option value="COMPLETE">Campus Complete</option>
                    <option value="ERP">ERP Suite</option>
                    <option value="LMS">LMS Digital</option>
                    <option value="WEBSITE_ONLY">Website Only</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Initial Status</label>
                  <select
                    value={newTenantForm.status}
                    onChange={(e) => setNewTenantForm({ ...newTenantForm, status: e.target.value as any })}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-200 text-xs"
                  >
                    <option value="TRIAL_ACTIVE">14-Day Free Trial</option>
                    <option value="ACTIVE_PAID">Active Paid Enterprise</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Student Capacity</label>
                  <input
                    type="number"
                    value={newTenantForm.maxStudentsLimit}
                    onChange={(e) =>
                      setNewTenantForm({ ...newTenantForm, maxStudentsLimit: parseInt(e.target.value, 10) || 100 })
                    }
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNewTenantModalOpen(false)}
                  className="px-3 py-1.5 bg-[#0b132b] text-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={processingAction}
                  className="px-4 py-1.5 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white text-xs font-mono font-bold uppercase rounded-lg cursor-pointer"
                >
                  {processingAction ? 'Provisioning...' : 'Provision Tenant'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
