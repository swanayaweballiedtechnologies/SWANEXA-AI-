/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  TrendingUp,
  Users,
  DollarSign,
  GraduationCap,
  Handshake,
  Calendar,
  FileSpreadsheet,
} from 'lucide-react';
import {
  SwanayaDatabase,
  Student,
  Course,
  Invoice,
  Lead,
  AdmissionApplication,
  AttendanceRecord,
  StudentExamSubmission,
  ClassSchedule,
  IndustryTieUp,
  Batch,
} from '../db/mockDb';

interface BusinessIntelligenceDashboardProps {
  institutionName?: string;
  onNavigate?: (tab: string) => void;
}

export default function BusinessIntelligenceDashboard({
  institutionName = 'SWANNEXA Institution',
  onNavigate,
}: BusinessIntelligenceDashboardProps) {
  const [selectedMetricFilter, setSelectedMetricFilter] = useState<'all' | 'academic' | 'finance' | 'admissions'>('all');

  const students = SwanayaDatabase.get<Student[]>('students') || [];
  const courses = SwanayaDatabase.get<Course[]>('courses') || [];
  const batches = SwanayaDatabase.get<Batch[]>('batches') || [];
  const invoices = SwanayaDatabase.get<Invoice[]>('invoices') || [];
  const leads = SwanayaDatabase.get<Lead[]>('leads') || [];
  const applications = SwanayaDatabase.get<AdmissionApplication[]>('applications') || [];
  const attendance = SwanayaDatabase.get<AttendanceRecord[]>('attendance') || [];
  const examSubmissions = SwanayaDatabase.get<StudentExamSubmission[]>('examSubmissions') || [];
  const classes = SwanayaDatabase.get<ClassSchedule[]>('classes') || [];
  const tieUps = SwanayaDatabase.get<IndustryTieUp[]>('industryTieUps') || [];

  const metrics = useMemo(() => {
    const activeStudents = students.filter((s) => s.status === 'ACTIVE');
    const avgAttendance =
      students.length > 0
        ? Math.round(
            students.reduce((sum, s) => sum + (Number(s.attendancePercentage) || 0), 0) / students.length
          )
        : 0;
    const avgReadiness =
      students.length > 0
        ? Math.round(
            students.reduce((sum, s) => sum + (Number(s.careerReadinessScore) || 0), 0) / students.length
          )
        : 0;

    const totalExpected = invoices.reduce((sum, inv) => sum + (Number(inv.amount) || 0), 0);
    const totalCollected = invoices.reduce((sum, inv) => sum + (Number(inv.paidAmount) || 0), 0);
    const totalReceivables = Math.max(0, totalExpected - totalCollected);
    const collectionRate = totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 100) : 0;

    const totalPipeline = leads.length + applications.length;
    const convertedCount =
      leads.filter((l) => l.status === 'CONVERTED').length +
      applications.filter((a) => a.status === 'ENROLLED' || a.status === 'ACCEPTED').length;
    const conversionRate = totalPipeline > 0 ? Math.round((convertedCount / totalPipeline) * 100) : 0;

    const passedExams = examSubmissions.filter((e) => e.pass === true).length;
    const passRate = examSubmissions.length > 0 ? Math.round((passedExams / examSubmissions.length) * 100) : 0;

    const tieUpSeats = tieUps.reduce((sum, t) => sum + (Number(t.seatsAllocated) || 0), 0);

    return {
      totalStudents: students.length,
      activeStudents: activeStudents.length,
      avgAttendance,
      avgReadiness,
      totalExpected,
      totalCollected,
      totalReceivables,
      collectionRate,
      totalPipeline,
      convertedCount,
      conversionRate,
      passRate,
      tieUpSeats,
    };
  }, [students, invoices, leads, applications, examSubmissions, tieUps]);

  const courseBreakdown = useMemo(() => {
    return courses.map((c) => {
      const enrolled = students.filter((s) => s.courseId === c.id).length;
      const courseInvoices = invoices.filter((i) => i.courseId === c.id);
      const collected = courseInvoices.reduce((s, i) => s + (Number(i.paidAmount) || 0), 0);
      const expected = courseInvoices.reduce((s, i) => s + (Number(i.amount) || 0), 0);
      return {
        id: c.id,
        code: c.code,
        name: c.name,
        enrolled,
        collected,
        expected,
        mode: c.mode,
      };
    });
  }, [courses, students, invoices]);

  const batchUtilization = useMemo(() => {
    return batches.map((b) => {
      const count = students.filter((s) => s.batchId === b.id).length;
      const cap = b.maxCapacity || 30;
      const pct = Math.min(100, Math.round((count / cap) * 100));
      return { id: b.id, name: b.name, code: b.code, count, cap, pct };
    });
  }, [batches, students]);

  const handleExportCsv = () => {
    const rows = [
      ['Metric', 'Value', 'Category'],
      ['Total Enrolled Students', String(metrics.totalStudents), 'Academic'],
      ['Average Attendance (%)', String(metrics.avgAttendance), 'Academic'],
      ['Average Career Readiness (%)', String(metrics.avgReadiness), 'Career'],
      ['Total Fee Expected (INR)', String(metrics.totalExpected), 'Finance'],
      ['Total Fee Collected (INR)', String(metrics.totalCollected), 'Finance'],
      ['Outstanding Receivables (INR)', String(metrics.totalReceivables), 'Finance'],
      ['Admissions Pipeline Count', String(metrics.totalPipeline), 'Admissions'],
      ['Published Courses', String(courses.length), 'Academic'],
      ['Scheduled Timetable Slots', String(classes.length), 'Timetable'],
      ['Industry Tie-Up Seats', String(metrics.tieUpSeats), 'Placements'],
    ];
    const csvContent = rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `swanexa_bi_report_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="glass-card rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-blue-400 font-semibold">
            <BarChart3 className="w-4 h-4" />
            <span>Institutional Business Intelligence</span>
          </div>
          <h2 className="text-2xl font-serif font-bold text-slate-50">
            {institutionName} Analytics Overview
          </h2>
          <p className="text-xs text-slate-400">
            Live metrics computed directly from active student cohorts, fee invoices, admissions funnel, and industry tie-ups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex bg-[#060b1d] border border-slate-800 rounded-xl p-1 text-xs">
            {(['all', 'academic', 'finance', 'admissions'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setSelectedMetricFilter(tab)}
                className={`px-3 py-1.5 rounded-lg capitalize font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  selectedMetricFilter === tab
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-xl text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Enrolled Scholars</span>
            <Users className="w-4 h-4 text-blue-400" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-white">{metrics.totalStudents}</p>
          <p className="text-xs text-slate-400">
            {metrics.activeStudents} active · {courses.length} active programs
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Fee Collection Rate</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-emerald-400">
            {metrics.collectionRate}%
          </p>
          <p className="text-xs text-slate-400 font-mono tabular-nums">
            ₹{metrics.totalCollected.toLocaleString('en-IN')} / ₹{metrics.totalExpected.toLocaleString('en-IN')}
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Average Attendance</span>
            <TrendingUp className="w-4 h-4 text-violet-400" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-violet-300">
            {metrics.avgAttendance}%
          </p>
          <p className="text-xs text-slate-400">
            {attendance.length} marked hourly records · {classes.length} sessions scheduled
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Industry Tie-Up Seats</span>
            <Handshake className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-sky-300">
            {metrics.tieUpSeats}
          </p>
          <p className="text-xs text-slate-400">
            {tieUps.length} active MoUs · {metrics.avgReadiness}% readiness index
          </p>
        </div>
      </div>

      {/* Main Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Course Enrollment & Revenue Bar Visualization */}
        {(selectedMetricFilter === 'all' || selectedMetricFilter === 'academic' || selectedMetricFilter === 'finance') && (
          <div className="lg:col-span-7 glass-card rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-serif font-bold text-white">Program Enrollment &amp; Revenue Breakdown</h3>
                <p className="text-xs text-slate-400">Headcount and collected fee totals grouped by course syllabus</p>
              </div>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('courses')}
                  className="text-xs font-semibold text-blue-400 hover:text-blue-300 cursor-pointer whitespace-nowrap"
                >
                  Manage Courses →
                </button>
              )}
            </div>

            {courseBreakdown.length === 0 ? (
              <div className="p-8 text-center border border-slate-800/80 rounded-xl bg-[#050918]/60 space-y-2">
                <GraduationCap className="w-7 h-7 text-slate-500 mx-auto" />
                <p className="text-xs text-slate-400">No published courses available in this tenant yet.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {courseBreakdown.map((item) => {
                  const pct =
                    metrics.totalStudents > 0
                      ? Math.max(8, Math.round((item.enrolled / metrics.totalStudents) * 100))
                      : 0;
                  return (
                    <div key={item.id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-100 truncate pr-4">
                          {item.code ? `${item.code} · ` : ''}{item.name}
                        </span>
                        <span className="font-mono tabular-nums text-slate-300 shrink-0">
                          {item.enrolled} scholars · ₹{item.collected.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="w-full h-2.5 bg-slate-900 rounded-full overflow-hidden border border-slate-800/80">
                        <div
                          className="h-full bg-gradient-to-r from-blue-500 to-violet-500 rounded-full transition-all duration-300"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Financial & Admissions SVG Summary Card */}
        {(selectedMetricFilter === 'all' || selectedMetricFilter === 'finance' || selectedMetricFilter === 'admissions') && (
          <div className="lg:col-span-5 glass-card rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-serif font-bold text-white">Receivables &amp; Admissions Health</h3>
                <p className="text-xs text-slate-400">Real-time ledger split and applicant funnel progress</p>
              </div>
              <FileSpreadsheet className="w-4 h-4 text-violet-400" />
            </div>

            {/* SVG Progress Donut */}
            <div className="flex items-center gap-6 py-2">
              <svg viewBox="0 0 120 120" className="w-28 h-28 shrink-0">
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="14"
                />
                <circle
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke="url(#biGradient)"
                  strokeWidth="14"
                  strokeLinecap="round"
                  strokeDasharray={`${Math.round((metrics.collectionRate / 100) * 289)} 289`}
                  transform="rotate(-90 60 60)"
                />
                <defs>
                  <linearGradient id="biGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#3b82f6" />
                    <stop offset="100%" stopColor="#8b5cf6" />
                  </linearGradient>
                </defs>
                <text
                  x="60"
                  y="64"
                  textAnchor="middle"
                  className="fill-white text-lg font-mono font-bold"
                >
                  {metrics.collectionRate}%
                </text>
              </svg>

              <div className="space-y-2.5 text-xs flex-grow">
                <div className="flex justify-between">
                  <span className="text-slate-400">Cleared Fees</span>
                  <span className="font-mono tabular-nums font-bold text-emerald-400">
                    ₹{metrics.totalCollected.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Outstanding Dues</span>
                  <span className="font-mono tabular-nums font-bold text-sky-300">
                    ₹{metrics.totalReceivables.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between border-t border-slate-800 pt-2">
                  <span className="text-slate-400">Leads + Applications</span>
                  <span className="font-mono tabular-nums font-bold text-white">
                    {metrics.totalPipeline} ({metrics.convertedCount} converted)
                  </span>
                </div>
              </div>
            </div>

            {/* Batch Occupancy */}
            <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-blue-400" />
                  <span>Cohort Capacity Utilization</span>
                </span>
                <span className="text-slate-400 font-mono tabular-nums">{batches.length} batches</span>
              </div>
              {batchUtilization.slice(0, 3).map((b) => (
                <div key={b.id} className="space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-300">
                    <span className="truncate">{b.name}</span>
                    <span className="font-mono tabular-nums text-blue-300">
                      {b.count}/{b.cap} ({b.pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-900 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 rounded-full"
                      style={{ width: `${b.pct}%` }}
                    />
                  </div>
                </div>
              ))}
              {batchUtilization.length === 0 && (
                <p className="text-xs text-slate-500">No batches configured yet.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
