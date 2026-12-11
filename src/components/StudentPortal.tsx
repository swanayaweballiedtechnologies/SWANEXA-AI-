/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  BookOpen, Video, FileText, CheckCircle2, AlertCircle, Clock, 
  Send, ExternalLink, Star, PlayCircle, BarChart2, Calendar, Download, QrCode, X, Camera, Film,
  CreditCard, Receipt, Printer, Scale, Gavel, UploadCloud, Eye
} from 'lucide-react';
import { 
  SwanayaDatabase, Student, Course, Subject, Lesson, 
  ClassSchedule, Assignment, Submission, AcademyReview, AttendanceRecord, Invoice,
  CondonationPolicy, FineRecord, CondonationRequest, FeeDocument
} from '../db/mockDb';
import { getAuthToken } from '../utils/authSession';
import {
  DOCUMENT_CATEGORY_LABELS,
  formatCategoryLabel,
  readPdfFileAsDataUrl,
  fetchAuthenticatedPdfPreview,
  type PdfPreviewState,
} from '../utils/feeDocuments';

import MediaHubModule from './MediaHubModule';
import ExamRegistrationPortal from './ExamRegistrationPortal';
import CourseRegistrationPortal from './CourseRegistrationPortal';
import ReviewsPortal from './ReviewsPortal';
import ExaminationEngineModule from './ExaminationEngineModule';
import CourseTimetableHub from './CourseTimetableHub';

interface StudentPortalProps {
  studentUser: Student;
  currentUser: any;
  onRefreshAllData: () => void;
  onOpenProfile?: (target: { type: 'STUDENT' | 'INSTRUCTOR' | 'USER'; id: string }) => void;
}

export default function StudentPortal({ studentUser, currentUser, onRefreshAllData, onOpenProfile }: StudentPortalProps) {
  // Read local DB
  const [courses] = useState<Course[]>(() => SwanayaDatabase.get<Course[]>("courses"));
  const [subjects] = useState<Subject[]>(() => SwanayaDatabase.get<Subject[]>("subjects"));
  const [lessons, setLessons] = useState<Lesson[]>(() => SwanayaDatabase.get<Lesson[]>("lessons"));
  const [classes] = useState<ClassSchedule[]>(() => SwanayaDatabase.get<ClassSchedule[]>("classes"));
  const [assignments] = useState<Assignment[]>(() => SwanayaDatabase.get<Assignment[]>("assignments"));
  const [submissions, setSubmissions] = useState<Submission[]>(() => SwanayaDatabase.get<Submission[]>("submissions"));
  const [reviews] = useState<AcademyReview[]>(() => SwanayaDatabase.get<AcademyReview[]>("reviews"));
  const [invoices, setInvoices] = useState<Invoice[]>(() => SwanayaDatabase.get<Invoice[]>("invoices") || []);

  const [activeTab, setActiveTab] = useState<'syllabus' | 'timetable' | 'fees' | 'assignments' | 'results' | 'exams' | 'reviews' | 'media' | 'registration' | 'exam-registration'>('syllabus');
  const [payingInvoice, setPayingInvoice] = useState<Invoice | null>(null);
  const [studentPayAmount, setStudentPayAmount] = useState<number>(0);
  const [studentPayMethod, setStudentPayMethod] = useState('UPI / GPay / PhonePe');
  const [studentPayRef, setStudentPayRef] = useState('');
  const [feeNotice, setFeeNotice] = useState<string | null>(null);
  const [portalNotice, setPortalNotice] = useState<string | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<{
    receiptNo: string;
    date: string;
    amount: number;
    method: string;
    referenceNo?: string;
    invoiceNo: string;
    feeHead: string;
    category?: string;
    status?: string;
  } | null>(null);
  const [condonationPolicy, setCondonationPolicy] = useState<CondonationPolicy | null>(() => {
    const list = SwanayaDatabase.get<CondonationPolicy[]>('condonationPolicies') || [];
    return list[0] || null;
  });
  const [fines, setFines] = useState<FineRecord[]>(() => SwanayaDatabase.get<FineRecord[]>('fines') || []);
  const [condonationRequests, setCondonationRequests] = useState<CondonationRequest[]>(
    () => SwanayaDatabase.get<CondonationRequest[]>('condonationRequests') || []
  );
  const [documents, setDocuments] = useState<FeeDocument[]>(
    () => SwanayaDatabase.get<FeeDocument[]>('feeDocuments') || []
  );
  const [pdfPreview, setPdfPreview] = useState<PdfPreviewState | null>(null);
  const [condonationReason, setCondonationReason] = useState('');
  const [condonationProofFile, setCondonationProofFile] = useState<{
    dataUrl: string;
    fileName: string;
    sizeBytes: number;
  } | null>(null);
  const [submittingCondonation, setSubmittingCondonation] = useState(false);

  React.useEffect(() => {
    const activeTenant = SwanayaDatabase.getActiveTenant();
    const tenantId = activeTenant?.id || 'ten-swanaya-academy';
    const token = getAuthToken();
    const isDemo = Boolean(
      currentUser?.isDemo ||
        tenantId === 'ten-demo-sandbox' ||
        tenantId === 'ten-early-college' ||
        tenantId === 'ten-early-academy'
    );
    fetch(`/api/fees/overview?tenantId=${encodeURIComponent(tenantId)}&studentId=${encodeURIComponent(studentUser.id)}${isDemo ? '&environment=DEMO' : ''}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.ok) return;
        if (Array.isArray(data.invoices) && data.invoices.length > 0) {
          const localInvs = SwanayaDatabase.get<Invoice[]>('invoices') || [];
          const mergedMap = new Map<string, Invoice>();
          localInvs.forEach((i) => mergedMap.set(i.id, i));
          data.invoices.forEach((i: Invoice) => mergedMap.set(i.id, i));
          const merged = Array.from(mergedMap.values());
          SwanayaDatabase.set('invoices', merged);
          setInvoices(merged);
        }
        if (data.condonationPolicy) {
          setCondonationPolicy(data.condonationPolicy);
          SwanayaDatabase.set('condonationPolicies', [data.condonationPolicy]);
        }
        if (Array.isArray(data.fines)) {
          setFines(data.fines);
          SwanayaDatabase.set('fines', data.fines);
        }
        if (Array.isArray(data.condonationRequests)) {
          setCondonationRequests(data.condonationRequests);
          SwanayaDatabase.set('condonationRequests', data.condonationRequests);
        }
        if (Array.isArray(data.documents)) {
          setDocuments(data.documents);
          SwanayaDatabase.set('feeDocuments', data.documents);
        }
      })
      .catch(() => {});
  }, [studentUser.id]);

  // LMS Interactive State
  const studentCourse = courses.find(c => c.id === studentUser.courseId);
  const studentSubjects = subjects.filter(s => s.semesterId === studentUser.semesterId);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(studentSubjects[0]?.id || 'sub-101');
  
  const currentSubjectLessons = lessons.filter(l => l.subjectId === selectedSubjectId);
  const [activeLesson, setActiveLesson] = useState<Lesson | null>(currentSubjectLessons[0] || null);

  // Lesson completions state (persisted locally)
  const [completions, setCompletions] = useState<Record<string, 'NOT_STARTED' | 'COMPLETED'>>(() => {
    const saved = localStorage.getItem(`sma_lesson_comp_${studentUser.id}`);
    return saved ? JSON.parse(saved) : {};
  });

  // Assignment submissions input state
  const [submissionForms, setSubmissionForms] = useState<Record<string, string>>({});
  const [submissionFileNames, setSubmissionFileNames] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  // Mobile QR Scanner Simulator States (New Feature!)
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [scanHourSlot, setScanHourSlot] = useState<number>(1);
  const [scanSuccessAlert, setScanSuccessAlert] = useState(false);

  // Sync active lesson when subject shifts
  React.useEffect(() => {
    const filtered = lessons.filter(l => l.subjectId === selectedSubjectId);
    if (filtered.length > 0) {
      setActiveLesson(filtered[0]);
    } else {
      setActiveLesson(null);
    }
  }, [selectedSubjectId, lessons]);

  // Mark lesson completion
  const handleToggleLessonComplete = (lessonId: string) => {
    const updated = {
      ...completions,
      [lessonId]: completions[lessonId] === 'COMPLETED' ? 'NOT_STARTED' as const : 'COMPLETED' as const
    };
    setCompletions(updated);
    localStorage.setItem(`sma_lesson_comp_${studentUser.id}`, JSON.stringify(updated));
    onRefreshAllData();
  };

  // Submit Homework with PDF upload attachments!
  const handleSubmitAssignment = (asgId: string) => {
    const content = submissionForms[asgId] || '';
    const attachedPdfName = submissionFileNames[asgId];
    
    if (!content.trim() && !attachedPdfName) return;

    setSubmittingId(asgId);
    
    setTimeout(() => {
      const allSubmissions = SwanayaDatabase.get<Submission[]>("submissions");
      
      const newSubmission: Submission = {
        id: `subm-${Date.now()}`,
        assignmentId: asgId,
        studentId: studentUser.id,
        submittedAt: new Date().toISOString().replace('T', ' ').substring(0, 16),
        content: content || `Attached PDF Homework Document: ${attachedPdfName}`,
        fileUrl: attachedPdfName ? `/uploads/submissions/${attachedPdfName}` : undefined,
        status: 'SUBMITTED'
      };

      const finalSubmissions = [...allSubmissions.filter(s => !(s.assignmentId === asgId && s.studentId === studentUser.id)), newSubmission];
      SwanayaDatabase.set("submissions", finalSubmissions);
      setSubmissions(finalSubmissions);
      
      setSubmissionForms({ ...submissionForms, [asgId]: '' });
      setSubmissionFileNames({ ...submissionFileNames, [asgId]: '' });
      setSubmittingId(null);
      
      SwanayaDatabase.log(currentUser.email, currentUser.name, "ASSIGNMENT_SUBMIT", `Submitted Homework with attached PDF for Task ID: ${asgId}`);
      onRefreshAllData();
    }, 1500);
  };

  // Mobile QR Self-Attendance Scanner simulation
  const handleMockQRScan = () => {
    const todayClass = studentSchedule[0];
    if (!todayClass) {
      setPortalNotice("No active scheduled class today for scanner connection.");
      return;
    }

    const allAttendance = SwanayaDatabase.get<AttendanceRecord[]>("attendance");
    
    // Check if record exists for this class, student and hour
    const exists = allAttendance.some(r => r.classId === todayClass.id && r.studentId === studentUser.id && r.hour === scanHourSlot);
    
    if (exists) {
      setPortalNotice(`Attendance already logged for Hour ${scanHourSlot} of this class.`);
      setIsScannerOpen(false);
      return;
    }

    // Add new Present hourly record
    const newRecord: AttendanceRecord = {
      id: `att-${todayClass.id}-${studentUser.id}-${scanHourSlot}-${Date.now()}`,
      classId: todayClass.id,
      studentId: studentUser.id,
      status: 'PRESENT',
      date: todayClass.date,
      hour: scanHourSlot
    };

    const finalAttendance = [...allAttendance, newRecord];
    SwanayaDatabase.set("attendance", finalAttendance);

    // Recalculate scholar's aggregate rate
    const studentRecords = finalAttendance.filter(r => r.studentId === studentUser.id);
    const presents = studentRecords.filter(r => r.status === 'PRESENT' || r.status === 'LATE').length;
    const rate = Math.round((presents / studentRecords.length) * 100);

    const allStudents = SwanayaDatabase.get<Student[]>("students");
    const updatedStudents = allStudents.map(s => s.id === studentUser.id ? {
      ...s,
      attendancePercentage: rate
    } : s);
    SwanayaDatabase.set("students", updatedStudents);

    // Audit Log
    SwanayaDatabase.log(studentUser.email, studentUser.name, "ATTENDANCE_QR_SCAN", `Student self-scanned QR attendance for Hour: ${scanHourSlot}`);

    setScanSuccessAlert(true);
    onRefreshAllData();
    setTimeout(() => {
      setScanSuccessAlert(false);
      setIsScannerOpen(false);
    }, 2500);
  };

  // Math summary parameters
  const totalSyllabusLessons = lessons.filter(l => subjects.some(s => s.semesterId === studentUser.semesterId && s.id === l.subjectId)).length;
  const completedCount = Object.entries(completions).filter(([lid, val]) => val === 'COMPLETED' && lessons.some(l => l.id === lid)).length;
  const completionPercent = totalSyllabusLessons > 0 ? Math.round((completedCount / totalSyllabusLessons) * 100) : 0;

  // Filter current student items
  const studentReviews = reviews.filter(r => r.authorId === currentUser?.id || r.authorName === studentUser.name);
  const studentSchedule = classes.filter(c => c.courseId === studentUser.courseId);

  return (
    <div className="space-y-6">
      {/* Attendance & Alert banners */}
      {studentUser.attendancePercentage < 75 && (
        <div className="bg-rose-500/5 border border-rose-500/20 rounded-lg p-4 flex items-start gap-3 text-rose-400">
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5 animate-pulse" />
          <div className="space-y-1">
            <h4 className="text-xs font-bold uppercase tracking-wider">Attendance Warning alert</h4>
            <p className="text-[11px] text-slate-400">Your current aggregate attendance is <strong className="text-rose-400">{studentUser.attendancePercentage}%</strong>, which is below the mandatory 75% requirement. Please coordinate with Professor Ananthakrishnan immediately to prevent suspension.</p>
          </div>
        </div>
      )}

      {studentUser.outstandingBalance > 0 && (
        <div className="bg-amber-500/5 border border-amber-500/20 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-400">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-xs font-bold uppercase tracking-wider">Fee installment Outstanding</h4>
              <p className="text-[11px] text-slate-400">You have an outstanding fee balance of <strong className="text-amber-400 font-mono tabular-nums">₹{studentUser.outstandingBalance.toLocaleString('en-IN')}</strong>. Please settle your dues before the upcoming Semester Examinations to avoid hall-ticket withholding.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('fees')}
            className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold uppercase rounded-lg cursor-pointer shrink-0 whitespace-nowrap"
          >
            View &amp; Pay Fees
          </button>
        </div>
      )}

      {portalNotice && (
        <div className="p-3 bg-blue-950/60 border border-blue-500/30 text-blue-200 rounded-lg text-xs flex items-center justify-between">
          <span>{portalNotice}</span>
          <button type="button" onClick={() => setPortalNotice(null)} className="underline ml-3 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Hero Welcome Info Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        
        {/* Welcome and Progress Card */}
        <div className="md:col-span-8 bg-slate-900/40 border border-slate-800 rounded-lg p-6 relative overflow-hidden flex flex-col justify-between">
          <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/5 rounded-full blur-3xl"></div>
          
          <div className="space-y-2 relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-[10px] text-amber-500 font-mono tracking-wider font-bold">STUDENT COHORT PORTAL</p>
              <h2 className="text-xl md:text-2xl font-serif font-bold text-white">Welcome back, {studentUser.name}!</h2>
              <p className="text-slate-400 text-xs">{studentCourse?.name} ({studentCourse?.code})</p>
            </div>

            {onOpenProfile && (
              <button
                onClick={() => onOpenProfile({ type: 'STUDENT', id: studentUser.id })}
                className="px-3.5 py-2 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 font-mono text-xs font-bold uppercase rounded-lg flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors shadow-sm"
              >
                <QrCode className="w-4 h-4 text-amber-400" />
                <span>My Profile & Digital ID</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-slate-850 mt-6 relative z-10">
            <div className="space-y-1">
              <span className="text-slate-500 text-[10px] font-mono block uppercase">OVERALL ATTENDANCE</span>
              <p className={`text-base font-bold font-mono ${studentUser.attendancePercentage < 75 ? 'text-rose-400':'text-emerald-400'}`}>
                {studentUser.attendancePercentage}%
              </p>
            </div>
            <div className="space-y-1">
              <span className="text-slate-500 text-[10px] font-mono block uppercase">SYLLABUS PROGRESS</span>
              <div className="flex items-center gap-2">
                <p className="text-base font-bold font-mono text-slate-200">{completionPercent}%</p>
                <progress
                  value={completionPercent}
                  max={100}
                  className="flex-grow h-1.5 rounded overflow-hidden accent-amber-500"
                />
              </div>
            </div>
            <div className="space-y-1">
              <span className="text-slate-500 text-[10px] font-mono block uppercase">ACADEMY REVIEWS</span>
              <p className="text-base font-bold font-mono tabular-nums text-amber-400 flex items-center gap-1">
                <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                {studentReviews.length}
              </p>
            </div>
          </div>
        </div>

        {/* Today's schedule Widget (Contains QR code scanner entry!) */}
        <div className="md:col-span-4 bg-slate-900 border border-slate-800 p-6 rounded-lg space-y-4 flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono border-b border-slate-850 pb-2 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-amber-500" />
              Class Timetable
            </h3>

            <div className="space-y-3 mt-3">
              {studentSchedule.length > 0 ? (
                studentSchedule.map((cls) => (
                  <div key={cls.id} className="bg-slate-950 p-3 rounded border border-slate-900 text-xs space-y-2">
                    <div className="flex justify-between items-start">
                      <p className="font-semibold text-slate-200">{subjects.find(s=>s.id===cls.subjectId)?.name}</p>
                      <span className="text-[9px] font-mono text-amber-500 bg-amber-500/5 px-1.5 py-0.2 rounded border border-amber-500/10">
                        {cls.type}
                      </span>
                    </div>
                    <p className="text-slate-500 font-mono text-[10px]">Time: {cls.startTime} - {cls.endTime}</p>
                    <p className="text-slate-500 font-mono text-[10px]">Date: {cls.date} · Room: {cls.room}</p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500 italic text-center py-4">No active classes today.</p>
              )}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-850/60 mt-4 space-y-2">
            <button
              type="button"
              onClick={() => setActiveTab('timetable')}
              className="w-full py-2 bg-blue-600/15 hover:bg-blue-600/25 border border-blue-500/30 text-blue-300 font-semibold text-xs rounded transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Calendar className="w-3.5 h-3.5" />
              Open Full Weekly &amp; Exam Timetable
            </button>
            <button
              onClick={() => setIsScannerOpen(true)}
              className="w-full py-2.5 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-400 font-bold uppercase text-xs rounded transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-md shadow-amber-500/5"
            >
              <QrCode className="w-4 h-4 text-amber-500" />
              Scan Attendance QR Code
            </button>
          </div>
        </div>

      </div>

      {/* Subnav tab bar */}
      <div className="flex flex-wrap items-center gap-1 bg-slate-900/60 border border-slate-800 p-1 rounded-md max-w-fit">
        <button 
          onClick={() => setActiveTab('syllabus')}
          className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider rounded transition-all cursor-pointer ${
            activeTab === 'syllabus' ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/10' : 'text-slate-400 hover:text-white'
          }`}
        >
          LMS Learning workspace
        </button>
        <button 
          onClick={() => setActiveTab('timetable')}
          className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider rounded transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeTab === 'timetable' ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/10' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          Timetable &amp; Deadlines
        </button>
        <button 
          onClick={() => setActiveTab('fees')}
          className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider rounded transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
            activeTab === 'fees' ? 'bg-emerald-500 text-black shadow-lg shadow-emerald-500/10' : 'text-slate-400 hover:text-white'
          }`}
        >
          <CreditCard className="w-3.5 h-3.5" />
          Fees &amp; Receipts
        </button>
        <button 
          onClick={() => setActiveTab('assignments')}
          className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider rounded transition-all cursor-pointer ${
            activeTab === 'assignments' ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/10' : 'text-slate-400 hover:text-white'
          }`}
        >
          Homework Tasks ({assignments.length})
        </button>
        <button 
          onClick={() => setActiveTab('results')}
          className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider rounded transition-all cursor-pointer ${
            activeTab === 'results' ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/10' : 'text-slate-400 hover:text-white'
          }`}
        >
          Academic Grades
        </button>
        <button 
          onClick={() => setActiveTab('exams')}
          className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider rounded transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'exams' ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/10' : 'text-slate-400 hover:text-white'
          }`}
        >
          Exams &amp; Answerbooks
        </button>
        <button 
          onClick={() => setActiveTab('reviews')}
          className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider rounded transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'reviews' ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/10' : 'text-slate-400 hover:text-white'
          }`}
        >
          Academy Reviews
        </button>
        <button 
          onClick={() => setActiveTab('media')}
          className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider rounded transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'media' ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/10' : 'text-slate-400 hover:text-white'
          }`}
        >
          Academy Media Hub
        </button>
        <button 
          onClick={() => setActiveTab('registration')}
          className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider rounded transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'registration' ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/10' : 'text-slate-400 hover:text-white'
          }`}
        >
          Course Registration
        </button>
        <button 
          onClick={() => setActiveTab('exam-registration')}
          className={`px-4 py-2 text-xs font-semibold uppercase tracking-wider rounded transition-all cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === 'exam-registration' ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/10' : 'text-slate-400 hover:text-white'
          }`}
        >
          Exam Registration
        </button>
      </div>

      {/* INTERACTIVE STUDENT TIMETABLE & DEADLINES */}
      {activeTab === 'timetable' && (
        <CourseTimetableHub
          currentUser={currentUser}
          institutionId={SwanayaDatabase.getActiveTenant()?.id || 'ten-swanaya-academy'}
          institutionName={SwanayaDatabase.getActiveTenant()?.institutionName}
          isDemoSandbox={
            ['ten-demo-sandbox', 'ten-early-college', 'ten-early-academy'].includes(
              SwanayaDatabase.getActiveTenant()?.id || ''
            ) || Boolean(currentUser?.isDemo)
          }
          defaultEducationType={
            SwanayaDatabase.getActiveTenant()?.institutionType === 'MEDIA_ACADEMY' ? 'ACADEMY' : 'COLLEGE'
          }
          compactPersonalFilter="MY_STUDENT_BATCH"
          onRefreshGlobalData={onRefreshAllData}
        />
      )}

      {/* STUDENT FEES, INVOICES & RECEIPTS */}
      {activeTab === 'fees' && (() => {
        const myInvoices = invoices.filter((inv) => inv.studentId === studentUser.id);
        const totalBilled = myInvoices.reduce((s, i) => s + i.amount, 0);
        const totalPaid = myInvoices.reduce((s, i) => s + i.paidAmount, 0);
        const totalBalance = myInvoices.length > 0 ? Math.max(0, totalBilled - totalPaid) : studentUser.outstandingBalance;

        const submitStudentPayment = async (e: React.FormEvent) => {
          e.preventDefault();
          if (!payingInvoice) return;
          const remaining = Math.max(0, payingInvoice.amount - payingInvoice.paidAmount);
          const amt = Number(studentPayAmount);
          if (!Number.isFinite(amt) || amt <= 0 || (remaining > 0 && amt > remaining)) {
            setFeeNotice(`Enter a valid amount up to ₹${remaining.toLocaleString('en-IN')}.`);
            return;
          }
          const activeTenant = SwanayaDatabase.getActiveTenant();
          const tenantId = activeTenant?.id || 'ten-swanaya-academy';
          const token = getAuthToken();
          let updatedInv: Invoice | null = null;
          let recNo = `SWAN-REC-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

          if (token) {
            try {
              const res = await fetch(`/api/fees/invoices/${payingInvoice.id}/payments`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  tenantId,
                  amount: amt,
                  method: studentPayMethod,
                  referenceNo: studentPayRef,
                  notes: 'Student Portal Self-Service Fee Remittance',
                }),
              });
              const data = await res.json();
              if (res.ok && data.ok) {
                updatedInv = data.invoice;
                recNo = data.payment.receiptNo;
              }
            } catch {
              // Fallback local sync
            }
          }

          if (!updatedInv) {
            const nextPaid = payingInvoice.paidAmount + amt;
            updatedInv = {
              ...payingInvoice,
              paidAmount: nextPaid,
              status: nextPaid >= payingInvoice.amount ? 'PAID' : 'PARTIAL',
              payments: [
                ...(payingInvoice.payments || []),
                {
                  id: `pay-${Date.now()}`,
                  amount: amt,
                  date: new Date().toISOString().split('T')[0],
                  method: studentPayMethod,
                  receiptNo: recNo,
                  referenceNo: studentPayRef || undefined,
                  recordedBy: `${studentUser.name} (Student Portal)`,
                },
              ],
            };
          }

          const allInvs = SwanayaDatabase.get<Invoice[]>('invoices') || [];
          const nextAll = allInvs.map((inv) => (inv.id === payingInvoice.id ? updatedInv! : inv));
          SwanayaDatabase.set('invoices', nextAll);
          setInvoices(nextAll);

          const studentPending = nextAll
            .filter((i) => i.studentId === studentUser.id)
            .reduce((s, i) => s + Math.max(0, i.amount - i.paidAmount), 0);
          const allStudents = SwanayaDatabase.get<Student[]>('students') || [];
          SwanayaDatabase.set(
            'students',
            allStudents.map((st) => (st.id === studentUser.id ? { ...st, outstandingBalance: studentPending } : st))
          );

          SwanayaDatabase.log(
            currentUser?.email || studentUser.email,
            studentUser.name,
            'STUDENT_FEE_PAID',
            `Submitted ₹${amt.toLocaleString('en-IN')} (${recNo}) for ${payingInvoice.invoiceNo || payingInvoice.id}`
          );

          setPayingInvoice(null);
          setReceiptPreview({
            receiptNo: recNo,
            date: new Date().toISOString().split('T')[0],
            amount: amt,
            method: studentPayMethod,
            referenceNo: studentPayRef || undefined,
            invoiceNo: updatedInv.invoiceNo || updatedInv.id,
            feeHead: updatedInv.feeHeadTitle || 'Academic Fee',
          });
          setFeeNotice(`Payment recorded under receipt ${recNo}.`);
          onRefreshAllData();
        };

        return (
          <div className="space-y-6">
            {feeNotice && (
              <div className="p-3.5 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-emerald-200 text-xs flex items-center justify-between">
                <span>{feeNotice}</span>
                <button type="button" onClick={() => setFeeNotice(null)} className="text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-slate-900/60 border border-slate-800 rounded-lg p-4">
                <span className="text-[10px] font-mono uppercase text-slate-400 block">Program &amp; Invoice Total</span>
                <p className="text-2xl font-bold font-mono tabular-nums text-white mt-1">
                  ₹{(totalBilled || studentCourse?.fee || 0).toLocaleString('en-IN')}
                </p>
              </div>
              <div className="bg-slate-900/60 border border-slate-800 rounded-lg p-4">
                <span className="text-[10px] font-mono uppercase text-slate-400 block">Total Fee Paid</span>
                <p className="text-2xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
                  ₹{totalPaid.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="bg-slate-900/60 border border-slate-800 rounded-lg p-4">
                <span className="text-[10px] font-mono uppercase text-slate-400 block">Remaining Dues</span>
                <p className={`text-2xl font-bold font-mono tabular-nums mt-1 ${totalBalance > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                  ₹{totalBalance.toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            <div className="bg-slate-900/50 border border-slate-800 rounded-lg p-5 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-slate-300 flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-400" />
                <span>My Fee Invoices &amp; Official Receipts</span>
              </h3>

              <div className="space-y-3">
                {myInvoices.map((inv) => {
                  const due = Math.max(0, inv.amount - inv.paidAmount);
                  return (
                    <div key={inv.id} className="p-4 bg-slate-950/80 border border-slate-800 rounded-lg space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-white">{inv.feeHeadTitle || 'Academic Installment'}</p>
                          <p className="text-[11px] font-mono text-slate-400">
                            {inv.invoiceNo || inv.id} · Due {inv.dueDate}
                          </p>
                        </div>
                        <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                          <span className="text-slate-300">Billed: ₹{inv.amount.toLocaleString('en-IN')}</span>
                          <span className="text-emerald-400">Paid: ₹{inv.paidAmount.toLocaleString('en-IN')}</span>
                          <span className={`font-bold ${due > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                            {inv.status}
                          </span>
                          {due > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                setPayingInvoice(inv);
                                setStudentPayAmount(due);
                                setStudentPayRef(`UPI${Math.floor(100000 + Math.random() * 900000)}`);
                              }}
                              className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-black font-bold uppercase rounded text-[11px] cursor-pointer"
                            >
                              Pay ₹{due.toLocaleString('en-IN')}
                            </button>
                          )}
                        </div>
                      </div>

                      {(inv.payments || []).length > 0 && (
                        <div className="pt-2 border-t border-slate-800/80 flex flex-wrap gap-2">
                          {inv.payments.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() =>
                                setReceiptPreview({
                                  receiptNo: p.receiptNo,
                                  date: p.date,
                                  amount: p.amount,
                                  method: p.method,
                                  referenceNo: p.referenceNo,
                                  invoiceNo: inv.invoiceNo || inv.id,
                                  feeHead: inv.feeHeadTitle || 'Academic Fee',
                                  category: p.category || inv.category,
                                  status: p.status || 'PAID',
                                })
                              }
                              className="px-2.5 py-1 bg-slate-900 border border-slate-700 hover:border-blue-400 rounded text-[11px] font-mono text-blue-300 flex items-center gap-1.5 cursor-pointer"
                            >
                              <Printer className="w-3 h-3" />
                              <span>
                                {p.receiptNo} · ₹{p.amount.toLocaleString('en-IN')} ({p.status || 'PAID'} · {p.date})
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                {myInvoices.length === 0 && (
                  <p className="text-xs text-slate-400 text-center py-6">
                    No itemized invoices have been issued yet. Your Finance Desk will publish semester fee invoices here.
                  </p>
                )}
              </div>
            </div>

            {/* Assessed Fines, Condonation Policy & Educational PDFs */}
            {(() => {
              const activeTenantId = SwanayaDatabase.getActiveTenant()?.id || 'ten-swanaya-academy';
              const myFines = fines.filter((f) => f.studentId === studentUser.id);
              const myPetitions = condonationRequests.filter((r) => r.studentId === studentUser.id);
              const publicDocs = documents.filter((d) => d.category !== 'CONDONATION_PROOF_PDF');

              const handleOpenStudentPdf = async (doc: FeeDocument) => {
                try {
                  const preview = await fetchAuthenticatedPdfPreview(doc, activeTenantId);
                  setPdfPreview(preview);
                } catch (err: any) {
                  setFeeNotice(err?.message || 'Unable to load PDF.');
                }
              };

              const handleProofFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const parsed = await readPdfFileAsDataUrl(file);
                  setCondonationProofFile(parsed);
                } catch (err: any) {
                  setFeeNotice(err?.message || 'Attach a valid .pdf proof (max 5 MB).');
                }
              };

              const handleSubmitCondonation = async (e: React.FormEvent) => {
                e.preventDefault();
                if (!condonationReason.trim()) return;
                setSubmittingCondonation(true);
                try {
                  const token = getAuthToken();
                  let proofDocId: string | undefined;
                  let proofDocName: string | undefined;

                  if (condonationProofFile && token) {
                    const docRes = await fetch('/api/fees/documents', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                      },
                      body: JSON.stringify({
                        tenantId: activeTenantId,
                        title: `Condonation Proof - ${studentUser.name}`,
                        category: 'CONDONATION_PROOF_PDF',
                        courseId: studentUser.courseId,
                        fileName: condonationProofFile.fileName,
                        dataUrl: condonationProofFile.dataUrl,
                      }),
                    });
                    const docJson = await docRes.json();
                    if (!docRes.ok || !docJson.ok) throw new Error(docJson.error || 'Proof PDF upload failed.');
                    proofDocId = docJson.document.id;
                    proofDocName = docJson.document.fileName;
                    setDocuments([docJson.document, ...documents]);
                  }

                  let savedReq: CondonationRequest | null = null;
                  if (token) {
                    const res = await fetch('/api/fees/condonation-requests', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                      },
                      body: JSON.stringify({
                        tenantId: activeTenantId,
                        studentId: studentUser.id,
                        studentName: studentUser.name,
                        courseId: studentUser.courseId,
                        currentAttendance: studentUser.attendancePercentage ?? 100,
                        reason: condonationReason.trim(),
                        supportingDocId: proofDocId,
                        supportingDocName: proofDocName,
                      }),
                    });
                    const data = await res.json();
                    if (!res.ok || !data.ok) throw new Error(data.error || 'Unable to submit petition.');
                    savedReq = data.request;
                  } else {
                    savedReq = {
                      id: `cond-${Date.now()}`,
                      tenantId: activeTenantId,
                      studentId: studentUser.id,
                      studentName: studentUser.name,
                      courseId: studentUser.courseId,
                      currentAttendance: studentUser.attendancePercentage ?? 100,
                      reason: condonationReason.trim(),
                      supportingDocId: proofDocId,
                      supportingDocName: condonationProofFile?.fileName,
                      status: 'PENDING_HOD',
                      createdAt: new Date().toISOString().split('T')[0],
                      updatedAt: new Date().toISOString().split('T')[0],
                    };
                  }

                  const next = [savedReq!, ...condonationRequests];
                  setCondonationRequests(next);
                  SwanayaDatabase.set('condonationRequests', next);
                  setCondonationReason('');
                  setCondonationProofFile(null);
                  setFeeNotice('Condonation petition routed to Department HOD for review.');
                } catch (err: any) {
                  setFeeNotice(err?.message || 'Unable to submit condonation petition.');
                } finally {
                  setSubmittingCondonation(false);
                }
              };

              return (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-6 bg-slate-900/50 border border-slate-800 rounded-lg p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-slate-300 flex items-center gap-2">
                        <Scale className="w-4 h-4 text-blue-400" />
                        <span>Condonation Policy &amp; Petition</span>
                      </h3>
                      {condonationPolicy?.policyDocumentId && (
                        <button
                          type="button"
                          onClick={() => {
                            const pol = documents.find((d) => d.id === condonationPolicy.policyDocumentId);
                            if (pol) handleOpenStudentPdf(pol);
                          }}
                          className="text-[11px] font-mono text-blue-300 underline flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Policy PDF</span>
                        </button>
                      )}
                    </div>

                    <div className="p-3.5 bg-slate-950/70 border border-slate-800 rounded-lg text-xs space-y-1.5">
                      <p className="text-slate-300">
                        Your Attendance:{' '}
                        <strong className={studentUser.attendancePercentage < (condonationPolicy?.minRequiredAttendance || 75) ? 'text-rose-400' : 'text-emerald-400'}>
                          {studentUser.attendancePercentage}%
                        </strong>{' '}
                        (Minimum Required: {condonationPolicy?.minRequiredAttendance || 75}%)
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {condonationPolicy?.policySummary ||
                          'Scholars below threshold attendance may submit medical/official duty PDF proof for HOD recommendation and Principal/Finance condonation approval.'}
                      </p>
                    </div>

                    <form onSubmit={handleSubmitCondonation} className="space-y-3 text-xs">
                      <textarea
                        rows={2}
                        required
                        placeholder="Explain medical / official duty reason for attendance condonation..."
                        value={condonationReason}
                        onChange={(e) => setCondonationReason(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-2 text-slate-100"
                      />
                      <label className="block border border-dashed border-slate-700 hover:border-blue-400 rounded-lg p-3 text-center cursor-pointer bg-slate-950/60">
                        <input type="file" accept="application/pdf,.pdf" onChange={handleProofFile} className="sr-only" />
                        <span className="text-[11px] text-slate-300 flex items-center justify-center gap-1.5">
                          <UploadCloud className="w-3.5 h-3.5 text-blue-400" />
                          {condonationProofFile
                            ? `Attached: ${condonationProofFile.fileName}`
                            : 'Attach Supporting Medical / Duty Proof (.pdf, max 5 MB)'}
                        </span>
                      </label>
                      <button
                        type="submit"
                        disabled={submittingCondonation}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded font-bold uppercase text-[11px] cursor-pointer"
                      >
                        {submittingCondonation ? 'Submitting...' : 'Submit Condonation Petition'}
                      </button>
                    </form>

                    {myPetitions.length > 0 && (
                      <div className="pt-3 border-t border-slate-800 space-y-2">
                        {myPetitions.map((p) => (
                          <div key={p.id} className="p-2.5 bg-slate-950/80 border border-slate-800 rounded text-[11px] flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-slate-200 truncate">{p.reason}</p>
                              <p className="text-[10px] font-mono text-slate-400">
                                {p.createdAt} {p.assessedFineAmount ? `· Fine ₹${p.assessedFineAmount.toLocaleString('en-IN')}` : ''}
                              </p>
                            </div>
                            <span className="font-mono font-bold text-blue-300 shrink-0">{p.status.replace(/_/g, ' ')}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-6 space-y-6">
                    <div className="bg-slate-900/50 border border-slate-800 rounded-lg p-5 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-slate-300 flex items-center gap-2">
                        <Gavel className="w-4 h-4 text-rose-400" />
                        <span>Assessed Fines ({myFines.length})</span>
                      </h3>
                      {myFines.length === 0 ? (
                        <p className="text-xs text-slate-400">No attendance or disciplinary fines assessed.</p>
                      ) : (
                        <div className="space-y-2">
                          {myFines.map((fine) => (
                            <div key={fine.id} className="p-3 bg-slate-950/80 border border-slate-800 rounded flex items-center justify-between gap-2 text-xs">
                              <div>
                                <p className="font-semibold text-white">{fine.reason}</p>
                                <p className="text-[10px] font-mono text-slate-400">{fine.category.replace(/_/g, ' ')} · Due {fine.dueDate}</p>
                              </div>
                              <div className="text-right font-mono">
                                <p className="font-bold text-amber-300">₹{fine.amount.toLocaleString('en-IN')}</p>
                                <p className="text-[10px] text-slate-300">{fine.status}</p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="bg-slate-900/50 border border-slate-800 rounded-lg p-5 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider font-mono text-slate-300 flex items-center gap-2">
                        <FileText className="w-4 h-4 text-emerald-400" />
                        <span>Educational &amp; Policy PDFs ({publicDocs.length})</span>
                      </h3>
                      {publicDocs.length === 0 ? (
                        <p className="text-xs text-slate-400">No Educational or Policy PDFs published yet.</p>
                      ) : (
                        <div className="space-y-2 max-h-56 overflow-y-auto">
                          {publicDocs.map((doc) => (
                            <div key={doc.id} className="p-3 bg-slate-950/80 border border-slate-800 rounded flex items-center justify-between gap-2 text-xs">
                              <div className="min-w-0">
                                <p className="text-[10px] font-mono uppercase text-blue-300">{DOCUMENT_CATEGORY_LABELS[doc.category]}</p>
                                <p className="font-semibold text-white truncate">{doc.title}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleOpenStudentPdf(doc)}
                                className="px-2.5 py-1 bg-slate-900 border border-slate-700 hover:border-blue-400 text-blue-300 rounded text-[11px] font-semibold cursor-pointer shrink-0"
                              >
                                View PDF
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })()}

            {pdfPreview && (
              <div className="fixed inset-0 bg-black/85 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                <div className="bg-[#060b1d] border border-blue-500/35 rounded-2xl max-w-4xl w-full h-[85vh] flex flex-col p-5 space-y-3 shadow-2xl">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <div>
                      <span className="text-[10px] font-mono uppercase text-blue-300 font-bold block">{pdfPreview.categoryLabel}</span>
                      <h3 className="text-sm font-bold text-white">{pdfPreview.title}</h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <a href={pdfPreview.blobUrl} download={pdfPreview.fileName} className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5">
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          URL.revokeObjectURL(pdfPreview.blobUrl);
                          setPdfPreview(null);
                        }}
                        className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                  <iframe src={pdfPreview.blobUrl} title={pdfPreview.title} className="w-full flex-grow rounded-xl bg-slate-900 border border-slate-800" />
                </div>
              </div>
            )}

            {payingInvoice && (
              <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                <div className="bg-slate-950 border border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <h4 className="text-sm font-bold text-white">Submit Fee Payment</h4>
                    <button type="button" onClick={() => setPayingInvoice(null)} className="text-slate-400 hover:text-white cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <form onSubmit={submitStudentPayment} className="space-y-3 text-xs">
                    <p className="text-slate-400">
                      Invoice: <strong className="text-white">{payingInvoice.feeHeadTitle || payingInvoice.id}</strong>
                    </p>
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Amount (₹)</label>
                      <input
                        type="number"
                        required
                        min={1}
                        value={studentPayAmount}
                        onChange={(e) => setStudentPayAmount(Number(e.target.value))}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">Payment Mode</label>
                      <select
                        value={studentPayMethod}
                        onChange={(e) => setStudentPayMethod(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-slate-200"
                      >
                        <option value="UPI / GPay / PhonePe">UPI / GPay / PhonePe</option>
                        <option value="Bank NEFT / IMPS">Bank NEFT / IMPS</option>
                        <option value="Debit / Credit Card">Debit / Credit Card</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] uppercase font-bold text-slate-400 block mb-1">UTR / Transaction Ref *</label>
                      <input
                        type="text"
                        required
                        value={studentPayRef}
                        onChange={(e) => setStudentPayRef(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-white font-mono"
                      />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button type="button" onClick={() => setPayingInvoice(null)} className="px-4 py-2 bg-slate-900 border border-slate-700 rounded text-slate-300 cursor-pointer">
                        Cancel
                      </button>
                      <button type="submit" className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-black font-bold uppercase rounded cursor-pointer">
                        Confirm Payment
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {receiptPreview && (
              <div className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                <div className="bg-slate-950 border border-slate-800 rounded-xl max-w-md w-full p-6 space-y-4 font-mono text-xs">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <span className="text-emerald-400 font-bold">OFFICIAL STUDENT FEE RECEIPT</span>
                    <button type="button" onClick={() => setReceiptPreview(null)} className="text-slate-400 hover:text-white cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="space-y-1.5 text-slate-200">
                    <p><span className="text-slate-500">Receipt No:</span> <strong>{receiptPreview.receiptNo}</strong></p>
                    <p><span className="text-slate-500">Student:</span> <strong>{studentUser.name} ({studentUser.studentId})</strong></p>
                    <p><span className="text-slate-500">Invoice:</span> {receiptPreview.invoiceNo} · {receiptPreview.feeHead}</p>
                    {receiptPreview.category && (
                      <p><span className="text-slate-500">Category:</span> {formatCategoryLabel(receiptPreview.category)}</p>
                    )}
                    {receiptPreview.status && (
                      <p><span className="text-slate-500">Status:</span> <strong className="text-emerald-300">{receiptPreview.status}</strong></p>
                    )}
                    <p><span className="text-slate-500">Mode:</span> {receiptPreview.method} {receiptPreview.referenceNo ? `(${receiptPreview.referenceNo})` : ''}</p>
                    <p><span className="text-slate-500">Date:</span> {receiptPreview.date}</p>
                    <p className="text-base font-bold text-emerald-400 pt-2 border-t border-slate-800">
                      Amount Paid: ₹{receiptPreview.amount.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-bold uppercase rounded flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Receipt</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* LMS INTERACTIVE WORKSPACE */}
      {activeTab === 'syllabus' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Panel: Subject / Lesson syllabus navigator tree */}
          <div className="lg:col-span-4 space-y-4">
            <div className="space-y-1.5">
              <label className="text-[10px] text-slate-500 uppercase font-bold font-mono">Current Semester Papers</label>
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400"
              >
                {studentSubjects.map(s => (
                  <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                ))}
              </select>
            </div>

            <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-2">
              <p className="text-[10px] font-bold tracking-widest text-slate-500 uppercase font-mono pb-2 border-b border-slate-850">
                Syllabus Lessons List
              </p>
              
              <div className="space-y-1 pt-2">
                {currentSubjectLessons.map((les) => (
                  <button
                    key={les.id}
                    onClick={() => setActiveLesson(les)}
                    className={`w-full text-left p-2.5 rounded text-xs transition-colors flex items-center justify-between border ${
                      activeLesson?.id === les.id
                        ? 'bg-amber-500/10 border-amber-500/20 text-amber-300 font-semibold'
                        : 'bg-transparent border-transparent text-slate-400 hover:bg-slate-950/40 hover:text-slate-200'
                    }`}
                  >
                    <span className="truncate pr-3">{les.title}</span>
                    {completions[les.id] === 'COMPLETED' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                    )}
                  </button>
                ))}
                {currentSubjectLessons.length === 0 && (
                  <p className="text-xs text-slate-500 italic text-center py-4">No lessons uploaded yet for this subject.</p>
                )}
              </div>
            </div>
          </div>

          {/* Right Panel: Active Lesson Reader Canvas (60-30split) */}
          <div className="lg:col-span-8">
            {activeLesson ? (
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-6 md:p-8 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-850 pb-4">
                  <div className="space-y-1">
                    <span className="text-[9px] font-mono text-amber-500 font-bold uppercase">LESSON STUDY WORKSPACE</span>
                    <h3 className="text-lg md:text-xl font-serif font-bold text-white">{activeLesson.title}</h3>
                    <p className="text-slate-500 text-xs">Expected Duration: {activeLesson.duration}</p>
                  </div>

                  <button
                    onClick={() => handleToggleLessonComplete(activeLesson.id)}
                    className={`px-4 py-2 text-xs font-bold uppercase rounded cursor-pointer transition-colors flex items-center gap-1.5 ${
                      completions[activeLesson.id] === 'COMPLETED'
                        ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 hover:bg-emerald-500/20'
                        : 'bg-slate-850 border border-slate-800 hover:bg-slate-800 text-slate-200'
                    }`}
                  >
                    {completions[activeLesson.id] === 'COMPLETED' ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 animate-pulse" />
                        Completed!
                      </>
                    ) : (
                      'Mark Complete'
                    )}
                  </button>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed font-sans">{activeLesson.description}</p>

                {/* Simulated Premium Video Player */}
                <div className="aspect-video bg-black rounded border border-slate-850 relative overflow-hidden flex items-center justify-center">
                  <div className="absolute top-4 left-4 flex items-center gap-2 text-[10px] font-mono text-slate-500 bg-black/60 px-2 py-1 rounded">
                    <span className="h-2 w-2 rounded-full bg-emerald-500"></span>
                    <span>Syllabus Stream Platform</span>
                  </div>
                  
                  <div className="text-center space-y-3 p-4">
                    <PlayCircle className="w-16 h-16 text-amber-500 hover:text-amber-400 hover:scale-105 transition-all cursor-pointer mx-auto" />
                    <p className="text-xs text-slate-400 max-w-sm">Click play to simulate streaming video lecture for this paper.</p>
                  </div>
                </div>

                {/* Interactive Concept Callout & Syllabus PDF Material */}
                <div className="p-4 bg-slate-950 rounded border border-slate-850 text-xs text-slate-400 space-y-3">
                  <div className="flex justify-between items-center border-b border-slate-900 pb-2">
                    <p className="font-bold text-slate-200 uppercase tracking-wider text-[9px] font-mono">Reference Study Materials & PDFs</p>
                    <span className="text-[9px] font-mono text-amber-500 font-bold uppercase">Syllabus Resource Library</span>
                  </div>
                  
                  {activeLesson.documentUrl || (activeLesson.id === 'les-1' || activeLesson.id === 'les-3') ? (
                    <div className="flex items-center justify-between bg-slate-900 p-2.5 rounded border border-slate-800">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-rose-400" />
                        <div>
                          <p className="text-xs font-semibold text-slate-300 font-mono">
                            {activeLesson.documentName || (activeLesson.id === 'les-1' ? 'Tailwind_v4_Theme_Guidelines.pdf' : 'React19_State_Hook_Matrix.pdf')}
                          </p>
                          <p className="text-[9px] text-slate-500 font-mono">Portable Document Format (.pdf) · 1.2 MB</p>
                        </div>
                      </div>
                      
                      <button 
                        type="button"
                        onClick={() => setPortalNotice(`Prepared study material: ${activeLesson.documentName || 'Syllabus_Guide.pdf'}`)}
                        className="px-2.5 py-1.5 bg-slate-950 hover:bg-slate-850 text-amber-400 text-[10px] font-bold uppercase rounded border border-slate-850 flex items-center gap-1 transition-all cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" /> Download
                      </button>
                    </div>
                  ) : (
                    <p className="text-slate-500 text-[11px]">No formal reading PDFs uploaded for this lesson yet. Instructors can attach materials via the Portal Uploader.</p>
                  )}
                  {portalNotice && (
                    <div className="mt-2 p-2.5 bg-blue-950/60 border border-blue-500/30 text-blue-200 rounded text-[11px] flex items-center justify-between">
                      <span>{portalNotice}</span>
                      <button type="button" onClick={() => setPortalNotice(null)} className="underline ml-2 cursor-pointer">
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-slate-900 border border-slate-800 rounded-lg p-12 text-center text-slate-500 italic">
                Select a paper and pick a lesson to trigger study workspace streaming.
              </div>
            )}
          </div>

        </div>
      )}

      {/* ASSIGNMENTS SUBMISSION PANEL (Supports PDF submissions uploads!) */}
      {activeTab === 'assignments' && (
        <div className="space-y-6">
          <div className="bg-slate-900/60 border border-slate-800 p-4 rounded-lg">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">My Homework Tasks</h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {assignments.map((asg) => {
              const submission = submissions.find(s => s.assignmentId === asg.id && s.studentId === studentUser.id);
              return (
                <div key={asg.id} className="bg-slate-900/40 border border-slate-800 rounded-lg p-6 space-y-4">
                  <div className="flex justify-between items-start border-b border-slate-850 pb-3">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-200">{asg.title}</h4>
                      <p className="text-[10px] text-slate-500 font-mono mt-0.5">Deadline: {asg.deadline} · Paper Code: {subjects.find(s=>s.id===asg.subjectId)?.code}</p>
                    </div>
                    <span className="text-[10px] font-mono text-amber-500 font-bold bg-amber-500/5 px-2 py-0.5 rounded border border-amber-500/10">
                      {asg.maxMarks} MARKS
                    </span>
                  </div>

                  <p className="text-xs text-slate-400 leading-relaxed">{asg.description}</p>

                  {/* Submission Flow with PDF uploads simulated */}
                  {submission ? (
                    <div className="p-3 bg-slate-950/40 border border-slate-850 rounded text-xs space-y-2">
                      <div className="flex justify-between items-center text-[10px]">
                        <span className="text-slate-500">Submitted at {submission.submittedAt}</span>
                        <span className={`px-1.5 py-0.2 rounded font-bold font-mono uppercase ${
                          submission.status === 'EVALUATED' ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400' : 'bg-amber-500/10 border border-amber-500/20 text-amber-400'
                        }`}>
                          {submission.status}
                        </span>
                      </div>
                      <p className="text-slate-300 font-mono truncate">{submission.content}</p>
                      {submission.fileUrl && (
                        <p className="text-[10px] text-emerald-400 font-mono flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5" /> Attached PDF: {submission.fileUrl.split('/').pop()}
                        </p>
                      )}
                      
                      {submission.status === 'EVALUATED' && (
                        <div className="pt-2 border-t border-slate-900 space-y-1">
                          <p className="font-bold text-amber-400 text-xs">Score obtained: {submission.marksObtained} / {asg.maxMarks}</p>
                          <p className="text-slate-400 text-[11px]">Critique Feedback: {submission.feedback}</p>
                          <p className="text-[9px] text-slate-600 font-mono mt-1">Graded by: {submission.gradedBy}</p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <input 
                          type="text" 
                          placeholder={asg.submissionType === 'LINK' ? "Paste GitHub repo or Live hosted URL..." : "Write submission narrative..."}
                          value={submissionForms[asg.id] || ''}
                          onChange={(e) => setSubmissionForms({ ...submissionForms, [asg.id]: e.target.value })}
                          className="flex-grow bg-slate-950 border border-slate-800 rounded px-3 py-2 text-xs text-slate-100 font-mono"
                        />
                        
                        <button
                          type="button"
                          onClick={() => {
                            const name = `${studentUser.name.toLowerCase().replace(/\s+/g, '_')}_task_${asg.id.substring(4)}.pdf`;
                            setSubmissionFileNames({ ...submissionFileNames, [asg.id]: name });
                          }}
                          className={`px-3 py-2 border rounded text-xs transition-colors shrink-0 flex items-center gap-1 cursor-pointer ${
                            submissionFileNames[asg.id] 
                              ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400 font-bold' 
                              : 'bg-slate-900 border-slate-800 hover:bg-slate-850 text-slate-300'
                          }`}
                          title="Simulate PDF file upload attachment"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          {submissionFileNames[asg.id] ? 'Attached PDF!' : 'Attach PDF'}
                        </button>
                      </div>

                      {submissionFileNames[asg.id] && (
                        <p className="text-[10px] text-emerald-400 font-mono flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                          File: {submissionFileNames[asg.id]} (Ready for upload)
                        </p>
                      )}

                      <button
                        onClick={() => handleSubmitAssignment(asg.id)}
                        disabled={submittingId === asg.id}
                        className="w-full py-2 bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold uppercase rounded cursor-pointer transition-colors disabled:opacity-50"
                      >
                        {submittingId === asg.id ? 'Uploading Homework PDF & Links...' : 'Submit Homework Task'}
                      </button>
                    </div>
                  )}

                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* GRADES TRANSCRIPT */}
      {activeTab === 'results' && (
        <div className="space-y-4">
          <div className="bg-slate-900/60 border border-slate-800 p-4 rounded-lg">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono">Academic transcript</h3>
          </div>

          <div className="bg-slate-900/40 border border-slate-800 rounded-lg overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-950 border-b border-slate-800 text-slate-400 uppercase font-mono text-[9px] tracking-wider">
                  <th className="p-4">Assessed Criteria</th>
                  <th className="p-4">Marks Obtained</th>
                  <th className="p-4">Max Marks</th>
                  <th className="p-4">Grade</th>
                  <th className="p-4">Critique Feedback</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-850">
                {submissions.filter(s => s.studentId === studentUser.id && s.status === 'EVALUATED').map((sub) => {
                  const asg = assignments.find(a => a.id === sub.assignmentId);
                  return (
                    <tr key={sub.id} className="hover:bg-slate-900/20">
                      <td className="p-4 font-bold text-slate-200">
                        {asg?.title}
                      </td>
                      <td className="p-4 font-mono font-bold text-amber-400">
                        {sub.marksObtained}
                      </td>
                      <td className="p-4 font-mono text-slate-500">
                        {asg?.maxMarks}
                      </td>
                      <td className="p-4">
                        <span className="text-[10px] font-bold font-mono px-1.5 py-0.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded">
                          {sub.marksObtained && asg ? (sub.marksObtained / asg.maxMarks >= 0.9 ? 'A+' : sub.marksObtained / asg.maxMarks >= 0.8 ? 'A' : 'B+') : 'B'}
                        </span>
                      </td>
                      <td className="p-4 text-slate-400 italic">
                        "{sub.feedback}"
                      </td>
                    </tr>
                  );
                })}
                {submissions.filter(s => s.studentId === studentUser.id && s.status === 'EVALUATED').length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-slate-500 italic">No formal grades posted yet. Submit assignments for review.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* EXAMS, ANSWERBOOKS & ONLINE MCQ */}
      {activeTab === 'exams' && (
        <ExaminationEngineModule
          mode="STUDENT"
          currentUser={currentUser}
          studentProfile={studentUser}
          onRefreshAllData={onRefreshAllData}
        />
      )}

      {/* ACADEMY REVIEWS & RATINGS */}
      {activeTab === 'reviews' && (
        <ReviewsPortal
          currentUser={currentUser}
          studentProfile={studentUser}
          onRefreshAllData={onRefreshAllData}
        />
      )}

      {/* ACADEMY MEDIA HUB & BLOG */}
      {activeTab === 'media' && (
        <MediaHubModule currentUser={currentUser} />
      )}

      {/* COURSE REGISTRATION TAB */}
      {activeTab === 'registration' && (
        <CourseRegistrationPortal
          studentUser={studentUser}
          onRefreshAllData={onRefreshAllData}
        />
      )}

      {/* EXAMINATION REGISTRATION TAB */}
      {activeTab === 'exam-registration' && (
        <ExamRegistrationPortal
          currentUser={currentUser}
          studentProfile={studentUser}
          onRefreshAllData={onRefreshAllData}
        />
      )}

      {/* MOBILE QR CAMERA SCANNER SIMULATOR OVERLAY (New Feature!) */}
      {isScannerOpen && (
        <div className="fixed inset-0 bg-black/90 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-slate-800 rounded-lg max-w-sm w-full p-6 space-y-5 text-center relative overflow-hidden">
            <button
              onClick={() => setIsScannerOpen(false)}
              className="absolute top-4 right-4 p-1.5 bg-slate-900 border border-slate-800 rounded text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1">
              <Camera className="w-8 h-8 text-amber-500 mx-auto animate-pulse" />
              <h3 className="text-sm font-bold text-slate-200 uppercase tracking-wider font-mono">Mobile Scanner viewfinder</h3>
              <p className="text-slate-500 text-[10px]">Align your device camera with the Instructor's dashboard self-attendance QR code.</p>
            </div>

            {scanSuccessAlert ? (
              <div className="p-6 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg space-y-2 animate-bounce">
                <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                <h4 className="text-xs font-bold uppercase tracking-wider">Attendance scan Succeeded!</h4>
                <p className="text-[10px] text-slate-300">Hour {scanHourSlot} present log recorded instantly.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Camera Viewfinder graphics */}
                <div className="aspect-square bg-slate-900 rounded-xl relative border border-slate-800 flex items-center justify-center overflow-hidden">
                  
                  {/* Neon targeting brackets */}
                  <div className="absolute top-6 left-6 w-8 h-8 border-t-2 border-l-2 border-amber-500"></div>
                  <div className="absolute top-6 right-6 w-8 h-8 border-t-2 border-r-2 border-amber-500"></div>
                  <div className="absolute bottom-6 left-6 w-8 h-8 border-b-2 border-l-2 border-amber-500"></div>
                  <div className="absolute bottom-6 right-6 w-8 h-8 border-b-2 border-r-2 border-amber-500"></div>
                  
                  {/* Moving scanning laser line */}
                  <div className="absolute left-6 right-6 h-0.5 bg-amber-500/40 shadow shadow-amber-500 animate-bounce-slow"></div>

                  <div className="text-center space-y-2 p-4 text-[10px] text-slate-500 relative z-10 font-mono">
                    <p className="text-slate-400">Aiming at SMA QR Code...</p>
                    <p>Current: Hour {scanHourSlot}</p>
                  </div>
                </div>

                <div className="space-y-3 p-3 bg-slate-900 rounded border border-slate-850 text-left">
                  <label className="text-[9px] text-slate-500 uppercase font-bold font-mono block">Simulate Hour Selection</label>
                  <select
                    value={scanHourSlot}
                    onChange={(e) => setScanHourSlot(Number(e.target.value))}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs text-slate-300"
                  >
                    <option value={1}>Hour 1 (Core Lecture)</option>
                    <option value={2}>Hour 2 (Syntax Lab)</option>
                    <option value={3}>Hour 3 (Vibe Session)</option>
                    <option value={4}>Hour 4 (Code Review)</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleMockQRScan}
                  className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-black font-bold uppercase text-xs tracking-wider rounded transition-all cursor-pointer font-mono"
                >
                  Decode & Register Present
                </button>
              </div>
            )}
            
            <p className="text-[9px] text-slate-600 font-mono uppercase">Swanaya Media Academy · SSL Secure Scanner Token</p>
          </div>
        </div>
      )}

    </div>
  );
}
