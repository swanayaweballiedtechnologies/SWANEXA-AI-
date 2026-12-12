/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Building2,
  Sparkles,
  CheckCircle2,
  X,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  Lock,
  Mail,
  Phone,
  Users,
  Briefcase,
  Key,
  GraduationCap,
  Wrench,
  UserCheck,
  Layers,
  Eye,
  EyeOff,
} from 'lucide-react';
import type {
  Tenant,
  InstitutionType,
  PackageType,
  PublicTenantSummary,
  TrialRequest,
  QuoteEnquiry,
} from '../types/saas';
import { SwanayaDatabase, User } from '../db/mockDb';
import { SYNTHETIC_DEMO_TENANT } from '../db/tenantSeed';
import { setAuthToken, setSuperAdminToken } from '../utils/authSession';

// =========================================================================
// 1. TRIAL REQUEST MODAL
// =========================================================================

interface TrialRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (request: TrialRequest) => void;
}

export function TrialRequestModal({ isOpen, onClose, onSuccess }: TrialRequestModalProps) {
  const [institutionName, setInstitutionName] = useState('');
  const [officialEmail, setOfficialEmail] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [institutionType, setInstitutionType] = useState<InstitutionType>('COLLEGE');
  const [packageType, setPackageType] = useState<PackageType>('COMPLETE');
  const [city, setCity] = useState('');
  const [studentCountEstimate] = useState('500 - 2,000');
  const [notes, setNotes] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRequest, setSubmittedRequest] = useState<TrialRequest | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    setSubmitting(true);
    try {
      const res = await fetch('/api/saas/trial-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institutionName,
          officialEmail,
          contactPerson,
          phone,
          institutionType,
          packageType,
          city,
          notes: notes ? `${notes} (Est. Students: ${studentCountEstimate})` : `Est. Students: ${studentCountEstimate}`,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to submit trial request. Please verify inputs.');
      }

      setSubmittedRequest(data.request);
      if (onSuccess) onSuccess(data.request);
    } catch (err: any) {
      setError(err?.message || 'Network error occurred while submitting your trial application.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setSubmittedRequest(null);
    setInstitutionName('');
    setOfficialEmail('');
    setContactPerson('');
    setPhone('');
    setCity('');
    setNotes('');
    setError(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-[#060b1d] border border-blue-500/25 rounded-2xl shadow-2xl overflow-hidden my-8">
        <div className="h-1.5 bg-gradient-to-r from-blue-500 via-violet-500 to-blue-400" />

        <button
          type="button"
          onClick={handleReset}
          className="absolute top-5 right-5 p-2 rounded-lg bg-[#0b132b] border border-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-6 md:p-8">
          {submittedRequest ? (
            <div className="space-y-6 text-center py-4">
              <div className="w-16 h-16 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center mx-auto text-blue-400">
                <CheckCircle2 className="w-9 h-9" />
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-mono uppercase tracking-widest text-blue-400 font-semibold">
                  Trial Application Logged
                </span>
                <h3 className="text-2xl font-serif font-bold text-white">
                  Welcome to SWANNEXA AI
                </h3>
                <p className="text-sm text-slate-300 max-w-lg mx-auto">
                  Your trial request for <strong className="text-white">{submittedRequest.institutionName}</strong> has been saved under reference ID:
                </p>
                <div className="inline-block px-4 py-2 bg-[#0b132b] border border-blue-500/30 rounded-lg text-blue-300 font-mono font-bold text-base tracking-wider mt-2">
                  {submittedRequest.id}
                </div>
              </div>

              <div className="p-4 bg-[#0b132b]/80 border border-slate-800 rounded-xl text-left space-y-3 max-w-lg mx-auto text-xs text-slate-300">
                <div className="flex items-start gap-2.5">
                  <Mail className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-100">Confirmation Dispatched</p>
                    <p className="text-slate-400">
                      An acknowledgement record was logged for <strong>{submittedRequest.officialEmail}</strong>.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-100">Super Admin Tenant Provisioning</p>
                    <p className="text-slate-400">
                      Authorized Super Admin approval creates an isolated tenant sandbox and institutional login code.
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-6 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white font-semibold text-xs uppercase tracking-wider transition-all cursor-pointer"
                >
                  Return to SWANNEXA AI
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-blue-400" />
                  <span className="text-[11px] font-mono uppercase tracking-widest text-blue-400 font-bold">
                    14-Day Institutional Evaluation
                  </span>
                </div>
                <h2 className="text-2xl font-serif font-bold text-white">
                  Start Your Free Trial
                </h2>
                <p className="text-xs text-slate-400">
                  Request an isolated ERP, LMS, Timetable, and Website environment for your college or university.
                </p>
              </div>

              {error && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs rounded-lg flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                    Institution / College Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Apex Institute of Technology & Management"
                    value={institutionName}
                    onChange={(e) => setInstitutionName(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400 transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                    Official Institutional Email *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="dean@apexinstitute.edu.in"
                    value={officialEmail}
                    onChange={(e) => setOfficialEmail(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400 transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                    Contact Phone / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 8289900297"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400 transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                    Contact Person &amp; Role *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dr. Rajesh Kumar (Principal / Dean)"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400 transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                    Institution Type *
                  </label>
                  <select
                    value={institutionType}
                    onChange={(e) => setInstitutionType(e.target.value as InstitutionType)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-400 transition-colors"
                  >
                    <option value="COLLEGE">College / Degree Institution</option>
                    <option value="UNIVERSITY">University Campus</option>
                    <option value="POLYTECHNIC">Polytechnic / Technical Institute</option>
                    <option value="MEDIA_ACADEMY">Media &amp; Arts Academy</option>
                    <option value="SCHOOL">K-12 School / Junior College</option>
                    <option value="TRAINING_INSTITUTE">Professional Training Institute</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                    Evaluation Tier *
                  </label>
                  <select
                    value={packageType}
                    onChange={(e) => setPackageType(e.target.value as PackageType)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-400 transition-colors"
                  >
                    <option value="COMPLETE">Campus Complete (Website + ERP + LMS + ChatGPT Astra)</option>
                    <option value="ERP">ERP Suite (Admissions, Fees, Exams, Timetables)</option>
                    <option value="LMS">LMS Digital Classroom (Lectures, Quizzes, Grading)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                    City / Campus Location
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Bengaluru, Karnataka"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400 transition-colors"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                <span className="text-[11px] text-slate-400 font-mono">
                  No card required · 14-day pilot
                </span>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="px-4 py-2 rounded-lg bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-6 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-50 text-white text-xs font-mono font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    {submitting ? 'Submitting...' : 'Request Free Trial'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 2. REQUEST A QUOTE MODAL
// =========================================================================

interface QuoteEnquiryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (enquiry: QuoteEnquiry) => void;
  initialCustomNotes?: string;
}

export function QuoteEnquiryModal({ isOpen, onClose, onSuccess, initialCustomNotes }: QuoteEnquiryModalProps) {
  const [institutionName, setInstitutionName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [officialEmail, setOfficialEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [existingWebsiteUrl, setExistingWebsiteUrl] = useState('');
  const [studentCount, setStudentCount] = useState('1,000 - 3,000');
  const [customRequirements, setCustomRequirements] = useState(initialCustomNotes || '');
  const [preferredTimeline, setPreferredTimeline] = useState('Within 1 Month');

  useEffect(() => {
    if (isOpen && initialCustomNotes) {
      setCustomRequirements(initialCustomNotes);
    }
  }, [isOpen, initialCustomNotes]);

  const [selectedServices, setSelectedServices] = useState<string[]>([
    'Custom College Website',
    'Integrated ERP Suite',
    'LMS Digital Classroom',
  ]);

  const toggleService = (srv: string) => {
    setSelectedServices((prev) =>
      prev.includes(srv) ? prev.filter((s) => s !== srv) : [...prev, srv]
    );
  };

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedEnquiry, setSubmittedEnquiry] = useState<QuoteEnquiry | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (selectedServices.length === 0) {
      setError('Please select at least one required service module.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/saas/quote-enquiry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          institutionName,
          contactPerson,
          officialEmail,
          phone,
          existingWebsiteUrl,
          studentCount,
          requiredServices: selectedServices,
          customRequirements,
          preferredTimeline,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to submit quote enquiry. Please review inputs.');
      }

      setSubmittedEnquiry(data.enquiry);
      if (onSuccess) onSuccess(data.enquiry);
    } catch (err: any) {
      setError(err?.message || 'Network error occurred while submitting your quote enquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setSubmittedEnquiry(null);
    setInstitutionName('');
    setContactPerson('');
    setOfficialEmail('');
    setPhone('');
    setExistingWebsiteUrl('');
    setCustomRequirements('');
    setError(null);
    onClose();
  };

  const availableServices = [
    { id: 'Custom College Website', label: 'Custom College Website', desc: 'Responsive portal with admissions intake' },
    { id: 'Integrated ERP Suite', label: 'Integrated ERP Suite', desc: 'Fee ledger, timetables, and student lifecycle' },
    { id: 'LMS Digital Classroom', label: 'LMS Digital Classroom', desc: 'Lecture studio, grading, and answerbooks' },
    { id: 'ChatGPT Astra AI Support', label: 'ChatGPT Astra AI', desc: 'Multimodal student tutor & academic copilot' },
    { id: 'Industry Tie-Ups & Placements', label: 'Industry Tie-Ups Hub', desc: 'Employer MoUs, internship drives & readiness' },
    { id: 'Dedicated Cloud Setup', label: 'Dedicated Cloud Setup', desc: 'Isolated tenant storage, backups & SLAs' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-[#060b1d] border border-violet-500/25 rounded-2xl shadow-2xl overflow-hidden my-8">
        <div className="h-1.5 bg-gradient-to-r from-blue-500 via-violet-500 to-indigo-400" />

        <button
          type="button"
          onClick={handleReset}
          className="absolute top-5 right-5 p-2 rounded-lg bg-[#0b132b] border border-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-6 md:p-8">
          {submittedEnquiry ? (
            <div className="space-y-6 text-center py-4">
              <div className="w-16 h-16 rounded-2xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center mx-auto text-violet-300">
                <CheckCircle2 className="w-9 h-9" />
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-mono uppercase tracking-widest text-violet-300 font-semibold">
                  Proposal Request Logged
                </span>
                <h3 className="text-2xl font-serif font-bold text-white">Quote Enquiry Received</h3>
                <p className="text-sm text-slate-300 max-w-lg mx-auto">
                  Our solutions team has received the architecture configuration for{' '}
                  <strong className="text-white">{submittedEnquiry.institutionName}</strong>.
                </p>
                <div className="inline-block px-4 py-2 bg-[#0b132b] border border-violet-500/30 rounded-lg text-violet-300 font-mono font-bold text-base tracking-wider mt-2">
                  {submittedEnquiry.id}
                </div>
              </div>

              <div className="p-4 bg-[#0b132b]/80 border border-slate-800 rounded-xl text-left space-y-3 max-w-lg mx-auto text-xs text-slate-300">
                <div className="flex items-start gap-2.5">
                  <Mail className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-100">Enquiry Logged</p>
                    <p className="text-slate-400">
                      Summary assigned for <strong>{submittedEnquiry.officialEmail}</strong>.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Phone className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-100">Direct Solutions Desk</p>
                    <p className="text-slate-400">
                      Swanaya Media Enterprises: <strong className="text-slate-200">+91 8289900297</strong>
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-center">
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-6 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white font-semibold text-xs uppercase tracking-wider transition-all cursor-pointer"
                >
                  Return to SWANNEXA AI
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet-400" />
                  <span className="text-[11px] font-mono uppercase tracking-widest text-violet-300 font-bold">
                    Custom Institutional Package
                  </span>
                </div>
                <h2 className="text-2xl font-serif font-bold text-white">Request an Institutional Quote</h2>
                <p className="text-xs text-slate-400">
                  Receive a tailored deployment proposal covering your website, ERP, LMS, timetables, and AI tutor.
                </p>
              </div>

              {error && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs rounded-lg flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                    College / Institution Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Kaveri Valley University"
                    value={institutionName}
                    onChange={(e) => setInstitutionName(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400 transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                    Contact Person &amp; Designation *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dr. Ramesh Nair (Director)"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400 transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                    Official Email *
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="director@kaverivalley.edu.in"
                    value={officialEmail}
                    onChange={(e) => setOfficialEmail(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400 transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                    Phone / WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 94460 22334"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400 transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                    Existing Website URL (Optional)
                  </label>
                  <input
                    type="url"
                    placeholder="https://kaverivalley.edu.in"
                    value={existingWebsiteUrl}
                    onChange={(e) => setExistingWebsiteUrl(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400 transition-colors"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                    Student Strength *
                  </label>
                  <select
                    value={studentCount}
                    onChange={(e) => setStudentCount(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-400 transition-colors"
                  >
                    <option value="Under 500">Under 500 Students</option>
                    <option value="500 - 1,500">500 - 1,500 Students</option>
                    <option value="1,500 - 4,000">1,500 - 4,000 Students</option>
                    <option value="4,000 - 10,000">4,000 - 10,000 Students</option>
                    <option value="10,000+">10,000+ University Multi-Campus</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                    Preferred Implementation Timeline
                  </label>
                  <select
                    value={preferredTimeline}
                    onChange={(e) => setPreferredTimeline(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-400 transition-colors"
                  >
                    <option value="Within 2 Weeks">Immediate (Within 2 Weeks)</option>
                    <option value="Within 1 Month">Within 1 Month</option>
                    <option value="Next Academic Semester">Next Academic Semester</option>
                    <option value="Exploratory / Planning Stage">Exploratory / Budget Planning</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold block">
                  Select Required Services *
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {availableServices.map((srv) => {
                    const isChecked = selectedServices.includes(srv.id);
                    return (
                      <button
                        type="button"
                        key={srv.id}
                        onClick={() => toggleService(srv.id)}
                        className={`p-3 rounded-lg border text-left transition-all cursor-pointer flex items-start gap-2.5 ${
                          isChecked
                            ? 'bg-blue-500/15 border-blue-400/50 text-slate-100'
                            : 'bg-[#0b132b]/70 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded border mt-0.5 flex items-center justify-center shrink-0 ${
                            isChecked ? 'bg-blue-500 border-blue-500 text-white' : 'border-slate-600 bg-[#050918]'
                          }`}
                        >
                          {isChecked && <CheckCircle2 className="w-3.5 h-3.5" />}
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-slate-200">{srv.label}</p>
                          <p className="text-[10px] text-slate-400 leading-tight">{srv.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                  Custom Requirements &amp; Campus Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="Existing systems, accreditation frameworks, biometric sync, or custom branding notes..."
                  value={customRequirements}
                  onChange={(e) => setCustomRequirements(e.target.value)}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400 transition-colors"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                <span className="text-[11px] text-slate-400 font-mono">24-business-hour response</span>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="px-4 py-2 rounded-lg bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-6 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-50 text-white text-xs font-mono font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-1.5"
                  >
                    {submitting ? 'Submitting...' : 'Request Quote'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 3. INSTITUTION LOGIN MODAL (Campus Gateway + Username/Password + Sandbox)
// =========================================================================

interface InstitutionLoginModalProps {
  isOpen: boolean;
  initialTenantId?: string;
  onClose: () => void;
  onLoginSuccess: (tenant: Tenant, role: string, user: User) => void;
  onOpenSuperAdminConsole?: () => void;
  onOpenManualAuthGateway?: (mode?: 'signin' | 'register') => void;
}

export function InstitutionLoginModal({
  isOpen,
  initialTenantId,
  onClose,
  onLoginSuccess,
  onOpenSuperAdminConsole,
  onOpenManualAuthGateway,
}: InstitutionLoginModalProps) {
  const [activeTab, setActiveTab] = useState<'credentials' | 'campus-code' | 'active-campuses'>('credentials');
  const [institutionCode, setInstitutionCode] = useState('');
  const [selectedTenantId, setSelectedTenantId] = useState<string>(initialTenantId || 'ten-swanaya-academy');
  const [credentialTenantId, setCredentialTenantId] = useState<string>(initialTenantId || 'ALL');
  const [publicTenants, setPublicTenants] = useState<PublicTenantSummary[]>([]);

  const [selectedRole, setSelectedRole] = useState<
    'PRINCIPAL' | 'HOD' | 'ADMIN' | 'INSTRUCTOR' | 'TRAINER' | 'STUDENT'
  >('ADMIN');

  // Direct Username + Password Login state
  const [usernameOrEmail, setUsernameOrEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialTenantId) {
      setSelectedTenantId(initialTenantId);
      setCredentialTenantId(initialTenantId);
    }
  }, [initialTenantId]);

  useEffect(() => {
    if (!isOpen) return;
    fetch('/api/saas/tenants/public')
      .then((r) => r.json())
      .then((data) => {
        if (data.tenants && Array.isArray(data.tenants)) {
          setPublicTenants(data.tenants);
        }
      })
      .catch((err) => console.warn('Could not load public tenants list:', err));
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCredentialLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          usernameOrEmail: usernameOrEmail.trim(),
          password,
          tenantId: credentialTenantId !== 'ALL' ? credentialTenantId : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Invalid username or password.');
      }

      setAuthToken(data.token || null);
      if (data.user?.role === 'SUPER_ADMIN') {
        setSuperAdminToken(data.token || null);
      }

      const userTenantId = data.user?.tenantId || 'ten-swanaya-academy';
      let targetTenant: Tenant = SYNTHETIC_DEMO_TENANT;

      if (!data.user?.isDemo && userTenantId !== SYNTHETIC_DEMO_TENANT.id) {
        const tenantRes = await fetch(`/api/saas/tenants/${encodeURIComponent(userTenantId)}`);
        const tenantData = await tenantRes.json();
        if (tenantRes.ok && tenantData.ok && tenantData.tenant) {
          targetTenant = tenantData.tenant;
        }
      }

      SwanayaDatabase.setActiveTenant(targetTenant);
      const signedInUser: User = {
        id: data.user.id,
        username: data.user.username,
        email: data.user.email,
        name: data.user.name,
        role: data.user.role,
        tenantId: targetTenant.id,
        avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(data.user.name)}`,
        status: 'ACTIVE',
        isVerified: true,
        isDemo: data.user.isDemo,
        createdAt: new Date().toISOString().split('T')[0],
      };

      onLoginSuccess(targetTenant, signedInUser.role, signedInUser);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to sign in with these credentials.');
    } finally {
      setLoading(false);
    }
  };

  const handleLaunchSyntheticDemo = async (demoRole: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: demoRole }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Could not start synthetic demo sandbox.');
      }

      setAuthToken(data.token || null);
      SwanayaDatabase.setActiveTenant(SYNTHETIC_DEMO_TENANT);
      const usersInSandbox = SwanayaDatabase.get<User[]>('users') || [];
      const matchingUser: User =
        usersInSandbox.find((u) => u.role === demoRole) || {
          id: data.user.id,
          username: data.user.username,
          email: data.user.email,
          name: data.user.name,
          role: data.user.role,
          tenantId: SYNTHETIC_DEMO_TENANT.id,
          avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(data.user.name)}`,
          status: 'ACTIVE',
          isVerified: true,
          isDemo: true,
          createdAt: new Date().toISOString().split('T')[0],
        };

      onLoginSuccess(SYNTHETIC_DEMO_TENANT, demoRole, matchingUser);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Demo sandbox launch failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleExecuteTenantSwitch = async () => {
    setError(null);
    setLoading(true);
    try {
      const payload: any = {};
      if (activeTab === 'campus-code' && institutionCode.trim()) {
        payload.institutionCode = institutionCode.trim();
      } else if (selectedTenantId) {
        payload.tenantId = selectedTenantId;
      } else {
        throw new Error('Please select an institution or enter your Institution Code.');
      }

      const res = await fetch('/api/saas/auth/institution-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Failed to authenticate institution. Please check your code.');
      }

      const targetTenant: Tenant = data.tenant;
      SwanayaDatabase.setActiveTenant(targetTenant);

      const tenantUsers = SwanayaDatabase.get<User[]>('users') || [];
      const matchingUser: User =
        tenantUsers.find((u) => u.role === selectedRole) || {
          id: `usr-${targetTenant.id}-${selectedRole.toLowerCase()}`,
          name: `${targetTenant.institutionName} ${selectedRole}`,
          email: `${selectedRole.toLowerCase()}@${targetTenant.slug}.edu.in`,
          role: selectedRole as any,
          tenantId: targetTenant.id,
          avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${targetTenant.slug}-${selectedRole}`,
          status: 'ACTIVE',
          createdAt: new Date().toISOString().split('T')[0],
        };

      onLoginSuccess(targetTenant, selectedRole, matchingUser);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Authentication error.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-xl bg-[#060b1d] border border-blue-500/25 rounded-2xl shadow-2xl overflow-hidden my-8">
        <div className="h-1.5 bg-gradient-to-r from-blue-500 via-violet-500 to-blue-400" />

        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-lg bg-[#0b132b] border border-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-6 md:p-8 space-y-5">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-400" />
              <span className="text-[11px] font-mono uppercase tracking-widest text-blue-400 font-bold">
                Institutional Workspace Gateway
              </span>
            </div>
            <h2 className="text-2xl font-serif font-bold text-white">Institution Login</h2>
            <p className="text-xs text-slate-400">
              Sign in with username &amp; password, unlock by campus code, or launch the synthetic demo sandbox.
            </p>
          </div>

          {error && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/25 text-rose-300 text-xs rounded-lg flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Tab Selector */}
          <div className="flex border-b border-slate-800 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('credentials')}
              className={`pb-2.5 px-3.5 text-xs font-mono font-bold tracking-wider transition-colors cursor-pointer border-b-2 whitespace-nowrap ${
                activeTab === 'credentials'
                  ? 'border-blue-400 text-blue-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Username &amp; Password
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('campus-code')}
              className={`pb-2.5 px-3.5 text-xs font-mono font-bold tracking-wider transition-colors cursor-pointer border-b-2 whitespace-nowrap ${
                activeTab === 'campus-code'
                  ? 'border-blue-400 text-blue-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Campus Code
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('active-campuses')}
              className={`pb-2.5 px-3.5 text-xs font-mono font-bold tracking-wider transition-colors cursor-pointer border-b-2 whitespace-nowrap ${
                activeTab === 'active-campuses'
                  ? 'border-blue-400 text-blue-300'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              Campuses ({publicTenants.length || 3})
            </button>
          </div>

          {activeTab === 'credentials' ? (
            <form onSubmit={handleCredentialLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                  Institution / Campus
                </label>
                <select
                  value={credentialTenantId}
                  onChange={(e) => setCredentialTenantId(e.target.value)}
                  className="w-full bg-[#0b132b] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-blue-400 font-semibold cursor-pointer"
                >
                  <option value="ALL">All Campuses (Auto-Detect Account)</option>
                  {publicTenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.institutionName} ({t.institutionCode})
                    </option>
                  ))}
                  <option value={SYNTHETIC_DEMO_TENANT.id}>
                    Synthetic Demo Sandbox ({SYNTHETIC_DEMO_TENANT.institutionCode})
                  </option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                  Username or Registered Email *
                </label>
                <div className="relative">
                  <UserCheck className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    placeholder="e.g. demo.hod or your registered username"
                    value={usernameOrEmail}
                    onChange={(e) => setUsernameOrEmail(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg pl-10 pr-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400 font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                  Password *
                </label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="Enter your account password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg pl-10 pr-10 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-2.5 text-slate-500 hover:text-blue-400 transition-colors cursor-pointer p-0.5"
                    title={showPassword ? 'Hide Password' : 'Show Password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {onOpenManualAuthGateway && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <button
                    type="button"
                    onClick={() => onOpenManualAuthGateway('register')}
                    className="text-blue-300 hover:text-white underline underline-offset-2 font-semibold cursor-pointer"
                  >
                    Create Username &amp; Password Account
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenManualAuthGateway('signin')}
                    className="text-slate-300 hover:text-white underline underline-offset-2 font-mono cursor-pointer"
                  >
                    Full Manual Auth Gateway →
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  disabled={loading}
                  onClick={async () => {
                    setError(null);
                    setLoading(true);
                    try {
                      const { GoogleAuthProvider, signInWithPopup } = await import('firebase/auth');
                      const { auth } = await import('../firebase');
                      const provider = new GoogleAuthProvider();
                      const cred = await signInWithPopup(auth, provider);
                      const fbUser = cred.user;
                      const idToken = await fbUser.getIdToken();
                      const resolvedTenantId =
                        credentialTenantId !== 'ALL' ? credentialTenantId : 'ten-swanaya-academy';
                      const exRes = await fetch('/api/auth/firebase-exchange', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                          idToken,
                          tenantId: resolvedTenantId,
                          roleHint: selectedRole,
                        }),
                      });
                      const exData = await exRes.json();
                      if (exRes.ok && exData.ok && exData.token) {
                        setAuthToken(exData.token);
                        if (exData.role === 'SUPER_ADMIN') {
                          setSuperAdminToken(exData.token);
                        }
                      }
                      let targetTenant: Tenant = SYNTHETIC_DEMO_TENANT;
                      if (resolvedTenantId !== SYNTHETIC_DEMO_TENANT.id) {
                        try {
                          const tRes = await fetch(`/api/saas/tenants/${encodeURIComponent(resolvedTenantId)}`);
                          const tData = await tRes.json();
                          if (tRes.ok && tData?.ok && tData.tenant) {
                            targetTenant = tData.tenant;
                          }
                        } catch {
                          // Fallback below
                        }
                      }
                      SwanayaDatabase.setActiveTenant(targetTenant);
                      const ssoUser: User = {
                        id: fbUser.uid,
                        username: (fbUser.email || '').split('@')[0] || fbUser.uid.slice(0, 8),
                        email: fbUser.email || '',
                        name: fbUser.displayName || fbUser.email || 'Campus User',
                        role: (exData?.role || selectedRole || 'STUDENT') as any,
                        tenantId: targetTenant.id,
                        avatarUrl: fbUser.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(fbUser.email || 'user')}`,
                        status: 'ACTIVE',
                        isVerified: true,
                        createdAt: new Date().toISOString().split('T')[0],
                      };
                      onLoginSuccess(targetTenant, ssoUser.role, ssoUser);
                      onClose();
                    } catch (err: any) {
                      setError(err?.message || 'Google Sign-In could not be completed.');
                    } finally {
                      setLoading(false);
                    }
                  }}
                  className="px-4 py-2 rounded-lg bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer flex items-center gap-2"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Continue with Google SSO</span>
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-50 text-white text-xs font-mono font-bold uppercase tracking-wider cursor-pointer flex items-center gap-1.5"
                >
                  {loading ? 'Signing In...' : 'Sign In'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          ) : activeTab === 'campus-code' ? (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                  Institution Code / Campus ID *
                </label>
                <div className="relative">
                  <Key className="absolute left-3.5 top-3 w-4 h-4 text-slate-500" />
                  <input
                    type="text"
                    placeholder="e.g. SMA-001, SIT-882, KVU-404"
                    value={institutionCode}
                    onChange={(e) => setInstitutionCode(e.target.value.toUpperCase())}
                    className="w-full bg-[#0b132b] border border-slate-700 rounded-lg pl-10 pr-3.5 py-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-400 font-mono"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold block">
                Select Active Campus Tenant
              </label>
              <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {publicTenants.map((t) => (
                  <button
                    type="button"
                    key={t.id}
                    onClick={() => {
                      setSelectedTenantId(t.id);
                      setInstitutionCode(t.institutionCode);
                    }}
                    className={`w-full p-3 rounded-lg border text-left transition-all cursor-pointer flex items-center justify-between ${
                      selectedTenantId === t.id
                        ? 'bg-blue-500/15 border-blue-400 text-slate-100'
                        : 'bg-[#0b132b]/70 border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-200">{t.institutionName}</p>
                      <p className="text-[10px] text-slate-400 font-mono">
                        {t.institutionCode} · {t.institutionType} · {t.city || 'Campus'}
                      </p>
                    </div>
                    <span className="text-[10px] text-emerald-400 font-mono font-bold uppercase">
                      {t.status}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Role Perspective Selector (for Campus Switch or Demo Sandbox) */}
          <div className="space-y-2 pt-3 border-t border-slate-800">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-mono text-slate-400 uppercase font-semibold">
                Workspace Role Perspective
              </label>
              <span className="text-[10px] text-violet-300 font-mono">Isolated Role Sandbox</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[
                { role: 'PRINCIPAL', label: 'Principal', icon: Briefcase },
                { role: 'HOD', label: 'HOD', icon: Layers },
                { role: 'ADMIN', label: 'Admin', icon: Building2 },
                { role: 'INSTRUCTOR', label: 'Faculty', icon: Users },
                { role: 'TRAINER', label: 'Trainer', icon: Wrench },
                { role: 'STUDENT', label: 'Student', icon: GraduationCap },
              ].map((item) => (
                <button
                  type="button"
                  key={item.role}
                  onClick={() => setSelectedRole(item.role as any)}
                  className={`p-2 rounded-lg border text-center transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    selectedRole === item.role
                      ? 'bg-blue-500/15 border-blue-400 text-blue-200'
                      : 'bg-[#0b132b] border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <item.icon className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span className="text-[11px] font-semibold">{item.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Actions Footer */}
          <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
            {onOpenSuperAdminConsole ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSuperAdminConsole();
                }}
                className="text-[11px] text-violet-300 hover:text-white underline underline-offset-4 font-mono transition-colors cursor-pointer"
              >
                Super Admin Console →
              </button>
            ) : (
              <span className="text-[11px] text-slate-400 font-mono">Isolated Tenant Ready</span>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleLaunchSyntheticDemo(selectedRole)}
                className="px-3.5 py-2 rounded-lg bg-[#0b132b] hover:bg-violet-500/20 border border-violet-500/40 text-violet-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                Launch Synthetic Demo ({selectedRole})
              </button>

              {activeTab !== 'credentials' && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleExecuteTenantSwitch}
                  className="px-5 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 disabled:opacity-50 text-white text-xs font-mono font-bold uppercase tracking-wider cursor-pointer flex items-center gap-1.5"
                >
                  {loading ? 'Opening...' : 'Open Campus'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
