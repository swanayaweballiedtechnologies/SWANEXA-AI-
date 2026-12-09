/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  GraduationCap,
  Layers,
  MessageSquarePlus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Star,
  ThumbsUp,
  CheckCircle2,
  Calendar,
  Wallet,
  Bot,
  Briefcase,
  Wrench,
  Users,
} from 'lucide-react';
import type {
  EarlyAccessTrack,
  FeatureRequestRecord,
  FeatureRequestCategory,
  FeatureRequestStatus,
} from '../types/earlyAccess';

interface PublicHighlightFeedback {
  id: string;
  authorName: string;
  authorRole: string;
  institutionType: EarlyAccessTrack;
  rating: number;
  module: string;
  comment: string;
  createdAt: string;
}

interface EarlyAccessHubProps {
  activeSessionId?: string | null;
  onBackToLanding: () => void;
  onOpenInstitutionLogin: () => void;
  onLaunchWorkspace: (track: EarlyAccessTrack, role?: string) => Promise<void> | void;
  onResetSandbox?: (tenantId?: string) => Promise<boolean> | boolean;
}

const COLLEGE_ROLES = [
  { role: 'PRINCIPAL', label: 'Principal Desk', icon: Briefcase },
  { role: 'HOD', label: 'HOD & Timetables', icon: Layers },
  { role: 'ADMIN', label: 'Inst Admin', icon: Building2 },
  { role: 'INSTRUCTOR', label: 'Faculty Hub', icon: Wrench },
  { role: 'FINANCE', label: 'Fees & Ledger', icon: Wallet },
  { role: 'STUDENT', label: 'Student Portal', icon: GraduationCap },
];

const ACADEMY_ROLES = [
  { role: 'MD', label: 'Academy Director', icon: Sparkles },
  { role: 'ADMIN', label: 'Coordinator', icon: Building2 },
  { role: 'TRAINER', label: 'Studio Trainer', icon: Wrench },
  { role: 'FINANCE', label: 'Fees & Receipts', icon: Wallet },
  { role: 'STUDENT', label: 'Learner LMS', icon: Users },
];

const MODULE_OPTIONS = [
  'College ERP Workspace',
  'Academy ERP & LMS',
  'Timetable Management',
  'Transactions Ledger & Fees',
  'Examination Portal',
  'SWANNEXA AI Assistant',
  'General Experience',
];

export default function EarlyAccessHub({
  activeSessionId,
  onBackToLanding,
  onOpenInstitutionLogin,
  onLaunchWorkspace,
  onResetSandbox,
}: EarlyAccessHubProps) {
  const [launchingTarget, setLaunchingTarget] = useState<string | null>(null);
  const [featureRequests, setFeatureRequests] = useState<FeatureRequestRecord[]>([]);
  const [highlights, setHighlights] = useState<PublicHighlightFeedback[]>([]);
  const [averageRating, setAverageRating] = useState<number>(4.9);
  const [totalDemoSessions, setTotalDemoSessions] = useState<number>(0);
  const [loadingPublic, setLoadingPublic] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | FeatureRequestStatus>('ALL');
  const [upvotedIds, setUpvotedIds] = useState<Record<string, boolean>>({});
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  // Feedback form state
  const [feedbackForm, setFeedbackForm] = useState({
    authorName: '',
    authorRole: 'Principal / Academic Lead',
    institutionType: 'COLLEGE' as EarlyAccessTrack,
    rating: 5,
    module: MODULE_OPTIONS[0],
    comment: '',
  });
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Feature Request form state
  const [requestForm, setRequestForm] = useState({
    title: '',
    description: '',
    category: 'COLLEGE_ERP' as FeatureRequestCategory,
    targetTrack: 'BOTH' as 'COLLEGE' | 'ACADEMY' | 'BOTH',
    submittedBy: '',
  });
  const [requestSubmitting, setRequestSubmitting] = useState(false);
  const [requestMessage, setRequestMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadPublicOverview = async () => {
    setLoadingPublic(true);
    try {
      const res = await fetch('/api/early-access/public');
      if (res.ok) {
        const data = await res.json();
        setFeatureRequests(data.featureRequests || []);
        setHighlights(data.recentFeedbackHighlights || []);
        setAverageRating(typeof data.averageRating === 'number' ? data.averageRating : 4.9);
        setTotalDemoSessions(typeof data.totalDemoSessions === 'number' ? data.totalDemoSessions : 0);
      }
    } catch (err) {
      console.warn('Could not load Early Access public data:', err);
    } finally {
      setLoadingPublic(false);
    }
  };

  useEffect(() => {
    loadPublicOverview();
  }, []);

  const handleLaunch = async (track: EarlyAccessTrack, role?: string) => {
    const key = `${track}-${role || 'DEFAULT'}`;
    setLaunchingTarget(key);
    try {
      await onLaunchWorkspace(track, role);
    } finally {
      setLaunchingTarget(null);
    }
  };

  const handleResetDemoWorkspaces = async () => {
    setResetting(true);
    setResetNotice(null);
    try {
      if (onResetSandbox) {
        await onResetSandbox();
      } else {
        await fetch('/api/early-access/workspace/reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        });
      }
      setResetNotice('Early Access College & Academy sandboxes restored cleanly to default sample state.');
    } catch {
      setResetNotice('Unable to reset sandbox right now.');
    } finally {
      setResetting(false);
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedbackMessage(null);
    setFeedbackSubmitting(true);
    try {
      const res = await fetch('/api/early-access/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...feedbackForm,
          sessionId: activeSessionId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not submit feedback.');
      }
      setFeedbackMessage({ type: 'success', text: 'Feedback recorded in the Early Access evaluation log.' });
      setFeedbackForm({
        authorName: '',
        authorRole: 'Principal / Academic Lead',
        institutionType: 'COLLEGE',
        rating: 5,
        module: MODULE_OPTIONS[0],
        comment: '',
      });
      loadPublicOverview();
    } catch (err: any) {
      setFeedbackMessage({ type: 'error', text: err.message });
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const handleFeatureRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRequestMessage(null);
    setRequestSubmitting(true);
    try {
      const res = await fetch('/api/early-access/feature-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestForm),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not submit feature request.');
      }
      setRequestMessage({ type: 'success', text: 'Feature request added to the public roadmap tracker.' });
      setRequestForm({
        title: '',
        description: '',
        category: 'COLLEGE_ERP',
        targetTrack: 'BOTH',
        submittedBy: '',
      });
      loadPublicOverview();
    } catch (err: any) {
      setRequestMessage({ type: 'error', text: err.message });
    } finally {
      setRequestSubmitting(false);
    }
  };

  const handleUpvote = async (id: string) => {
    if (upvotedIds[id]) return;
    setUpvotedIds((prev) => ({ ...prev, [id]: true }));
    setFeatureRequests((prev) =>
      prev.map((fr) => (fr.id === id ? { ...fr, votes: fr.votes + 1 } : fr))
    );
    try {
      await fetch(`/api/early-access/feature-requests/${id}/upvote`, { method: 'POST' });
    } catch {
      // Optimistic count maintained silently
    }
  };

  const visibleRequests =
    statusFilter === 'ALL'
      ? featureRequests
      : featureRequests.filter((fr) => fr.status === statusFilter);

  return (
    <div className="min-h-screen bg-[#050918] text-slate-100 flex flex-col font-sans selection:bg-blue-500/30">
      {/* 1. Single-Row Top Bar */}
      <header className="sticky top-0 z-50 bg-[#060b1d]/95 backdrop-blur-md border-b border-blue-500/20 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onBackToLanding}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>SWANNEXA AI</span>
            </button>

            <span className="px-2.5 py-1 bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[10px] font-mono font-bold uppercase tracking-wider rounded-md whitespace-nowrap">
              EARLY ACCESS
            </span>
            <span className="hidden sm:inline-block px-2.5 py-1 bg-violet-500/15 border border-violet-400/40 text-violet-200 text-[10px] font-mono font-bold uppercase tracking-wider rounded-md whitespace-nowrap">
              DEMO VERSION
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <a href="#workspaces" className="hover:text-blue-300 whitespace-nowrap">
              Workspaces
            </a>
            <a href="#roadmap" className="hover:text-blue-300 whitespace-nowrap">
              Feature Tracker
            </a>
            <a href="#feedback" className="hover:text-blue-300 whitespace-nowrap">
              Feedback
            </a>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenInstitutionLogin}
              className="px-3.5 py-2 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-200 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Production Sign In
            </button>
          </div>
        </div>
      </header>

      <main className="flex-grow">
        {/* Hero / Direct Sandbox Entry Banner */}
        <section className="py-12 lg:py-16 border-b border-blue-500/15 bg-radial-[at_top_right] from-blue-600/12 via-violet-600/5 to-transparent">
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-amber-300 uppercase tracking-widest">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>NO USERNAME OR PASSWORD REQUIRED · ISOLATED SANDBOX DATABASE</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-bold font-serif tracking-tight text-white leading-[1.12]">
                SWANNEXA AI Early Access Portal
              </h1>

              <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-2xl">
                Launch directly into isolated <strong className="text-white">College ERP</strong> or{' '}
                <strong className="text-white">Academy ERP &amp; LMS</strong> demo workspaces with sample courses,
                capstone projects, timetables, transactions ledger receipts, and role switching—without commercial
                device licensing or production login. Production institutional records stay strictly separated.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  disabled={launchingTarget !== null}
                  onClick={() => handleLaunch('COLLEGE', 'PRINCIPAL')}
                  className="px-5 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold uppercase tracking-wider rounded-xl cursor-pointer flex items-center gap-2 shadow-lg shadow-blue-900/30 whitespace-nowrap"
                >
                  <span>Enter College ERP</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={launchingTarget !== null}
                  onClick={() => handleLaunch('ACADEMY', 'MD')}
                  className="px-5 py-3 bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white text-xs font-bold uppercase tracking-wider rounded-xl cursor-pointer flex items-center gap-2 shadow-lg shadow-violet-900/30 whitespace-nowrap"
                >
                  <span>Enter Academy ERP</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={resetting}
                  onClick={handleResetDemoWorkspaces}
                  className="px-4 py-3 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold rounded-xl cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} />
                  <span>Reset Demo Workspace</span>
                </button>
              </div>

              {resetNotice && (
                <p className="text-xs text-emerald-300 font-medium pt-1">{resetNotice}</p>
              )}
            </div>

            <div className="lg:col-span-4 bg-[#060b1d] border border-blue-500/20 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <span className="text-xs font-mono uppercase text-slate-400">Preview Readiness</span>
                <span className="text-xs font-mono font-bold text-emerald-400">SANDBOX ISOLATED</span>
              </div>
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <span className="text-slate-400 block">Demo Sessions</span>
                  <strong className="text-2xl font-mono tabular-nums text-white">{totalDemoSessions}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Evaluator Rating</span>
                  <strong className="text-2xl font-mono tabular-nums text-amber-300">{averageRating} / 5</strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Feature Votes</span>
                  <strong className="text-xl font-mono tabular-nums text-blue-300">
                    {featureRequests.reduce((sum, item) => sum + item.votes, 0)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Live Modules</span>
                  <strong className="text-xl font-mono tabular-nums text-violet-300">ERP + LMS</strong>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Isolated College ERP & Academy ERP Direct Workspaces */}
        <section id="workspaces" className="py-14 border-b border-blue-500/15 bg-[#060b1d]">
          <div className="max-w-7xl mx-auto px-6 space-y-8">
            <div className="space-y-1">
              <span className="text-xs font-mono uppercase tracking-wider text-blue-400 font-bold block">
                SELECT ISOLATED DEMO TRACK
              </span>
              <h2 className="text-2xl sm:text-3xl font-bold font-serif text-white">
                Direct Entry by Institution Type &amp; Role
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Each track runs in its own isolated sandbox database preloaded with sample courses, projects, invoices, and timetables.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* COLLEGE ERP SANDBOX CARD */}
              <div className="bg-[#050918] border border-blue-500/30 rounded-2xl p-6 space-y-5 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-blue-300 text-xs font-mono uppercase font-bold">
                      <Building2 className="w-4 h-4" />
                      <span>ten-early-college · EA-COL-2026</span>
                    </div>
                    <span className="px-2 py-0.5 bg-blue-500/15 border border-blue-400/30 text-blue-200 text-[10px] font-mono uppercase rounded">
                      COLLEGE ERP
                    </span>
                  </div>

                  <h3 className="text-xl font-serif font-bold text-white">
                    College &amp; University ERP Sandbox
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Evaluate department HOD governance, Mon–Sat timetable engines, academic approvals, examination halls,
                    transactions ledger receipts, and AI student tutoring.
                  </p>

                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300 pt-1">
                    <div className="flex items-center gap-2 bg-[#0b132b] px-3 py-2 rounded-lg border border-slate-800">
                      <Calendar className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span>Conflict-Free Timetables</span>
                    </div>
                    <div className="flex items-center gap-2 bg-[#0b132b] px-3 py-2 rounded-lg border border-slate-800">
                      <Wallet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>Transactions Ledger</span>
                    </div>
                    <div className="flex items-center gap-2 bg-[#0b132b] px-3 py-2 rounded-lg border border-slate-800">
                      <GraduationCap className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                      <span>Exams &amp; Sample Projects</span>
                    </div>
                    <div className="flex items-center gap-2 bg-[#0b132b] px-3 py-2 rounded-lg border border-slate-800">
                      <Bot className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      <span>SWANNEXA AI Assistant</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-800">
                  <span className="text-[10px] font-mono uppercase text-slate-400 block">
                    Instant 1-Click Role Launch (No Password)
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {COLLEGE_ROLES.map((item) => {
                      const Icon = item.icon;
                      const key = `COLLEGE-${item.role}`;
                      const busy = launchingTarget === key;
                      return (
                        <button
                          key={item.role}
                          type="button"
                          disabled={launchingTarget !== null}
                          onClick={() => handleLaunch('COLLEGE', item.role)}
                          className="px-3 py-2 bg-[#0b132b] hover:bg-blue-600/20 border border-slate-700 hover:border-blue-400/50 rounded-lg text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Icon className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                          <span className="truncate">{busy ? 'Opening...' : item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* ACADEMY ERP & LMS SANDBOX CARD */}
              <div className="bg-[#050918] border border-violet-500/30 rounded-2xl p-6 space-y-5 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-violet-300 text-xs font-mono uppercase font-bold">
                      <Sparkles className="w-4 h-4" />
                      <span>ten-early-academy · EA-ACA-2026</span>
                    </div>
                    <span className="px-2 py-0.5 bg-violet-500/15 border border-violet-400/30 text-violet-200 text-[10px] font-mono uppercase rounded">
                      ACADEMY ERP
                    </span>
                  </div>

                  <h3 className="text-xl font-serif font-bold text-white">
                    Professional Academy ERP &amp; LMS Sandbox
                  </h3>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Test Director oversight, diploma &amp; bootcamp cohorts, studio lab scheduling, capstone project
                    portfolios, installment receipts, and trainer evaluations.
                  </p>

                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300 pt-1">
                    <div className="flex items-center gap-2 bg-[#0b132b] px-3 py-2 rounded-lg border border-slate-800">
                      <Briefcase className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                      <span>Academy Director Desk</span>
                    </div>
                    <div className="flex items-center gap-2 bg-[#0b132b] px-3 py-2 rounded-lg border border-slate-800">
                      <Wrench className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Studio Trainer Cohorts</span>
                    </div>
                    <div className="flex items-center gap-2 bg-[#0b132b] px-3 py-2 rounded-lg border border-slate-800">
                      <Wallet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>Installment Receipts</span>
                    </div>
                    <div className="flex items-center gap-2 bg-[#0b132b] px-3 py-2 rounded-lg border border-slate-800">
                      <ShieldCheck className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span>Snapshot Export Ready</span>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 pt-2 border-t border-slate-800">
                  <span className="text-[10px] font-mono uppercase text-slate-400 block">
                    Instant 1-Click Role Launch (No Password)
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {ACADEMY_ROLES.map((item) => {
                      const Icon = item.icon;
                      const key = `ACADEMY-${item.role}`;
                      const busy = launchingTarget === key;
                      return (
                        <button
                          key={item.role}
                          type="button"
                          disabled={launchingTarget !== null}
                          onClick={() => handleLaunch('ACADEMY', item.role)}
                          className="px-3 py-2 bg-[#0b132b] hover:bg-violet-600/20 border border-slate-700 hover:border-violet-400/50 rounded-lg text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <Icon className="w-3.5 h-3.5 text-violet-400 shrink-0" />
                          <span className="truncate">{busy ? 'Opening...' : item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Feature Request Tracker & Submission */}
        <section id="roadmap" className="py-14 border-b border-blue-500/15 bg-[#050918]">
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <span className="text-xs font-mono uppercase tracking-wider text-violet-300 font-bold block">
                    EARLY ACCESS FEATURE TRACKER
                  </span>
                  <h2 className="text-2xl font-bold font-serif text-white">
                    Public Roadmap &amp; Upvoting
                  </h2>
                </div>

                <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                  {(['ALL', 'IN_PROGRESS', 'PLANNED', 'UNDER_REVIEW', 'SHIPPED'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setStatusFilter(status)}
                      className={`px-2.5 py-1 rounded-md border cursor-pointer transition-colors ${
                        statusFilter === status
                          ? 'bg-blue-600 border-blue-500 text-white font-bold'
                          : 'bg-[#0b132b] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {status.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {loadingPublic && featureRequests.length === 0 ? (
                  <p className="text-xs text-slate-400 py-8 text-center">Loading roadmap items...</p>
                ) : (
                  visibleRequests.map((fr) => (
                    <div
                      key={fr.id}
                      className="bg-[#060b1d] border border-slate-800 rounded-xl p-4 flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase">
                          <span
                            className={`font-bold ${
                              fr.status === 'SHIPPED'
                                ? 'text-emerald-400'
                                : fr.status === 'IN_PROGRESS'
                                ? 'text-amber-300'
                                : fr.status === 'PLANNED'
                                ? 'text-blue-300'
                                : 'text-slate-400'
                            }`}
                          >
                            {fr.status.replace('_', ' ')}
                          </span>
                          <span className="text-slate-600">·</span>
                          <span className="text-violet-300">{fr.category.replace('_', ' ')}</span>
                          <span className="text-slate-600">·</span>
                          <span className="text-slate-400">{fr.targetTrack}</span>
                        </div>

                        <h3 className="text-sm font-bold text-white">{fr.title}</h3>
                        <p className="text-xs text-slate-300 leading-relaxed">{fr.description}</p>
                        {fr.adminNote && (
                          <p className="text-[11px] font-mono text-blue-300 pt-1">
                            Engineering Note: {fr.adminNote}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleUpvote(fr.id)}
                        disabled={Boolean(upvotedIds[fr.id])}
                        className={`px-3 py-2 rounded-lg border text-xs font-mono font-bold flex flex-col items-center justify-center shrink-0 cursor-pointer transition-colors min-w-[60px] ${
                          upvotedIds[fr.id]
                            ? 'bg-blue-600/20 border-blue-400 text-blue-200'
                            : 'bg-[#0b132b] hover:bg-blue-600/15 border-slate-700 text-slate-200'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5 mb-0.5" />
                        <span className="tabular-nums">{fr.votes}</span>
                      </button>
                    </div>
                  ))
                )}
                {!loadingPublic && visibleRequests.length === 0 && (
                  <p className="text-xs text-slate-500 py-8 text-center">No requests in this status filter yet.</p>
                )}
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#060b1d] border border-blue-500/20 rounded-2xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-blue-300 text-xs font-mono uppercase font-bold">
                <MessageSquarePlus className="w-4 h-4" />
                <span>Request a Feature</span>
              </div>
              <h3 className="text-lg font-serif font-bold text-white">Submit Product Enhancement</h3>

              {requestMessage && (
                <div
                  className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                    requestMessage.type === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{requestMessage.text}</span>
                </div>
              )}

              <form onSubmit={handleFeatureRequestSubmit} className="space-y-3 text-xs">
                <div>
                  <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">
                    Feature Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={requestForm.title}
                    onChange={(e) => setRequestForm({ ...requestForm, title: e.target.value })}
                    placeholder="e.g., NAAC Self-Study Report PDF Exporter"
                    className="w-full bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-400"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Module</label>
                    <select
                      value={requestForm.category}
                      onChange={(e) =>
                        setRequestForm({ ...requestForm, category: e.target.value as FeatureRequestCategory })
                      }
                      className="w-full bg-[#050918] border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                    >
                      <option value="COLLEGE_ERP">College ERP</option>
                      <option value="ACADEMY_ERP">Academy ERP</option>
                      <option value="FEES_LEDGER">Fees &amp; Ledger</option>
                      <option value="TIMETABLE">Timetable</option>
                      <option value="AI_ASSISTANT">AI Assistant</option>
                      <option value="GENERAL">General</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Target Track</label>
                    <select
                      value={requestForm.targetTrack}
                      onChange={(e) => setRequestForm({ ...requestForm, targetTrack: e.target.value as any })}
                      className="w-full bg-[#050918] border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                    >
                      <option value="BOTH">Both College &amp; Academy</option>
                      <option value="COLLEGE">College ERP Only</option>
                      <option value="ACADEMY">Academy ERP Only</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Your Name / Campus</label>
                  <input
                    type="text"
                    value={requestForm.submittedBy}
                    onChange={(e) => setRequestForm({ ...requestForm, submittedBy: e.target.value })}
                    placeholder="Optional (e.g., Prof. Meenakshi · Kochi)"
                    className="w-full bg-[#050918] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-400"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">
                    Workflow Details *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={requestForm.description}
                    onChange={(e) => setRequestForm({ ...requestForm, description: e.target.value })}
                    placeholder="Describe the workflow improvement or integration required..."
                    className="w-full bg-[#050918] border border-slate-700 rounded-lg p-2.5 text-slate-100 focus:outline-none focus:border-blue-400 resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={requestSubmitting}
                  className="w-full py-2.5 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white font-bold uppercase tracking-wider rounded-lg cursor-pointer"
                >
                  {requestSubmitting ? 'Submitting...' : 'Submit Feature Request'}
                </button>
              </form>
            </div>
          </div>
        </section>

        {/* 4. Early Access Feedback & Evaluator Notes */}
        <section id="feedback" className="py-14 bg-[#060b1d]">
          <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 bg-[#050918] border border-slate-800 rounded-2xl p-6 space-y-4">
              <span className="text-xs font-mono uppercase tracking-wider text-amber-300 font-bold block">
                EARLY ACCESS EVALUATION
              </span>
              <h2 className="text-xl font-serif font-bold text-white">Submit Sandbox Feedback</h2>

              {feedbackMessage && (
                <div
                  className={`p-3 rounded-lg border text-xs ${
                    feedbackMessage.type === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                      : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  }`}
                >
                  {feedbackMessage.text}
                </div>
              )}

              <form onSubmit={handleFeedbackSubmit} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Your Name *</label>
                    <input
                      type="text"
                      required
                      value={feedbackForm.authorName}
                      onChange={(e) => setFeedbackForm({ ...feedbackForm, authorName: e.target.value })}
                      placeholder="Dr. Rajesh Nair"
                      className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-400"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Role</label>
                    <input
                      type="text"
                      value={feedbackForm.authorRole}
                      onChange={(e) => setFeedbackForm({ ...feedbackForm, authorRole: e.target.value })}
                      placeholder="Principal / HOD"
                      className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Workspace</label>
                    <select
                      value={feedbackForm.institutionType}
                      onChange={(e) =>
                        setFeedbackForm({ ...feedbackForm, institutionType: e.target.value as EarlyAccessTrack })
                      }
                      className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                    >
                      <option value="COLLEGE">College ERP</option>
                      <option value="ACADEMY">Academy ERP</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Module Tested</label>
                    <select
                      value={feedbackForm.module}
                      onChange={(e) => setFeedbackForm({ ...feedbackForm, module: e.target.value })}
                      className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-2.5 py-2 text-slate-100"
                    >
                      {MODULE_OPTIONS.map((mod) => (
                        <option key={mod} value={mod}>
                          {mod}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">Rating</label>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setFeedbackForm({ ...feedbackForm, rating: num })}
                        className={`p-1.5 rounded-lg border cursor-pointer ${
                          feedbackForm.rating >= num
                            ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                            : 'bg-[#0b132b] border-slate-800 text-slate-500'
                        }`}
                      >
                        <Star className="w-4 h-4 fill-current" />
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[10px] font-mono uppercase text-slate-400 block mb-1">
                    Feedback Notes *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={feedbackForm.comment}
                    onChange={(e) => setFeedbackForm({ ...feedbackForm, comment: e.target.value })}
                    placeholder="Share what worked smoothly or what your institution needs before deployment..."
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg p-2.5 text-slate-100 focus:outline-none focus:border-blue-400 resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={feedbackSubmitting}
                  className="w-full py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-bold uppercase tracking-wider rounded-lg cursor-pointer"
                >
                  {feedbackSubmitting ? 'Sending Feedback...' : 'Submit Early Access Feedback'}
                </button>
              </form>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-serif font-bold text-white">Recent Early Access Evaluator Notes</h3>
                <span className="text-xs font-mono text-slate-400 tabular-nums">
                  {highlights.length} recent reviews
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {highlights.map((fb) => (
                  <div key={fb.id} className="bg-[#050918] border border-slate-800 rounded-xl p-4 space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className="text-blue-300 font-bold uppercase">{fb.institutionType} ERP</span>
                      <span className="text-amber-300 font-bold tabular-nums">{fb.rating}.0 / 5.0</span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">"{fb.comment}"</p>
                    <div className="pt-2 border-t border-slate-800/80 text-[11px] flex justify-between text-slate-400">
                      <strong className="text-slate-200">{fb.authorName}</strong>
                      <span>{fb.module}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
