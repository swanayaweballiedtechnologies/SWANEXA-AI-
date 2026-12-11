/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  BadgeCheck,
  BarChart3,
  Bell,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  FileCheck,
  FileSpreadsheet,
  Layers,
  LogIn,
  LogOut,
  Maximize2,
  Minimize2,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserMinus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import DeterministicQrMatrix from './DeterministicQrMatrix';
import type {
  AttendanceMarkStatus,
  ClassroomAttendanceSession,
  DayOfWeekCode,
  FacultyMember,
  FacultyOsEnvironment,
  FacultyOsWorkspacePayload,
  LeaveCategory,
  NonTeachingStaffMember,
  TimetablePeriod,
} from '../types/facultyOs';
import {
  approveFacultyOsLeave,
  checkInFacultyQr,
  checkInStaffQr,
  checkOutFacultyQr,
  checkOutStaffQr,
  closeQrAttendanceSession,
  createFacultyOsDepartment,
  createFacultyOsMember,
  createFacultyOsStaff,
  createFacultyOsTimetablePeriod,
  createQrAttendanceSession,
  fetchFacultyOsReport,
  fetchFacultyOsWorkspace,
  markFacultyOsNotificationsRead,
  markManualStudentAttendance,
  rejectFacultyOsLeave,
  requestAttendanceCorrection,
  reviewAttendanceCorrection,
  rotateQrAttendanceSessionToken,
  scanQrAttendanceToken,
  submitFacultyOsLeave,
  updateFacultyOsDepartment,
  updateFacultyOsMember,
  updateFacultyOsStaff,
  updateFacultyOsTimetablePeriod,
} from '../utils/facultyOsApi';

interface FacultyOsPortalProps {
  currentUser: {
    id: string;
    name: string;
    email: string;
    role: string;
    department?: string;
    isDemo?: boolean;
  };
  institutionId: string;
  institutionName: string;
  isDemoSandbox: boolean;
  onRefreshAllData?: () => void;
}

type FacultyOsSubTab =
  | 'overview'
  | 'departments'
  | 'directory'
  | 'qr-attendance'
  | 'leaves'
  | 'reports';

const DAYS_OF_WEEK: DayOfWeekCode[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

function getBadgeTone(status: string): string {
  switch (status) {
    case 'ACTIVE':
    case 'PRESENT':
    case 'PRINCIPAL_APPROVED':
    case 'APPROVED':
    case 'OPEN':
    case 'BALANCED':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    case 'HOD_APPROVED':
    case 'ON_DUTY':
    case 'SUBSTITUTED':
    case 'SCHEDULED':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    case 'LATE':
    case 'SUBMITTED':
    case 'PENDING':
    case 'ON_LEAVE':
    case 'TRANSFERRED':
    case 'UNDER_UTILIZED':
    case 'HALF_DAY':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'ABSENT':
    case 'REJECTED':
    case 'DEACTIVATED':
    case 'CANCELLED':
    case 'OVERLOADED':
    case 'CLOSED':
    default:
      return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
  }
}

export default function FacultyOsPortal({
  currentUser,
  institutionId,
  institutionName,
  isDemoSandbox,
  onRefreshAllData,
}: FacultyOsPortalProps) {
  const environment: FacultyOsEnvironment = isDemoSandbox ? 'DEMO' : 'PRODUCTION';
  const roleUpper = (currentUser.role || 'STUDENT').toUpperCase();

  const isAdminLeadership = useMemo(
    () => ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN', 'ACADEMIC_ADMIN'].includes(roleUpper),
    [roleUpper]
  );
  const isHodOrAdmin = useMemo(
    () => isAdminLeadership || roleUpper === 'HOD',
    [isAdminLeadership, roleUpper]
  );
  const isTeachingRole = useMemo(
    () =>
      isHodOrAdmin ||
      ['INSTRUCTOR', 'TRAINER', 'TUTOR', 'COURSE_DIRECTOR'].includes(roleUpper),
    [isHodOrAdmin, roleUpper]
  );
  const isStaffRole = roleUpper === 'OFFICE_STAFF';
  const isStudentRole = roleUpper === 'STUDENT' || roleUpper === 'ALUMNI';

  const [workspace, setWorkspace] = useState<FacultyOsWorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [activeSubTab, setActiveSubTab] = useState<FacultyOsSubTab>(() => {
    if (isStudentRole) return 'qr-attendance';
    if (isStaffRole) return 'qr-attendance';
    return 'overview';
  });

  // Modals / Drawers
  const [idCardModal, setIdCardModal] = useState<
    | { kind: 'FACULTY'; item: FacultyMember; deptName: string }
    | { kind: 'STAFF'; item: NonTeachingStaffMember; deptName: string }
    | null
  >(null);
  const [projectorSessionId, setProjectorSessionId] = useState<string | null>(null);
  const [isFullscreenProjector, setIsFullscreenProjector] = useState(false);
  const [qrCountdownSec, setQrCountdownSec] = useState<number>(0);

  // Sub-view states: Departments & Timetables
  const [showNewDeptForm, setShowNewDeptForm] = useState(false);
  const [deptForm, setDeptForm] = useState({ code: '', name: '', campusName: 'Main Campus', programmesText: 'B.Tech / Core Degree' });
  const [deptAnnouncementInputs, setDeptAnnouncementInputs] = useState<Record<string, string>>({});
  const [selectedDeptFilter, setSelectedDeptFilter] = useState<string>('ALL');

  const [showNewPeriodForm, setShowNewPeriodForm] = useState(false);
  const [periodForm, setPeriodForm] = useState({
    departmentId: '',
    facultyId: '',
    classroomId: '',
    dayOfWeek: 'FRI' as DayOfWeekCode,
    periodNumber: 2,
    subjectCode: 'CS409',
    subjectName: 'Cloud & Distributed Systems Lab',
    semester: 'Sem 4',
    sectionName: 'A',
  });
  const [substituteTargetPeriodId, setSubstituteTargetPeriodId] = useState<string | null>(null);
  const [substituteFacultyId, setSubstituteFacultyId] = useState<string>('');

  // Directory states
  const [directoryView, setDirectoryView] = useState<'FACULTY' | 'STAFF'>(isStaffRole ? 'STAFF' : 'FACULTY');
  const [directorySearch, setDirectorySearch] = useState('');
  const [directoryDeptFilter, setDirectoryDeptFilter] = useState('ALL');
  const [showAddMemberForm, setShowAddMemberForm] = useState(false);
  const [newFacultyForm, setNewFacultyForm] = useState({
    name: '',
    email: '',
    phone: '+91 98470 55100',
    designation: 'Assistant Professor',
    qualification: 'M.Tech / Ph.D.',
    specialisation: 'Artificial Intelligence & Systems',
    experienceYears: 4,
    primaryDepartmentId: '',
    weeklyTargetHours: 16,
    subjectsText: 'CS410 - Applied Neural Systems',
  });
  const [newStaffForm, setNewStaffForm] = useState({
    name: '',
    email: '',
    phone: '+91 98950 66100',
    designation: 'Department Coordinator',
    departmentId: '',
    shiftName: 'Morning Admin Shift',
    shiftStart: '09:00',
    shiftEnd: '17:30',
  });
  const [transferTarget, setTransferTarget] = useState<{ facultyId: string; targetDeptId: string } | null>(null);

  // QR Attendance states (3 workflows)
  const [qrWorkflowTab, setQrWorkflowTab] = useState<'CLASSROOM' | 'STUDENT_SCAN' | 'SELF_CHECKIN'>(() => {
    if (isStudentRole) return 'STUDENT_SCAN';
    if (isStaffRole) return 'SELF_CHECKIN';
    return 'CLASSROOM';
  });
  const [showNewSessionForm, setShowNewSessionForm] = useState(false);
  const [sessionForm, setSessionForm] = useState({
    departmentId: '',
    facultyId: '',
    subjectCode: 'CS401',
    subjectName: 'Distributed AI Systems',
    semester: 'Sem 4',
    sectionName: 'A',
    periodLabel: 'Period 3 (11:15 - 12:15)',
    qrWindowSeconds: 30,
    locationNote: 'Main Academic Block · Room A-201',
  });
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [manualStudentId, setManualStudentId] = useState<string>('');
  const [manualStatus, setManualStatus] = useState<AttendanceMarkStatus>('PRESENT');

  // Student QR Scanner states
  const [scanStudentId, setScanStudentId] = useState<string>('');
  const [scanTokenInput, setScanTokenInput] = useState<string>('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraMessage, setCameraMessage] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Correction modal state
  const [correctionModalRecordId, setCorrectionModalRecordId] = useState<string | null>(null);
  const [correctionStatus, setCorrectionStatus] = useState<AttendanceMarkStatus>('ON_DUTY');
  const [correctionReason, setCorrectionReason] = useState('');

  // Faculty / Staff self check-in persona selector
  const [selfFacultyId, setSelfFacultyId] = useState<string>('');
  const [selfStaffId, setSelfStaffId] = useState<string>('');

  // Leave states
  const [showLeaveForm, setShowLeaveForm] = useState(false);
  const [leaveForm, setLeaveForm] = useState({
    applicantType: (isStaffRole ? 'STAFF' : 'FACULTY') as 'FACULTY' | 'STAFF',
    applicantId: '',
    leaveType: 'CASUAL' as LeaveCategory,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    reason: '',
    attachmentName: '',
  });
  const [rejectingLeaveId, setRejectingLeaveId] = useState<string | null>(null);
  const [rejectReasonText, setRejectReasonText] = useState('');

  // Reports state
  const [reportKind, setReportKind] = useState<'institution' | 'department' | 'faculty' | 'student'>(
    isStudentRole ? 'student' : isTeachingRole && !isHodOrAdmin ? 'faculty' : 'institution'
  );
  const [reportFilters, setReportFilters] = useState({
    departmentId: '',
    semester: '',
    startDate: '',
    endDate: '',
  });
  const [reportData, setReportData] = useState<any>(null);
  const [showPrintPreview, setShowPrintPreview] = useState(false);

  const loadWorkspace = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await fetchFacultyOsWorkspace(institutionId, environment);
      setWorkspace(data);

      // Hydrate convenient defaults
      const firstDeptId = data.departments[0]?.id || '';
      const matchedFac =
        data.faculty.find((f) => f.email.toLowerCase() === (currentUser.email || '').toLowerCase()) ||
        data.faculty[0];
      const matchedStaff =
        data.staff.find((s) => s.email.toLowerCase() === (currentUser.email || '').toLowerCase()) ||
        data.staff[0];
      const matchedStudent =
        data.students.find((st) => st.email.toLowerCase() === (currentUser.email || '').toLowerCase()) ||
        data.students[0];

      setPeriodForm((prev) => ({
        ...prev,
        departmentId: prev.departmentId || firstDeptId,
        facultyId: prev.facultyId || matchedFac?.id || '',
        classroomId: prev.classroomId || data.classrooms[0]?.id || '',
      }));
      setNewFacultyForm((prev) => ({ ...prev, primaryDepartmentId: prev.primaryDepartmentId || firstDeptId }));
      setNewStaffForm((prev) => ({ ...prev, departmentId: prev.departmentId || firstDeptId }));
      setSessionForm((prev) => ({
        ...prev,
        departmentId: prev.departmentId || firstDeptId,
        facultyId: prev.facultyId || matchedFac?.id || '',
      }));
      setSelectedSessionId((prev) => prev || data.sessions[0]?.id || '');
      setManualStudentId((prev) => prev || matchedStudent?.id || '');
      setScanStudentId((prev) => prev || matchedStudent?.id || '');
      setSelfFacultyId((prev) => prev || matchedFac?.id || '');
      setSelfStaffId((prev) => prev || matchedStaff?.id || '');
      setLeaveForm((prev) => ({
        ...prev,
        applicantId:
          prev.applicantId ||
          (prev.applicantType === 'STAFF' ? matchedStaff?.id || '' : matchedFac?.id || ''),
      }));
      setProjectorSessionId((prev) => {
        if (prev && data.sessions.some((s) => s.id === prev && s.status === 'OPEN')) return prev;
        return data.sessions.find((s) => s.status === 'OPEN')?.id || null;
      });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Unable to load FacultyOS workspace.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspace();
  }, [institutionId, environment]);

  // Live QR countdown + automatic refresh when timer expires for active projected session
  const projectedSession: ClassroomAttendanceSession | null = useMemo(() => {
    if (!workspace || !projectorSessionId) return null;
    return workspace.sessions.find((s) => s.id === projectorSessionId && s.status === 'OPEN') || null;
  }, [workspace, projectorSessionId]);

  useEffect(() => {
    if (!projectedSession?.activeQrToken) {
      setQrCountdownSec(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((Date.parse(projectedSession.activeQrToken!.expiresAt) - Date.now()) / 1000));
      setQrCountdownSec(rem);
      if (rem === 0 && !busyAction) {
        rotateQrAttendanceSessionToken(institutionId, environment, projectedSession.id)
          .then((updated) => {
            setWorkspace((prev) =>
              prev
                ? {
                    ...prev,
                    sessions: prev.sessions.map((s) => (s.id === updated.id ? updated : s)),
                  }
                : prev
            );
          })
          .catch(() => {});
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [projectedSession?.id, projectedSession?.activeQrToken?.nonce, institutionId, environment]);

  // Cleanup camera stream on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const stopCameraScanner = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  const startCameraScanner = async () => {
    setCameraMessage(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMessage('Camera API unavailable in this browser frame. Use the live token selector below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCameraActive(true);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      const BarcodeDetectorCtor = (window as any).BarcodeDetector;
      if (!BarcodeDetectorCtor) {
        setCameraMessage('Live camera preview active. Native BarcodeDetector not supported here — use token paste or quick-scan below.');
        return;
      }
      const detector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
      const scanLoop = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes && codes[0]?.rawValue) {
            setScanTokenInput(codes[0].rawValue);
            stopCameraScanner();
            setCameraMessage('QR token captured from camera! Click Verify & Mark Present.');
            return;
          }
        } catch {
          // ignore frame read glitches
        }
        if (streamRef.current) requestAnimationFrame(scanLoop);
      };
      requestAnimationFrame(scanLoop);
    } catch {
      setCameraMessage('Camera permission blocked or unavailable inside preview frame. Use instant QR token verify below.');
    }
  };

  const runAction = async (key: string, fn: () => Promise<void>, successMessage: string) => {
    setBusyAction(key);
    setBanner(null);
    try {
      await fn();
      await loadWorkspace(true);
      onRefreshAllData?.();
      setBanner({ type: 'success', text: successMessage });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Operation failed.' });
    } finally {
      setBusyAction(null);
    }
  };

  // Derived data helpers
  const deptNameMap = useMemo(() => {
    const m = new Map<string, { code: string; name: string }>();
    workspace?.departments.forEach((d) => m.set(d.id, { code: d.code, name: d.name }));
    return m;
  }, [workspace?.departments]);

  const facultyNameMap = useMemo(() => {
    const m = new Map<string, string>();
    workspace?.faculty.forEach((f) => m.set(f.id, f.name));
    return m;
  }, [workspace?.faculty]);

  const roomMap = useMemo(() => {
    const m = new Map<string, string>();
    workspace?.classrooms.forEach((c) => m.set(c.id, `${c.roomCode} · ${c.roomName}`));
    return m;
  }, [workspace?.classrooms]);

  const filteredFaculty = useMemo(() => {
    if (!workspace) return [];
    const q = directorySearch.trim().toLowerCase();
    return workspace.faculty.filter((f) => {
      if (directoryDeptFilter !== 'ALL' && f.primaryDepartmentId !== directoryDeptFilter) return false;
      if (!q) return true;
      return `${f.employeeId} ${f.name} ${f.email} ${f.designation} ${f.specialisation}`.toLowerCase().includes(q);
    });
  }, [workspace, directorySearch, directoryDeptFilter]);

  const filteredStaff = useMemo(() => {
    if (!workspace) return [];
    const q = directorySearch.trim().toLowerCase();
    return workspace.staff.filter((s) => {
      if (directoryDeptFilter !== 'ALL' && s.departmentId !== directoryDeptFilter) return false;
      if (!q) return true;
      return `${s.employeeId} ${s.name} ${s.email} ${s.designation} ${s.shiftName}`.toLowerCase().includes(q);
    });
  }, [workspace, directorySearch, directoryDeptFilter]);

  const filteredTimetable = useMemo(() => {
    if (!workspace) return [];
    return workspace.timetablePeriods.filter((p) => {
      if (selectedDeptFilter !== 'ALL' && p.departmentId !== selectedDeptFilter) return false;
      return true;
    });
  }, [workspace, selectedDeptFilter]);

  const selectedSession = useMemo(() => {
    if (!workspace) return null;
    return workspace.sessions.find((s) => s.id === selectedSessionId) || workspace.sessions[0] || null;
  }, [workspace, selectedSessionId]);

  const sessionAttendanceList = useMemo(() => {
    if (!workspace || !selectedSession) return [];
    return workspace.attendanceRecords.filter((r) => r.sessionId === selectedSession.id);
  }, [workspace, selectedSession]);

  const loadReport = async () => {
    setBusyAction('report');
    try {
      const rpt = await fetchFacultyOsReport(institutionId, environment, reportKind, reportFilters);
      setReportData(rpt);
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Unable to generate report.' });
    } finally {
      setBusyAction(null);
    }
  };

  useEffect(() => {
    if (activeSubTab === 'reports' && workspace) {
      loadReport();
    }
  }, [activeSubTab, reportKind, reportFilters.departmentId, reportFilters.semester, reportFilters.startDate, reportFilters.endDate]);

  const handleDownloadCsv = () => {
    if (!reportData) return;
    const lines: string[] = [];
    lines.push('Report Type,Institution,Generated At,Student Attendance %,Faculty Presence %,Shortage Count');
    lines.push(
      `${reportKind},"${institutionName}",${reportData.generatedAt},${reportData.kpis?.studentAttendanceRate ?? 100}%,${reportData.kpis?.facultyPresenceRate ?? 100}%,${reportData.kpis?.shortageStudentsCount ?? 0}`
    );
    lines.push('');
    lines.push('Register Number,Student Name,Subject,Semester,Date,Status,Method,Marked By');
    (reportData.attendanceRecords || []).forEach((r: any) => {
      lines.push(
        `"${r.registerNumber}","${r.studentName}","${r.subjectName}","${r.semester}",${r.sessionDate},${r.status},${r.verificationMethod},"${r.markedBy}"`
      );
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SWANEXA_FacultyOS_${reportKind}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (loading || !workspace) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-8 text-center">
        <RefreshCw className="w-6 h-6 text-amber-400 animate-spin mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-200">Loading SWANEXA AI · FacultyOS Workspace...</p>
        <p className="text-xs text-slate-400 mt-1">Synchronizing tenant departments, rotating QR engine & academic schedules.</p>
      </div>
    );
  }

  const unreadCount = workspace.notifications.filter((n) => !n.read).length;
  const openSessions = workspace.sessions.filter((s) => s.status === 'OPEN');
  const shortageStudents = workspace.studentSummaries.filter((s) => s.shortageRisk);
  const pendingLeaves = workspace.leaveRequests.filter(
    (l) => l.workflowStatus === 'SUBMITTED' || l.workflowStatus === 'HOD_APPROVED'
  );
  const pendingCorrections = workspace.corrections.filter((c) => c.correctionStatus === 'PENDING');

  const overallStudentAttPct = (() => {
    if (workspace.attendanceRecords.length === 0) return 100;
    const ok = workspace.attendanceRecords.filter((r) =>
      ['PRESENT', 'LATE', 'ON_DUTY'].includes(r.status)
    ).length;
    return Math.round((ok / workspace.attendanceRecords.length) * 100);
  })();

  const subTabs: { id: FacultyOsSubTab; label: string; icon: React.ReactNode; visible: boolean }[] = [
    { id: 'overview', label: 'Command Overview', icon: <Layers className="w-4 h-4" />, visible: true },
    { id: 'departments', label: 'Departments & Timetables', icon: <Calendar className="w-4 h-4" />, visible: !isStaffRole },
    { id: 'directory', label: 'Faculty & Staff IDs', icon: <Users className="w-4 h-4" />, visible: !isStudentRole },
    { id: 'qr-attendance', label: 'QR Attendance Engine', icon: <QrCode className="w-4 h-4" />, visible: true },
    { id: 'leaves', label: 'Leaves & Approvals', icon: <FileCheck className="w-4 h-4" />, visible: !isStudentRole },
    { id: 'reports', label: 'Reports & Exports', icon: <BarChart3 className="w-4 h-4" />, visible: true },
  ];

  return (
    <div className="space-y-6">
      {/* Header Strip */}
      <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[10px] font-bold uppercase tracking-wider text-amber-300">
              SWANEXA AI · FacultyOS
            </span>
            <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
              {environment === 'DEMO' ? 'Demo Sandbox Tenant' : 'Production Tenant'}
            </span>
            <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-[10px] font-semibold uppercase tracking-wider text-sky-300">
              AY {workspace.academicYear}
            </span>
          </div>
          <h2 className="text-xl font-bold text-white tracking-tight">
            {institutionName} — Faculty, Department &amp; QR Attendance Suite
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Signed in as <span className="text-slate-200 font-semibold">{currentUser.name}</span> ({roleUpper}) · Strictly isolated multi-institution storage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {openSessions.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setActiveSubTab('qr-attendance');
                setQrWorkflowTab(isStudentRole ? 'STUDENT_SCAN' : 'CLASSROOM');
                setProjectorSessionId(openSessions[0].id);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-bold text-emerald-200 cursor-pointer transition-colors"
            >
              <QrCode className="w-4 h-4 text-emerald-400" />
              <span className="tabular-nums">{openSessions.length} Live QR Session{openSessions.length > 1 ? 's' : ''}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => loadWorkspace()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Sync Workspace
          </button>
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {banner && (
        <div
          className={`rounded-lg border px-4 py-3 flex items-center justify-between gap-3 text-xs font-medium ${
            banner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
              : 'bg-rose-500/10 border-rose-500/35 text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-1 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Horizontal Module Navigation Bar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 pb-3">
        {subTabs
          .filter((t) => t.visible)
          .map((tab) => {
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'bg-slate-900/80 text-slate-300 border border-slate-800 hover:border-slate-700 hover:text-white'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: COMMAND OVERVIEW                                           */}
      {/* ================================================================= */}
      {activeSubTab === 'overview' && (
        <div className="space-y-6">
          {/* Primary Metric Grid (Tabular Numerals, Crisp Borders) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span className="font-semibold uppercase tracking-wider">Faculty &amp; Non-Teaching</span>
                <Users className="w-4 h-4 text-amber-400" />
              </div>
              <div className="text-2xl font-bold text-white tabular-nums">
                {workspace.faculty.filter((f) => f.employmentStatus === 'ACTIVE').length}
                <span className="text-sm font-normal text-slate-400 ml-1.5">
                  Faculty · {workspace.staff.filter((s) => s.employmentStatus === 'ACTIVE').length} Staff
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5 tabular-nums">
                Across {workspace.departments.length} academic departments
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span className="font-semibold uppercase tracking-wider">Student QR Compliance</span>
                <QrCode className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="text-2xl font-bold text-emerald-300 tabular-nums">{overallStudentAttPct}%</div>
              <p className="text-[11px] text-slate-400 mt-1.5 tabular-nums">
                {workspace.attendanceRecords.length} logged student marks · {openSessions.length} active QR window(s)
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span className="font-semibold uppercase tracking-wider">Pending Approvals</span>
                <FileCheck className="w-4 h-4 text-sky-400" />
              </div>
              <div className="text-2xl font-bold text-sky-300 tabular-nums">
                {pendingLeaves.length + pendingCorrections.length}
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5 tabular-nums">
                {pendingLeaves.length} leave workflow(s) · {pendingCorrections.length} attendance correction(s)
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span className="font-semibold uppercase tracking-wider">Shortage Alerts (&lt;75%)</span>
                <ShieldAlert className="w-4 h-4 text-rose-400" />
              </div>
              <div className="text-2xl font-bold text-rose-300 tabular-nums">{shortageStudents.length}</div>
              <p className="text-[11px] text-slate-400 mt-1.5">
                {shortageStudents.length > 0 ? 'Immediate condonation watch flagged' : 'All tracked cohorts above 75%'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Notification Center */}
            <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-slate-900/75 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className="w-4 h-4 text-amber-400" />
                  <h3 className="text-sm font-bold text-white">Role Notification Feed</h3>
                  {unreadCount > 0 && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-[10px] font-bold text-amber-200 tabular-nums">
                      {unreadCount} unread
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      'read-notifs',
                      async () => {
                        await markFacultyOsNotificationsRead(institutionId, environment);
                      },
                      'Marked all FacultyOS alerts as read.'
                    )
                  }
                  className="text-xs font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                >
                  Mark all read
                </button>
              </div>
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {workspace.notifications.slice(0, 8).map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-lg border p-3 ${
                      n.read ? 'border-slate-800 bg-slate-950/40' : 'border-amber-500/35 bg-amber-500/5'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold text-white">{n.title}</span>
                      <span className="px-1.5 py-0.5 rounded border border-slate-700 bg-slate-800 text-[10px] font-mono text-slate-300">
                        {n.category}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{n.message}</p>
                    <p className="text-[10px] text-slate-500 mt-1 tabular-nums">
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Department Activity Timeline */}
            <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-slate-900/75 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-sky-400" />
                  <h3 className="text-sm font-bold text-white">Department Activity Timeline</h3>
                </div>
                <span className="text-[11px] text-slate-400">Audit-synced chronological stream</span>
              </div>
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {workspace.timeline.slice(0, 10).map((ev) => (
                  <div key={ev.id} className="rounded-lg border border-slate-800 bg-slate-950/50 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-100">
                        {ev.actorName}{' '}
                        <span className="text-[10px] font-mono text-slate-400">({ev.actorRole})</span>
                      </span>
                      <span className="text-[10px] font-mono text-sky-300">
                        {deptNameMap.get(ev.departmentId)?.code || 'CAMPUS'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-1">{ev.summary}</p>
                    <p className="text-[10px] text-slate-500 mt-1 tabular-nums">
                      {ev.eventType} · {new Date(ev.timestamp).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Shortage Risk Cohorts */}
          {shortageStudents.length > 0 && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/5 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400" />
                <h3 className="text-sm font-bold text-rose-200">Shortage Risk Watchlist (&lt;75% Attendance)</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {shortageStudents.map((st) => (
                  <div key={st.studentId} className="rounded-lg border border-rose-500/25 bg-slate-950/60 p-3 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-white">{st.studentName}</p>
                      <p className="text-[11px] font-mono text-slate-400">
                        {st.registerNumber} · {deptNameMap.get(st.departmentId)?.code} · {st.semester}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="px-2 py-1 rounded border border-rose-500/40 bg-rose-500/20 text-xs font-bold text-rose-200 tabular-nums">
                        {st.attendancePercent}%
                      </span>
                      <p className="text-[10px] text-slate-400 mt-1 tabular-nums">
                        {st.presentSessions + st.lateSessions}/{st.totalSessions} sessions
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: DEPARTMENTS, TIMETABLES & TEACHING WORKLOAD                */}
      {/* ================================================================= */}
      {activeSubTab === 'departments' && (
        <div className="space-y-6">
          {/* Department Governance Header & Create */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">Academic Departments &amp; Campus Units</h3>
              <p className="text-xs text-slate-400">
                Assign HODs, broadcast department announcements, and coordinate multi-campus rooms.
              </p>
            </div>
            {isHodOrAdmin && (
              <button
                type="button"
                onClick={() => setShowNewDeptForm((v) => !v)}
                className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {showNewDeptForm ? 'Close Form' : 'New Department'}
              </button>
            )}
          </div>

          {showNewDeptForm && isHodOrAdmin && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(
                  'create-dept',
                  async () => {
                    await createFacultyOsDepartment(institutionId, environment, deptForm);
                    setDeptForm({ code: '', name: '', campusName: 'Main Campus', programmesText: 'B.Tech / Core Degree' });
                    setShowNewDeptForm(false);
                  },
                  'Department registered in institutional topology.'
                );
              }}
              className="rounded-xl border border-amber-500/35 bg-slate-900/90 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Dept Code</label>
                <input
                  required
                  value={deptForm.code}
                  onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })}
                  placeholder="e.g. ECE"
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Department Name</label>
                <input
                  required
                  value={deptForm.name}
                  onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                  placeholder="Electronics & Robotics"
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">Campus / Wing</label>
                <input
                  value={deptForm.campusName}
                  onChange={(e) => setDeptForm({ ...deptForm, campusName: e.target.value })}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={busyAction === 'create-dept'}
                  className="w-full rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 py-2 px-4 text-xs font-bold cursor-pointer"
                >
                  Save Department
                </button>
              </div>
            </form>
          )}

          {/* Department Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {workspace.departments.map((dept) => {
              const deptFacultyCount = workspace.faculty.filter(
                (f) => f.primaryDepartmentId === dept.id && f.employmentStatus === 'ACTIVE'
              ).length;
              return (
                <div key={dept.id} className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-mono font-bold text-amber-300">
                        {dept.code} · {dept.campusName}
                      </span>
                      <h4 className="text-sm font-bold text-white mt-1.5">{dept.name}</h4>
                    </div>
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${getBadgeTone(dept.status)}`}>
                      {dept.status}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-slate-950/60 border border-slate-800/80 rounded-lg p-2.5">
                    <div>
                      <span className="text-[10px] text-slate-400 block">HOD / Lead</span>
                      <span className="font-semibold text-slate-200">{dept.hodName || 'Unassigned'}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block">Active Faculty / Rooms</span>
                      <span className="font-semibold text-slate-200 tabular-nums">
                        {deptFacultyCount} Faculty · {dept.classroomsCount} Rooms
                      </span>
                    </div>
                  </div>

                  {dept.announcements.length > 0 && (
                    <div className="text-xs text-slate-300 bg-slate-950/50 border border-slate-800 rounded-lg p-2.5">
                      <span className="text-[10px] uppercase font-bold text-sky-400 block mb-0.5">Latest Notice</span>
                      {dept.announcements[0]}
                    </div>
                  )}

                  {isHodOrAdmin && (
                    <div className="flex items-center gap-2 pt-1">
                      <input
                        value={deptAnnouncementInputs[dept.id] || ''}
                        onChange={(e) =>
                          setDeptAnnouncementInputs({ ...deptAnnouncementInputs, [dept.id]: e.target.value })
                        }
                        placeholder="Broadcast dept announcement..."
                        className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const txt = (deptAnnouncementInputs[dept.id] || '').trim();
                          if (!txt) return;
                          runAction(
                            `ann-${dept.id}`,
                            async () => {
                              await updateFacultyOsDepartment(institutionId, environment, dept.id, {
                                newAnnouncement: txt,
                              });
                              setDeptAnnouncementInputs({ ...deptAnnouncementInputs, [dept.id]: '' });
                            },
                            `Broadcast published for ${dept.code}.`
                          );
                        }}
                        className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/35 text-xs font-semibold text-sky-200 cursor-pointer"
                      >
                        Post
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Timetable Scheduler & Conflict Prevention */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-white">
                  Weekly Timetable Engine (Automatic Faculty &amp; Room Conflict Blocking)
                </h3>
                <p className="text-xs text-slate-400">
                  Manage scheduled classes, assign substitute faculty, or cancel periods cleanly.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={selectedDeptFilter}
                  onChange={(e) => setSelectedDeptFilter(e.target.value)}
                  className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-slate-200"
                >
                  <option value="ALL">All Departments</option>
                  {workspace.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
                {isHodOrAdmin && (
                  <button
                    type="button"
                    onClick={() => setShowNewPeriodForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Schedule Class Slot
                  </button>
                )}
              </div>
            </div>

            {showNewPeriodForm && isHodOrAdmin && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runAction(
                    'add-period',
                    async () => {
                      await createFacultyOsTimetablePeriod(institutionId, environment, periodForm);
                      setShowNewPeriodForm(false);
                    },
                    'Timetable slot scheduled with conflict verification.'
                  );
                }}
                className="rounded-lg border border-amber-500/35 bg-slate-950/70 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
              >
                <select
                  value={periodForm.departmentId}
                  onChange={(e) => setPeriodForm({ ...periodForm, departmentId: e.target.value })}
                  className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  {workspace.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
                <select
                  value={periodForm.facultyId}
                  onChange={(e) => setPeriodForm({ ...periodForm, facultyId: e.target.value })}
                  className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  {workspace.faculty
                    .filter((f) => f.employmentStatus === 'ACTIVE')
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.employeeId})
                      </option>
                    ))}
                </select>
                <select
                  value={periodForm.classroomId}
                  onChange={(e) => setPeriodForm({ ...periodForm, classroomId: e.target.value })}
                  className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  {workspace.classrooms.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.roomCode} · {c.roomName}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <select
                    value={periodForm.dayOfWeek}
                    onChange={(e) => setPeriodForm({ ...periodForm, dayOfWeek: e.target.value as DayOfWeekCode })}
                    className="w-1/2 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-2 text-xs text-white"
                  >
                    {DAYS_OF_WEEK.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={periodForm.periodNumber}
                    onChange={(e) => setPeriodForm({ ...periodForm, periodNumber: Number(e.target.value) })}
                    className="w-1/2 rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-2 text-xs text-white tabular-nums"
                  />
                </div>
                <input
                  required
                  value={periodForm.subjectCode}
                  onChange={(e) => setPeriodForm({ ...periodForm, subjectCode: e.target.value })}
                  placeholder="Subject Code"
                  className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                />
                <input
                  required
                  value={periodForm.subjectName}
                  onChange={(e) => setPeriodForm({ ...periodForm, subjectName: e.target.value })}
                  placeholder="Subject Title"
                  className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                />
                <input
                  value={periodForm.semester}
                  onChange={(e) => setPeriodForm({ ...periodForm, semester: e.target.value })}
                  placeholder="Semester"
                  className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={busyAction === 'add-period'}
                  className="rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs py-2 px-4 cursor-pointer"
                >
                  Check Conflict &amp; Add Slot
                </button>
              </form>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 px-3">Day / Period</th>
                    <th className="py-2.5 px-3">Department · Cohort</th>
                    <th className="py-2.5 px-3">Subject</th>
                    <th className="py-2.5 px-3">Faculty / Substitute</th>
                    <th className="py-2.5 px-3">Classroom</th>
                    <th className="py-2.5 px-3">Status</th>
                    {isHodOrAdmin && <th className="py-2.5 px-3 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {filteredTimetable.map((p: TimetablePeriod) => (
                    <tr key={p.id} className="hover:bg-slate-800/30">
                      <td className="py-3 px-3 font-mono font-semibold text-slate-200 tabular-nums">
                        {p.dayOfWeek} · P{p.periodNumber}
                        <div className="text-[10px] text-slate-400">
                          {p.startTime}–{p.endTime}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-300">
                        <span className="font-semibold text-white">
                          {deptNameMap.get(p.departmentId)?.code}
                        </span>{' '}
                        · {p.semester} Sec {p.sectionName}
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-mono text-amber-300 font-semibold">{p.subjectCode}</span>
                        <div className="text-slate-200">{p.subjectName}</div>
                      </td>
                      <td className="py-3 px-3 text-slate-200">
                        <div>{facultyNameMap.get(p.facultyId) || p.facultyId}</div>
                        {p.periodStatus === 'SUBSTITUTED' && p.substituteFacultyId && (
                          <div className="text-[11px] text-sky-300 font-semibold">
                            Sub: {facultyNameMap.get(p.substituteFacultyId)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-300">{roomMap.get(p.classroomId) || p.classroomId}</td>
                      <td className="py-3 px-3">
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${getBadgeTone(p.periodStatus)}`}>
                          {p.periodStatus}
                        </span>
                      </td>
                      {isHodOrAdmin && (
                        <td className="py-3 px-3 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSubstituteTargetPeriodId(p.id);
                              setSubstituteFacultyId(
                                workspace.faculty.find((f) => f.id !== p.facultyId && f.employmentStatus === 'ACTIVE')?.id || ''
                              );
                            }}
                            className="px-2 py-1 rounded bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-[11px] font-semibold text-sky-200 cursor-pointer"
                          >
                            Substitute
                          </button>
                          {p.periodStatus !== 'CANCELLED' && (
                            <button
                              type="button"
                              onClick={() =>
                                runAction(
                                  `cancel-${p.id}`,
                                  async () => {
                                    await updateFacultyOsTimetablePeriod(institutionId, environment, p.id, {
                                      periodStatus: 'CANCELLED',
                                    });
                                  },
                                  `Marked ${p.subjectCode} (${p.dayOfWeek} P${p.periodNumber}) as CANCELLED.`
                                )
                              }
                              className="px-2 py-1 rounded bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-[11px] font-semibold text-rose-200 cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {substituteTargetPeriodId && (
              <div className="rounded-lg border border-sky-500/40 bg-slate-950/90 p-3 flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold text-sky-200">Assign Substitute Faculty:</span>
                <select
                  value={substituteFacultyId}
                  onChange={(e) => setSubstituteFacultyId(e.target.value)}
                  className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                >
                  {workspace.faculty
                    .filter((f) => f.employmentStatus === 'ACTIVE')
                    .map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.employeeId})
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    runAction(
                      'sub-assign',
                      async () => {
                        await updateFacultyOsTimetablePeriod(institutionId, environment, substituteTargetPeriodId, {
                          periodStatus: 'SUBSTITUTED',
                          substituteFacultyId,
                        });
                        setSubstituteTargetPeriodId(null);
                      },
                      'Substitute faculty assigned and verified without double-booking.'
                    )
                  }
                  className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  Confirm Substitution
                </button>
                <button
                  type="button"
                  onClick={() => setSubstituteTargetPeriodId(null)}
                  className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>

          {/* Faculty Teaching Workload Calculation Matrix */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Faculty Workload &amp; Teaching-Hour Distribution</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {workspace.workloads.map((w) => (
                <div key={w.facultyId} className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-white">{w.facultyName}</p>
                      <p className="text-[10px] font-mono text-slate-400">
                        {w.employeeId} · {w.departmentCode}
                      </p>
                    </div>
                    <span className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${getBadgeTone(w.loadBand)}`}>
                      {w.loadBand}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="text-slate-400">
                      Assigned: <strong className="text-white">{w.assignedHours}h</strong> / {w.targetHours}h
                    </span>
                    <span className="font-bold text-amber-300">{w.utilizationPercent}%</span>
                  </div>
                  <svg
                    className="h-1.5 w-full rounded bg-slate-800 overflow-hidden"
                    viewBox="0 0 100 6"
                    preserveAspectRatio="none"
                    aria-label={`Workload ${w.utilizationPercent}%`}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={Math.min(100, Math.max(0, w.utilizationPercent))}
                      height={6}
                      fill={
                        w.utilizationPercent > 110
                          ? '#f43f5e'
                          : w.utilizationPercent < 60
                          ? '#fbbf24'
                          : '#10b981'
                      }
                    />
                  </svg>
                  <p className="text-[10px] text-slate-400 tabular-nums">
                    {w.subjectsCount} subject(s) · {w.substitutedHours} substitution slot(s)
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: FACULTY & NON-TEACHING STAFF DIRECTORY + QR ID CARDS       */}
      {/* ================================================================= */}
      {activeSubTab === 'directory' && (
        <div className="space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDirectoryView('FACULTY')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  directoryView === 'FACULTY'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-900 border border-slate-800 text-slate-300'
                }`}
              >
                Teaching Faculty ({workspace.faculty.length})
              </button>
              <button
                type="button"
                onClick={() => setDirectoryView('STAFF')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  directoryView === 'STAFF'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-900 border border-slate-800 text-slate-300'
                }`}
              >
                Non-Teaching Staff ({workspace.staff.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  value={directorySearch}
                  onChange={(e) => setDirectorySearch(e.target.value)}
                  placeholder="Search ID, name, specialisation..."
                  className="rounded-lg bg-slate-950 border border-slate-700 pl-8 pr-3 py-2 text-xs text-white w-56"
                />
              </div>
              <select
                value={directoryDeptFilter}
                onChange={(e) => setDirectoryDeptFilter(e.target.value)}
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-slate-200"
              >
                <option value="ALL">All Departments</option>
                {workspace.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code}
                  </option>
                ))}
              </select>
              {isHodOrAdmin && (
                <button
                  type="button"
                  onClick={() => setShowAddMemberForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Register {directoryView === 'FACULTY' ? 'Faculty' : 'Staff'}
                </button>
              )}
            </div>
          </div>

          {/* Registration Form */}
          {showAddMemberForm && isHodOrAdmin && directoryView === 'FACULTY' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(
                  'add-faculty',
                  async () => {
                    await createFacultyOsMember(institutionId, environment, newFacultyForm);
                    setNewFacultyForm({
                      ...newFacultyForm,
                      name: '',
                      email: '',
                    });
                    setShowAddMemberForm(false);
                  },
                  'New faculty profile registered with unique Employee ID & personal QR badge.'
                );
              }}
              className="rounded-xl border border-amber-500/35 bg-slate-900/90 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <input
                required
                value={newFacultyForm.name}
                onChange={(e) => setNewFacultyForm({ ...newFacultyForm, name: e.target.value })}
                placeholder="Full Name (e.g. Dr. Priya Menon)"
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <input
                required
                type="email"
                value={newFacultyForm.email}
                onChange={(e) => setNewFacultyForm({ ...newFacultyForm, email: e.target.value })}
                placeholder="Institutional Email"
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <input
                value={newFacultyForm.designation}
                onChange={(e) => setNewFacultyForm({ ...newFacultyForm, designation: e.target.value })}
                placeholder="Designation"
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <select
                value={newFacultyForm.primaryDepartmentId}
                onChange={(e) => setNewFacultyForm({ ...newFacultyForm, primaryDepartmentId: e.target.value })}
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                {workspace.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
              <input
                value={newFacultyForm.qualification}
                onChange={(e) => setNewFacultyForm({ ...newFacultyForm, qualification: e.target.value })}
                placeholder="Qualifications"
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <input
                value={newFacultyForm.specialisation}
                onChange={(e) => setNewFacultyForm({ ...newFacultyForm, specialisation: e.target.value })}
                placeholder="Specialisation"
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <input
                value={newFacultyForm.subjectsText}
                onChange={(e) => setNewFacultyForm({ ...newFacultyForm, subjectsText: e.target.value })}
                placeholder="Subjects (comma separated)"
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <button
                type="submit"
                disabled={busyAction === 'add-faculty'}
                className="rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs py-2 px-4 cursor-pointer"
              >
                Create Faculty Profile &amp; QR ID
              </button>
            </form>
          )}

          {showAddMemberForm && isHodOrAdmin && directoryView === 'STAFF' && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(
                  'add-staff',
                  async () => {
                    await createFacultyOsStaff(institutionId, environment, newStaffForm);
                    setNewStaffForm({ ...newStaffForm, name: '', email: '' });
                    setShowAddMemberForm(false);
                  },
                  'Non-teaching staff profile registered with shift & QR ID.'
                );
              }}
              className="rounded-xl border border-amber-500/35 bg-slate-900/90 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <input
                required
                value={newStaffForm.name}
                onChange={(e) => setNewStaffForm({ ...newStaffForm, name: e.target.value })}
                placeholder="Staff Name"
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <input
                required
                type="email"
                value={newStaffForm.email}
                onChange={(e) => setNewStaffForm({ ...newStaffForm, email: e.target.value })}
                placeholder="Institutional Email"
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <input
                value={newStaffForm.designation}
                onChange={(e) => setNewStaffForm({ ...newStaffForm, designation: e.target.value })}
                placeholder="Role / Designation"
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <select
                value={newStaffForm.departmentId}
                onChange={(e) => setNewStaffForm({ ...newStaffForm, departmentId: e.target.value })}
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                {workspace.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
              <input
                value={newStaffForm.shiftName}
                onChange={(e) => setNewStaffForm({ ...newStaffForm, shiftName: e.target.value })}
                placeholder="Shift Name"
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <input
                value={newStaffForm.shiftStart}
                onChange={(e) => setNewStaffForm({ ...newStaffForm, shiftStart: e.target.value })}
                placeholder="Shift Start (09:00)"
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white tabular-nums"
              />
              <input
                value={newStaffForm.shiftEnd}
                onChange={(e) => setNewStaffForm({ ...newStaffForm, shiftEnd: e.target.value })}
                placeholder="Shift End (17:30)"
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white tabular-nums"
              />
              <button
                type="submit"
                disabled={busyAction === 'add-staff'}
                className="rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs py-2 px-4 cursor-pointer"
              >
                Register Staff &amp; Generate QR
              </button>
            </form>
          )}

          {/* Transfer Modal Row */}
          {transferTarget && (
            <div className="rounded-xl border border-sky-500/40 bg-slate-950/90 p-4 flex flex-wrap items-center gap-3">
              <span className="text-xs font-semibold text-sky-200">
                Transfer Department (Historical Attendance &amp; Academic Records Preserved):
              </span>
              <select
                value={transferTarget.targetDeptId}
                onChange={(e) => setTransferTarget({ ...transferTarget, targetDeptId: e.target.value })}
                className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
              >
                {workspace.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  runAction(
                    'transfer-fac',
                    async () => {
                      await updateFacultyOsMember(institutionId, environment, transferTarget.facultyId, {
                        primaryDepartmentId: transferTarget.targetDeptId,
                      });
                      setTransferTarget(null);
                    },
                    'Faculty transferred safely with historical records intact.'
                  )
                }
                className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Execute Transfer
              </button>
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Faculty Cards / Table */}
          {directoryView === 'FACULTY' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredFaculty.map((f) => {
                const dept = deptNameMap.get(f.primaryDepartmentId);
                return (
                  <div key={f.id} className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-amber-300">{f.employeeId}</span>
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${getBadgeTone(f.employmentStatus)}`}>
                            {f.employmentStatus}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-white mt-1">{f.name}</h4>
                        <p className="text-xs text-slate-300">
                          {f.designation} · {dept?.code || 'GEN'} ({f.campusName})
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setIdCardModal({ kind: 'FACULTY', item: f, deptName: dept?.name || 'Academic Department' })
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-amber-300 cursor-pointer shrink-0"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        Digital QR ID
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-300 bg-slate-950/60 border border-slate-800 rounded-lg p-2.5">
                      <div>
                        <span className="text-slate-500 block">Qualification &amp; Exp</span>
                        <span className="tabular-nums">{f.qualification} ({f.experienceYears} yrs)</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Specialisation</span>
                        <span className="truncate block">{f.specialisation}</span>
                      </div>
                    </div>

                    {isHodOrAdmin && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setTransferTarget({ facultyId: f.id, targetDeptId: f.primaryDepartmentId })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 text-[11px] font-semibold text-sky-200 cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3 h-3" />
                          Transfer Dept
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              `toggle-${f.id}`,
                              async () => {
                                await updateFacultyOsMember(institutionId, environment, f.id, {
                                  employmentStatus: f.employmentStatus === 'DEACTIVATED' ? 'ACTIVE' : 'DEACTIVATED',
                                });
                              },
                              f.employmentStatus === 'DEACTIVATED'
                                ? `${f.name} reactivated.`
                                : `${f.name} deactivated (historical attendance & academic records preserved).`
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer"
                        >
                          <UserMinus className="w-3 h-3" />
                          {f.employmentStatus === 'DEACTIVATED' ? 'Reactivate' : 'Deactivate (Keep History)'}
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredStaff.map((s) => {
                const dept = deptNameMap.get(s.departmentId);
                return (
                  <div key={s.id} className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-amber-300">{s.employeeId}</span>
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${getBadgeTone(s.employmentStatus)}`}>
                            {s.employmentStatus}
                          </span>
                        </div>
                        <h4 className="text-sm font-bold text-white mt-1">{s.name}</h4>
                        <p className="text-xs text-slate-300">
                          {s.designation} · {dept?.code || 'ADMIN'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setIdCardModal({ kind: 'STAFF', item: s, deptName: dept?.name || 'Operations' })
                        }
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-amber-300 cursor-pointer shrink-0"
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        Staff QR ID
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-300 bg-slate-950/60 border border-slate-800 rounded-lg p-2.5 tabular-nums">
                      <span>Shift: {s.shiftName}</span>
                      <span className="font-mono">
                        {s.shiftStart} – {s.shiftEnd}
                      </span>
                    </div>
                    {isHodOrAdmin && (
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            `stf-toggle-${s.id}`,
                            async () => {
                              await updateFacultyOsStaff(institutionId, environment, s.id, {
                                employmentStatus: s.employmentStatus === 'DEACTIVATED' ? 'ACTIVE' : 'DEACTIVATED',
                              });
                            },
                            `Updated staff status for ${s.name}.`
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer"
                      >
                        {s.employmentStatus === 'DEACTIVATED' ? 'Reactivate' : 'Deactivate (Preserve Logs)'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: 3-WORKFLOW QR ATTENDANCE ENGINE                            */}
      {/* ================================================================= */}
      {activeSubTab === 'qr-attendance' && (
        <div className="space-y-5">
          {/* Workflow Selector */}
          <div className="flex flex-wrap items-center gap-2">
            {isTeachingRole && (
              <button
                type="button"
                onClick={() => setQrWorkflowTab('CLASSROOM')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  qrWorkflowTab === 'CLASSROOM'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-900 border border-slate-800 text-slate-300'
                }`}
              >
                Workflow A · Classroom QR Session &amp; Monitor
              </button>
            )}
            <button
              type="button"
              onClick={() => setQrWorkflowTab('STUDENT_SCAN')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                qrWorkflowTab === 'STUDENT_SCAN'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-900 border border-slate-800 text-slate-300'
              }`}
            >
              Student Mobile QR Scanner &amp; Digital ID
            </button>
            {!isStudentRole && (
              <button
                type="button"
                onClick={() => setQrWorkflowTab('SELF_CHECKIN')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                  qrWorkflowTab === 'SELF_CHECKIN'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-slate-900 border border-slate-800 text-slate-300'
                }`}
              >
                Workflow B &amp; C · Faculty &amp; Staff Check-In/Out
              </button>
            )}
          </div>

          {/* WORKFLOW A: FACULTY CLASSROOM QR MONITOR */}
          {qrWorkflowTab === 'CLASSROOM' && isTeachingRole && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-white">Classroom Rotating QR Sessions</h3>
                  <p className="text-xs text-slate-400">
                    HMAC-signed short-lived QR codes with replay prevention, manual fallback &amp; immutable corrections.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNewSessionForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Launch Live QR Session
                </button>
              </div>

              {showNewSessionForm && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(
                      'open-session',
                      async () => {
                        const ses = await createQrAttendanceSession(institutionId, environment, sessionForm);
                        setProjectorSessionId(ses.id);
                        setSelectedSessionId(ses.id);
                        setShowNewSessionForm(false);
                      },
                      'Live rotating QR attendance session opened.'
                    );
                  }}
                  className="rounded-xl border border-amber-500/35 bg-slate-900/90 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
                >
                  <select
                    value={sessionForm.departmentId}
                    onChange={(e) => setSessionForm({ ...sessionForm, departmentId: e.target.value })}
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  >
                    {workspace.departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={sessionForm.facultyId}
                    onChange={(e) => setSessionForm({ ...sessionForm, facultyId: e.target.value })}
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  >
                    {workspace.faculty
                      .filter((f) => f.employmentStatus === 'ACTIVE')
                      .map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                  </select>
                  <input
                    required
                    value={sessionForm.subjectCode}
                    onChange={(e) => setSessionForm({ ...sessionForm, subjectCode: e.target.value })}
                    placeholder="Subject Code"
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                  <input
                    required
                    value={sessionForm.subjectName}
                    onChange={(e) => setSessionForm({ ...sessionForm, subjectName: e.target.value })}
                    placeholder="Subject Name"
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={sessionForm.semester}
                    onChange={(e) => setSessionForm({ ...sessionForm, semester: e.target.value })}
                    placeholder="Semester"
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={sessionForm.periodLabel}
                    onChange={(e) => setSessionForm({ ...sessionForm, periodLabel: e.target.value })}
                    placeholder="Period Label"
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={sessionForm.locationNote}
                    onChange={(e) => setSessionForm({ ...sessionForm, locationNote: e.target.value })}
                    placeholder="Room / Location Note"
                    className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={busyAction === 'open-session'}
                    className="rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs py-2 px-4 cursor-pointer"
                  >
                    Generate Rotating QR Screen
                  </button>
                </form>
              )}

              {/* Live Projected QR Display */}
              {projectedSession && projectedSession.activeQrToken && (
                <div
                  className={
                    isFullscreenProjector
                      ? 'fixed inset-0 z-50 bg-slate-950 p-6 md:p-10 flex flex-col justify-between overflow-y-auto'
                      : 'rounded-xl border border-emerald-500/40 bg-slate-900/90 p-6'
                  }
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-[10px] font-bold text-emerald-200 uppercase">
                          LIVE QR ACTIVE
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-mono text-amber-300 tabular-nums">
                          Refreshes in {qrCountdownSec}s
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-mono text-slate-300">
                          Nonce: {projectedSession.activeQrToken.nonce}
                        </span>
                      </div>
                      <h4 className="text-lg font-bold text-white">
                        {projectedSession.subjectCode} · {projectedSession.subjectName}
                      </h4>
                      <p className="text-xs text-slate-300">
                        {projectedSession.facultyName} · {projectedSession.semester} Sec {projectedSession.sectionName} ·{' '}
                        {projectedSession.periodLabel}
                      </p>
                      {projectedSession.locationNote && (
                        <p className="text-xs text-slate-400">Location: {projectedSession.locationNote}</p>
                      )}
                      <div className="pt-2 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              'rotate-qr',
                              async () => {
                                await rotateQrAttendanceSessionToken(institutionId, environment, projectedSession.id);
                              },
                              'Generated fresh rotating QR signature.'
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Rotate Token Now
                        </button>
                        <button
                          type="button"
                          onClick={() => setIsFullscreenProjector((v) => !v)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-xs font-semibold text-sky-200 cursor-pointer"
                        >
                          {isFullscreenProjector ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                          {isFullscreenProjector ? 'Exit Fullscreen' : 'Classroom Fullscreen'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              'close-session',
                              async () => {
                                await closeQrAttendanceSession(institutionId, environment, projectedSession.id, true);
                                setIsFullscreenProjector(false);
                              },
                              'Attendance session closed and unmarked cohort records finalized as ABSENT.'
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-xs font-semibold text-rose-200 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Close Session &amp; Finalize Roll
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col items-center gap-2 shrink-0">
                      <DeterministicQrMatrix
                        value={projectedSession.activeQrToken.tokenString}
                        sizePx={isFullscreenProjector ? 240 : 168}
                        label={`${projectedSession.subjectCode} · ${projectedSession.activeQrToken.nonce}`}
                      />
                      <code className="text-[10px] font-mono text-slate-400 max-w-[230px] truncate">
                        {projectedSession.activeQrToken.tokenString}
                      </code>
                    </div>
                  </div>
                </div>
              )}

              {/* Session Selector + Manual Roll Fallback */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-5 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-white">Inspect Session Roll:</span>
                    <select
                      value={selectedSession?.id || ''}
                      onChange={(e) => {
                        setSelectedSessionId(e.target.value);
                        const match = workspace.sessions.find((s) => s.id === e.target.value);
                        if (match?.status === 'OPEN') setProjectorSessionId(match.id);
                      }}
                      className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                    >
                      {workspace.sessions.map((s) => (
                        <option key={s.id} value={s.id}>
                          [{s.status}] {s.subjectCode} · {s.sessionDate} ({s.periodLabel})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Controlled Manual Marking Fallback */}
                  {selectedSession && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold text-slate-400">Manual Fallback:</span>
                      <select
                        value={manualStudentId}
                        onChange={(e) => setManualStudentId(e.target.value)}
                        className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                      >
                        {workspace.students.map((st) => (
                          <option key={st.id} value={st.id}>
                            {st.registerNumber} — {st.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={manualStatus}
                        onChange={(e) => setManualStatus(e.target.value as AttendanceMarkStatus)}
                        className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
                      >
                        <option value="PRESENT">PRESENT</option>
                        <option value="LATE">LATE</option>
                        <option value="ON_DUTY">ON_DUTY</option>
                        <option value="ABSENT">ABSENT</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          runAction(
                            'manual-att',
                            async () => {
                              await markManualStudentAttendance(institutionId, environment, {
                                sessionId: selectedSession.id,
                                studentId: manualStudentId,
                                status: manualStatus,
                                reason: 'Manual faculty roll verification',
                              });
                            },
                            'Student roll updated with audit record.'
                          )
                        }
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
                      >
                        Mark Student
                      </button>
                    </div>
                  )}
                </div>

                {/* Attendance Roll Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
                        <th className="py-2 px-3">Register No</th>
                        <th className="py-2 px-3">Student Name</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Verification Method</th>
                        <th className="py-2 px-3">Original Record</th>
                        <th className="py-2 px-3 text-right">Audit Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {sessionAttendanceList.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2.5 px-3 font-mono text-slate-200">{r.registerNumber}</td>
                          <td className="py-2.5 px-3 font-semibold text-white">{r.studentName}</td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${getBadgeTone(r.status)}`}>
                              {r.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-300">
                            {r.verificationMethod}
                            <div className="text-[10px] text-slate-500 tabular-nums">
                              {new Date(r.markedAt).toLocaleTimeString()}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-slate-400">
                            {r.correctionCount > 0 && r.latestOriginalStatus
                              ? `Preserved original: ${r.latestOriginalStatus} (${r.correctionCount} edit)`
                              : 'Unaltered original'}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setCorrectionModalRecordId(r.id);
                                setCorrectionStatus('PRESENT');
                                setCorrectionReason('');
                              }}
                              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer"
                            >
                              Request Correction
                            </button>
                          </td>
                        </tr>
                      ))}
                      {sessionAttendanceList.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-6 text-center text-slate-400">
                            No students scanned yet for this session. Display the QR code or mark manually.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Immutable Attendance Correction Audit Ledger */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-white">Immutable Attendance Correction Audit Trail</h4>
                    <p className="text-xs text-slate-400">
                      Original attendance marks are never silently overwritten; every edit requires reason &amp; HOD/Admin sign-off.
                    </p>
                  </div>
                </div>
                <div className="space-y-2.5">
                  {workspace.corrections.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-white">{c.studentName}</span>
                          <span className="font-mono text-slate-400">({c.registerNumber})</span>
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] font-mono text-slate-200">
                            {c.originalStatus} → {c.correctedStatus}
                          </span>
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${getBadgeTone(c.correctionStatus)}`}>
                            {c.correctionStatus}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300">Reason: {c.reason}</p>
                        <p className="text-[10px] text-slate-500">
                          Requested by {c.requestedBy} ({c.requestedByRole})
                          {c.reviewedBy ? ` · Reviewed by ${c.reviewedBy}` : ''}
                        </p>
                      </div>
                      {c.correctionStatus === 'PENDING' && isHodOrAdmin && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                `cor-app-${c.id}`,
                                async () => {
                                  await reviewAttendanceCorrection(institutionId, environment, c.id, 'APPROVED');
                                },
                                `Approved immutable correction for ${c.studentName}.`
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                `cor-rej-${c.id}`,
                                async () => {
                                  await reviewAttendanceCorrection(institutionId, environment, c.id, 'REJECTED');
                                },
                                `Rejected correction request for ${c.studentName}.`
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/35 text-rose-200 text-xs font-bold cursor-pointer"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* STUDENT MOBILE QR SCANNER & PERSONAL DIGITAL ID */}
          {qrWorkflowTab === 'STUDENT_SCAN' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Scanner & Instant Active Session Verify */}
              <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-slate-900/75 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white">Student Classroom QR Attendance Scanner</h3>
                    <p className="text-xs text-slate-400">
                      Scan the rotating classroom QR code or paste/select an active session token.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => (cameraActive ? stopCameraScanner() : startCameraScanner())}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/35 text-xs font-bold text-sky-200 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {cameraActive ? 'Stop Camera' : 'Open Camera Scanner'}
                  </button>
                </div>

                {cameraActive && (
                  <div className="rounded-lg overflow-hidden border border-sky-500/40 bg-black">
                    <video ref={videoRef} autoPlay playsInline muted className="w-full max-h-56 object-cover" />
                  </div>
                )}
                {cameraMessage && (
                  <p className="text-xs text-sky-300 bg-sky-500/10 border border-sky-500/30 rounded-lg px-3 py-2">
                    {cameraMessage}
                  </p>
                )}

                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                      Student Identity (Digital Scholar Profile)
                    </label>
                    <select
                      value={scanStudentId}
                      onChange={(e) => setScanStudentId(e.target.value)}
                      className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                    >
                      {workspace.students.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.registerNumber} — {st.name} ({st.semester})
                        </option>
                      ))}
                    </select>
                  </div>

                  {openSessions.length > 0 && (
                    <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/5 p-3 space-y-2">
                      <span className="text-[11px] font-bold text-emerald-300 uppercase">
                        Active Campus Classroom Sessions Detected
                      </span>
                      {openSessions.map((os) => (
                        <div
                          key={os.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-950/70 border border-slate-800 rounded-lg p-2.5"
                        >
                          <div>
                            <p className="text-xs font-bold text-white">
                              {os.subjectCode} · {os.subjectName}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {os.facultyName} · {os.periodLabel}
                            </p>
                          </div>
                          {os.activeQrToken && (
                            <button
                              type="button"
                              onClick={() => {
                                const tok = os.activeQrToken!.tokenString;
                                setScanTokenInput(tok);
                                runAction(
                                  'scan-qr-quick',
                                  async () => {
                                    await scanQrAttendanceToken(institutionId, environment, {
                                      tokenString: tok,
                                      studentId: scanStudentId,
                                    });
                                  },
                                  'Attendance verified via live rotating HMAC QR token.'
                                );
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer shrink-0"
                            >
                              Scan Active Classroom QR
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      value={scanTokenInput}
                      onChange={(e) => setScanTokenInput(e.target.value)}
                      placeholder="Paste or scan SWXQR1... signed QR payload"
                      className="flex-1 rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs font-mono text-white"
                    />
                    <button
                      type="button"
                      disabled={!scanTokenInput.trim() || busyAction === 'scan-qr-manual'}
                      onClick={() =>
                        runAction(
                          'scan-qr-manual',
                          async () => {
                            await scanQrAttendanceToken(institutionId, environment, {
                              tokenString: scanTokenInput,
                              studentId: scanStudentId,
                            });
                          },
                          'QR payload verified & student marked PRESENT.'
                        )
                      }
                      className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 text-xs font-bold cursor-pointer"
                    >
                      Verify &amp; Mark Present
                    </button>
                  </div>
                </div>
              </div>

              {/* Digital Student ID + Personal Attendance Summary */}
              <div className="lg:col-span-5 space-y-4">
                {(() => {
                  const st = workspace.students.find((s) => s.id === scanStudentId) || workspace.students[0];
                  const summary = workspace.studentSummaries.find((sum) => sum.studentId === st?.id);
                  if (!st) return null;
                  return (
                    <>
                      <div className="rounded-xl border border-amber-500/35 bg-slate-900/90 p-5 flex items-center justify-between gap-4">
                        <div className="space-y-1.5">
                          <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-bold text-amber-300">
                            DIGITAL STUDENT ID
                          </span>
                          <h4 className="text-base font-bold text-white">{st.name}</h4>
                          <p className="text-xs font-mono text-slate-300">{st.registerNumber}</p>
                          <p className="text-[11px] text-slate-400">
                            {deptNameMap.get(st.departmentId)?.name} · {st.semester} Sec {st.sectionName}
                          </p>
                          <div className="pt-1">
                            <span
                              className={`px-2 py-0.5 rounded border text-xs font-bold tabular-nums ${getBadgeTone(
                                summary?.shortageRisk ? 'ABSENT' : 'PRESENT'
                              )}`}
                            >
                              Aggregate: {summary?.attendancePercent ?? 100}%
                            </span>
                          </div>
                        </div>
                        <DeterministicQrMatrix value={st.qrIdCode} sizePx={96} label={st.registerNumber} />
                      </div>

                      <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-2.5">
                        <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                          Subject-Wise Attendance &amp; Discrepancy Report
                        </h4>
                        {summary?.subjectBreakdown.map((sb) => (
                          <div key={sb.subjectCode} className="flex items-center justify-between text-xs border-b border-slate-800 pb-2 last:border-none">
                            <div>
                              <span className="font-mono text-amber-300">{sb.subjectCode}</span> · {sb.subjectName}
                            </div>
                            <span className="font-bold tabular-nums text-slate-200">
                              {sb.attended}/{sb.total} ({sb.percent}%)
                            </span>
                          </div>
                        ))}
                        <div className="pt-1 space-y-1.5 max-h-40 overflow-y-auto">
                          {workspace.attendanceRecords
                            .filter((r) => r.studentId === st.id)
                            .slice(0, 5)
                            .map((r) => (
                              <div key={r.id} className="flex items-center justify-between text-[11px] bg-slate-950/60 border border-slate-800 rounded px-2.5 py-1.5">
                                <span className="text-slate-300 tabular-nums">
                                  {r.sessionDate} · {r.subjectCode} ({r.status})
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCorrectionModalRecordId(r.id);
                                    setCorrectionStatus('ON_DUTY');
                                    setCorrectionReason('');
                                  }}
                                  className="text-sky-400 hover:text-sky-300 font-semibold cursor-pointer"
                                >
                                  Dispute / Correct
                                </button>
                              </div>
                            ))}
                        </div>
                      </div>
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          {/* WORKFLOW B & C: FACULTY & NON-TEACHING STAFF QR CHECK-IN/OUT */}
          {qrWorkflowTab === 'SELF_CHECKIN' && !isStudentRole && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Faculty Check-In Card */}
              <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-slate-900/75 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white">Workflow B · Faculty QR Check-In / Out</h3>
                    <p className="text-xs text-slate-400">
                      Tracks daily arrival, late warnings (&gt;09:15), early departures &amp; working duration.
                    </p>
                  </div>
                  <BadgeCheck className="w-5 h-5 text-amber-400" />
                </div>

                <select
                  value={selfFacultyId}
                  onChange={(e) => setSelfFacultyId(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  {workspace.faculty.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.employeeId} — {f.name}
                    </option>
                  ))}
                </select>

                {(() => {
                  const fac = workspace.faculty.find((f) => f.id === selfFacultyId);
                  if (!fac) return null;
                  return (
                    <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-800 bg-slate-950/70 p-3.5">
                      <div className="space-y-2">
                        <div className="text-xs font-bold text-white">{fac.name}</div>
                        <div className="text-[11px] font-mono text-amber-300">{fac.qrBadgeCode}</div>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                'fac-ci',
                                async () => {
                                  await checkInFacultyQr(institutionId, environment, fac.id);
                                },
                                `${fac.name} checked in via Personal QR Badge.`
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
                          >
                            <LogIn className="w-3.5 h-3.5" />
                            QR Check-In
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                'fac-co',
                                async () => {
                                  await checkOutFacultyQr(institutionId, environment, fac.id);
                                },
                                `${fac.name} checked out and working hours calculated.`
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            QR Check-Out
                          </button>
                        </div>
                      </div>
                      <DeterministicQrMatrix value={fac.qrBadgeCode} sizePx={84} label={fac.employeeId} />
                    </div>
                  );
                })()}

                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {workspace.facultyAttendance.slice(0, 6).map((log) => (
                    <div key={log.id} className="rounded-lg border border-slate-800 bg-slate-950/50 p-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-white">{log.facultyName}</span>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {log.attendanceDate} · In:{' '}
                          {log.checkInAt ? new Date(log.checkInAt).toLocaleTimeString() : '—'} · Out:{' '}
                          {log.checkOutAt ? new Date(log.checkOutAt).toLocaleTimeString() : '—'}
                        </div>
                      </div>
                      <div className="text-right">
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${getBadgeTone(log.status)}`}>
                          {log.status}
                        </span>
                        <div className="text-[10px] text-slate-400 mt-1 tabular-nums">
                          {log.workingMinutes > 0 ? `${Math.floor(log.workingMinutes / 60)}h ${log.workingMinutes % 60}m` : 'Active shift'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Non-Teaching Staff Check-In Card */}
              <div className="lg:col-span-6 rounded-xl border border-slate-800 bg-slate-900/75 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-white">Workflow C · Non-Teaching Staff Shift QR Attendance</h3>
                    <p className="text-xs text-slate-400">
                      Tracks shift check-in/out for office superintendents, lab technicians &amp; support staff.
                    </p>
                  </div>
                  <UserCheck className="w-5 h-5 text-sky-400" />
                </div>

                <select
                  value={selfStaffId}
                  onChange={(e) => setSelfStaffId(e.target.value)}
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
                >
                  {workspace.staff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.employeeId} — {s.name} ({s.shiftName})
                    </option>
                  ))}
                </select>

                {(() => {
                  const stf = workspace.staff.find((s) => s.id === selfStaffId);
                  if (!stf) return null;
                  return (
                    <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-800 bg-slate-950/70 p-3.5">
                      <div className="space-y-2">
                        <div className="text-xs font-bold text-white">{stf.name}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {stf.shiftName} ({stf.shiftStart}–{stf.shiftEnd})
                        </div>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                'stf-ci',
                                async () => {
                                  await checkInStaffQr(institutionId, environment, stf.id);
                                },
                                `${stf.name} checked in for ${stf.shiftName}.`
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold cursor-pointer"
                          >
                            <LogIn className="w-3.5 h-3.5" />
                            Staff Check-In
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(
                                'stf-co',
                                async () => {
                                  await checkOutStaffQr(institutionId, environment, stf.id);
                                },
                                `${stf.name} checked out cleanly.`
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-white cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            Staff Check-Out
                          </button>
                        </div>
                      </div>
                      <DeterministicQrMatrix value={stf.qrBadgeCode} sizePx={84} label={stf.employeeId} />
                    </div>
                  );
                })()}

                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {workspace.staffAttendance.slice(0, 6).map((log) => (
                    <div key={log.id} className="rounded-lg border border-slate-800 bg-slate-950/50 p-2.5 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-white">{log.staffName}</span>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {log.attendanceDate} · {log.shiftName} · In:{' '}
                          {log.checkInAt ? new Date(log.checkInAt).toLocaleTimeString() : '—'}
                        </div>
                      </div>
                      <div className="text-right">
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${getBadgeTone(log.status)}`}>
                          {log.status}
                        </span>
                        <div className="text-[10px] text-slate-400 mt-1 tabular-nums">
                          {log.workingMinutes > 0 ? `${Math.floor(log.workingMinutes / 60)}h ${log.workingMinutes % 60}m` : 'On shift'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: LEAVE MANAGEMENT & MULTI-STEP APPROVAL CHAIN               */}
      {/* ================================================================= */}
      {activeSubTab === 'leaves' && !isStudentRole && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-white">
                Leave Management &amp; Multi-Step Approval (Faculty/Staff → HOD → Principal/Admin)
              </h3>
              <p className="text-xs text-slate-400">
                Final approval automatically deducts leave balances and synchronizes ON_LEAVE attendance logs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowLeaveForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Apply for Leave
            </button>
          </div>

          {showLeaveForm && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAction(
                  'submit-leave',
                  async () => {
                    await submitFacultyOsLeave(institutionId, environment, leaveForm);
                    setLeaveForm({ ...leaveForm, reason: '', attachmentName: '' });
                    setShowLeaveForm(false);
                  },
                  'Leave application submitted to HOD review queue.'
                );
              }}
              className="rounded-xl border border-amber-500/35 bg-slate-900/90 p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
            >
              <select
                value={leaveForm.applicantType}
                onChange={(e) => {
                  const nextType = e.target.value as 'FACULTY' | 'STAFF';
                  const defaultId =
                    nextType === 'STAFF' ? workspace.staff[0]?.id || '' : workspace.faculty[0]?.id || '';
                  setLeaveForm({ ...leaveForm, applicantType: nextType, applicantId: defaultId });
                }}
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                <option value="FACULTY">Teaching Faculty</option>
                <option value="STAFF">Non-Teaching Staff</option>
              </select>
              <select
                value={leaveForm.applicantId}
                onChange={(e) => setLeaveForm({ ...leaveForm, applicantId: e.target.value })}
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                {(leaveForm.applicantType === 'STAFF' ? workspace.staff : workspace.faculty).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.employeeId} — {a.name}
                  </option>
                ))}
              </select>
              <select
                value={leaveForm.leaveType}
                onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value as LeaveCategory })}
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                <option value="CASUAL">Casual Leave (CL)</option>
                <option value="EARNED">Earned Leave (EL)</option>
                <option value="MEDICAL">Medical Leave (ML)</option>
                <option value="ON_DUTY">On-Duty Academic Leave (OD)</option>
              </select>
              <input
                value={leaveForm.attachmentName}
                onChange={(e) => setLeaveForm({ ...leaveForm, attachmentName: e.target.value })}
                placeholder="Supporting Doc (e.g. medical_note.pdf)"
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <input
                type="date"
                required
                value={leaveForm.startDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white tabular-nums"
              />
              <input
                type="date"
                required
                value={leaveForm.endDate}
                onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white tabular-nums"
              />
              <input
                required
                value={leaveForm.reason}
                onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
                placeholder="Leave justification & class handoff details"
                className="sm:col-span-2 rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <button
                type="submit"
                disabled={busyAction === 'submit-leave'}
                className="rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs py-2 px-4 cursor-pointer"
              >
                Submit Leave Application
              </button>
            </form>
          )}

          {/* Balances Strip for Selected Applicant */}
          {(() => {
            const bal = workspace.leaveBalances.find((b) => b.applicantId === leaveForm.applicantId);
            if (!bal) return null;
            return (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: 'Casual Remaining', val: bal.casualRemaining },
                  { label: 'Earned Remaining', val: bal.earnedRemaining },
                  { label: 'Medical Remaining', val: bal.medicalRemaining },
                  { label: 'On-Duty Remaining', val: bal.onDutyRemaining },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg border border-slate-800 bg-slate-900/75 p-3">
                    <span className="text-[10px] uppercase font-semibold text-slate-400">{item.label}</span>
                    <div className="text-lg font-bold text-white tabular-nums mt-0.5">{item.val} days</div>
                  </div>
                ))}
              </div>
            );
          })()}

          {/* Leave Queue Table */}
          <div className="space-y-3">
            {workspace.leaveRequests.map((lv) => {
              const canApproveStage =
                (lv.workflowStatus === 'SUBMITTED' && isHodOrAdmin) ||
                (lv.workflowStatus === 'HOD_APPROVED' && isAdminLeadership);
              return (
                <div key={lv.id} className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">{lv.applicantName}</span>
                      <span className="font-mono text-[11px] text-amber-300">{lv.employeeId}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] font-bold text-slate-200">
                        {lv.leaveType} · {lv.totalDays}d
                      </span>
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${getBadgeTone(lv.workflowStatus)}`}>
                        {lv.workflowStatus}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{lv.reason}</p>
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      Dates: {lv.startDate} to {lv.endDate} · Dept: {deptNameMap.get(lv.departmentId)?.code || 'GEN'}
                      {lv.attachmentName ? ` · Doc: ${lv.attachmentName}` : ''}
                    </p>
                    {lv.hodReviewedBy && (
                      <p className="text-[10px] text-sky-300">HOD Stage: {lv.hodReviewedBy}</p>
                    )}
                    {lv.principalReviewedBy && (
                      <p className="text-[10px] text-emerald-300">Final Stage: {lv.principalReviewedBy}</p>
                    )}
                    {lv.rejectionReason && (
                      <p className="text-[11px] text-rose-300 font-semibold">Rejection Reason: {lv.rejectionReason}</p>
                    )}
                  </div>

                  {lv.workflowStatus !== 'PRINCIPAL_APPROVED' && lv.workflowStatus !== 'REJECTED' && isHodOrAdmin && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canApproveStage && (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(
                              `app-lv-${lv.id}`,
                              async () => {
                                await approveFacultyOsLeave(institutionId, environment, lv.id);
                              },
                              `Leave request updated for ${lv.applicantName}.`
                            )
                          }
                          className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
                        >
                          {lv.workflowStatus === 'SUBMITTED' && !isAdminLeadership
                            ? 'Endorse (HOD Approve)'
                            : 'Final Approve & Sync Attendance'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingLeaveId(lv.id);
                          setRejectReasonText('');
                        }}
                        className="px-3 py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-200 text-xs font-bold cursor-pointer"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {rejectingLeaveId && (
            <div className="rounded-xl border border-rose-500/40 bg-slate-950/90 p-4 flex flex-wrap items-center gap-3">
              <span className="text-xs font-semibold text-rose-200">Mandatory Rejection Reason:</span>
              <input
                value={rejectReasonText}
                onChange={(e) => setRejectReasonText(e.target.value)}
                placeholder="Explain why leave cannot be granted..."
                className="flex-1 min-w-[220px] rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
              />
              <button
                type="button"
                onClick={() => {
                  if (!rejectReasonText.trim()) return;
                  runAction(
                    'rej-lv',
                    async () => {
                      await rejectFacultyOsLeave(institutionId, environment, rejectingLeaveId, rejectReasonText);
                      setRejectingLeaveId(null);
                    },
                    'Leave application declined with logged audit reason.'
                  );
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Confirm Reject
              </button>
              <button
                type="button"
                onClick={() => setRejectingLeaveId(null)}
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 6: ROLE-BASED REPORTS & CSV / PRINT PDF EXPORTS               */}
      {/* ================================================================= */}
      {activeSubTab === 'reports' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">Institutional &amp; Attendance Analytics Reports</h3>
                <p className="text-xs text-slate-400">
                  Filter by perspective, department, semester &amp; date range, then export CSV or print-ready PDF.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  disabled={!reportData}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 text-xs font-bold text-emerald-200 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Export Excel (.CSV)
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintPreview(true)}
                  disabled={!reportData}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / Save PDF
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <select
                value={reportKind}
                onChange={(e) => setReportKind(e.target.value as any)}
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                <option value="institution">Institution Summary</option>
                <option value="department">Department Summary</option>
                <option value="faculty">Faculty Attendance &amp; Load</option>
                <option value="student">Student Attendance Ledger</option>
              </select>
              <select
                value={reportFilters.departmentId}
                onChange={(e) => setReportFilters({ ...reportFilters, departmentId: e.target.value })}
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                <option value="">All Departments</option>
                {workspace.departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} — {d.name}
                  </option>
                ))}
              </select>
              <input
                value={reportFilters.semester}
                onChange={(e) => setReportFilters({ ...reportFilters, semester: e.target.value })}
                placeholder="Semester (e.g. Sem 4)"
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <input
                type="date"
                value={reportFilters.startDate}
                onChange={(e) => setReportFilters({ ...reportFilters, startDate: e.target.value })}
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white tabular-nums"
              />
              <input
                type="date"
                value={reportFilters.endDate}
                onChange={(e) => setReportFilters({ ...reportFilters, endDate: e.target.value })}
                className="rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white tabular-nums"
              />
            </div>

            {reportData && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                    <span className="text-[10px] text-slate-400 uppercase">Student Attendance Rate</span>
                    <div className="text-xl font-bold text-emerald-300 tabular-nums">
                      {reportData.kpis?.studentAttendanceRate ?? 100}%
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                    <span className="text-[10px] text-slate-400 uppercase">Faculty Presence Rate</span>
                    <div className="text-xl font-bold text-sky-300 tabular-nums">
                      {reportData.kpis?.facultyPresenceRate ?? 100}%
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                    <span className="text-[10px] text-slate-400 uppercase">Filtered Records</span>
                    <div className="text-xl font-bold text-white tabular-nums">
                      {(reportData.attendanceRecords || []).length}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                    <span className="text-[10px] text-slate-400 uppercase">Shortage Flagged</span>
                    <div className="text-xl font-bold text-rose-300 tabular-nums">
                      {reportData.kpis?.shortageStudentsCount ?? 0}
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Register No</th>
                        <th className="py-2 px-3">Student</th>
                        <th className="py-2 px-3">Subject</th>
                        <th className="py-2 px-3">Status</th>
                        <th className="py-2 px-3">Method</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {(reportData.attendanceRecords || []).map((r: any) => (
                        <tr key={r.id}>
                          <td className="py-2.5 px-3 font-mono text-slate-300 tabular-nums">{r.sessionDate}</td>
                          <td className="py-2.5 px-3 font-mono text-amber-300">{r.registerNumber}</td>
                          <td className="py-2.5 px-3 font-semibold text-white">{r.studentName}</td>
                          <td className="py-2.5 px-3 text-slate-300">{r.subjectCode} · {r.subjectName}</td>
                          <td className="py-2.5 px-3">
                            <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${getBadgeTone(r.status)}`}>
                              {r.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-400">{r.verificationMethod}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: DIGITAL FACULTY / STAFF QR ID CARD                         */}
      {/* ================================================================= */}
      {idCardModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-amber-500/40 bg-slate-900 p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-[10px] font-bold text-amber-300 uppercase">
                  SWANEXA AI · DIGITAL {idCardModal.kind} ID
                </span>
                <h4 className="text-base font-bold text-white mt-1.5">{institutionName}</h4>
              </div>
              <button
                type="button"
                onClick={() => setIdCardModal(null)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl border border-slate-700 bg-slate-950 p-4 flex items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-base font-bold text-white">{idCardModal.item.name}</p>
                <p className="text-xs font-mono font-bold text-amber-300">{idCardModal.item.employeeId}</p>
                <p className="text-xs text-slate-300">{idCardModal.item.designation}</p>
                <p className="text-[11px] text-slate-400">{idCardModal.deptName}</p>
                <p className="text-[10px] font-mono text-slate-500 pt-1">
                  Joined: {idCardModal.item.joiningDate}
                </p>
              </div>
              <DeterministicQrMatrix
                value={idCardModal.item.qrBadgeCode}
                sizePx={110}
                label={idCardModal.item.employeeId}
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print ID Card
              </button>
              <button
                type="button"
                onClick={() => setIdCardModal(null)}
                className="px-3.5 py-2 rounded-lg bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: ATTENDANCE CORRECTION REQUEST                              */}
      {/* ================================================================= */}
      {correctionModalRecordId && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runAction(
                'req-corr',
                async () => {
                  await requestAttendanceCorrection(institutionId, environment, {
                    attendanceRecordId: correctionModalRecordId,
                    correctedStatus: correctionStatus,
                    reason: correctionReason,
                  });
                  setCorrectionModalRecordId(null);
                },
                'Immutable correction request submitted for HOD/Admin audit review.'
              );
            }}
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">Request Audited Attendance Correction</h4>
              <button
                type="button"
                onClick={() => setCorrectionModalRecordId(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Original attendance status stays preserved in the audit log; this creates a formal amendment ticket.
            </p>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Proposed Status</label>
              <select
                value={correctionStatus}
                onChange={(e) => setCorrectionStatus(e.target.value as AttendanceMarkStatus)}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              >
                <option value="PRESENT">PRESENT</option>
                <option value="LATE">LATE</option>
                <option value="ON_DUTY">ON_DUTY</option>
                <option value="ON_LEAVE">ON_LEAVE</option>
                <option value="ABSENT">ABSENT</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-300 mb-1">Justification / Proof Note</label>
              <textarea
                required
                rows={3}
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder="Provide official reason (e.g., Inter-college OD slip, scanner timeout)..."
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCorrectionModalRecordId(null)}
                className="px-3.5 py-2 rounded-lg bg-slate-800 text-xs font-semibold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold cursor-pointer"
              >
                Submit Amendment Ticket
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: PRINT-READY PDF REPORT SUMMARY                             */}
      {/* ================================================================= */}
      {showPrintPreview && reportData && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-xl bg-white text-slate-900 p-8 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-300 pb-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  SWANEXA AI · FACULTYOS OFFICIAL INSTITUTIONAL REPORT
                </p>
                <h3 className="text-xl font-bold text-slate-900 mt-1">{institutionName}</h3>
                <p className="text-xs text-slate-600 tabular-nums">
                  Perspective: {reportKind.toUpperCase()} · Generated {new Date(reportData.generatedAt).toLocaleString()}
                </p>
              </div>
              <div className="flex items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintPreview(false)}
                  className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3 text-center">
              <div className="border border-slate-200 rounded-lg p-2.5">
                <div className="text-[10px] uppercase text-slate-500">Departments</div>
                <div className="text-lg font-bold tabular-nums">{reportData.kpis?.totalDepartments ?? 0}</div>
              </div>
              <div className="border border-slate-200 rounded-lg p-2.5">
                <div className="text-[10px] uppercase text-slate-500">Active Faculty</div>
                <div className="text-lg font-bold tabular-nums">{reportData.kpis?.activeFacultyCount ?? 0}</div>
              </div>
              <div className="border border-slate-200 rounded-lg p-2.5">
                <div className="text-[10px] uppercase text-slate-500">Student Attendance</div>
                <div className="text-lg font-bold tabular-nums">{reportData.kpis?.studentAttendanceRate ?? 100}%</div>
              </div>
              <div className="border border-slate-200 rounded-lg p-2.5">
                <div className="text-[10px] uppercase text-slate-500">Faculty Presence</div>
                <div className="text-lg font-bold tabular-nums">{reportData.kpis?.facultyPresenceRate ?? 100}%</div>
              </div>
            </div>

            <table className="w-full text-left border-collapse text-xs border border-slate-200">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 text-[10px] uppercase text-slate-600">
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3">Register No</th>
                  <th className="py-2 px-3">Student</th>
                  <th className="py-2 px-3">Subject</th>
                  <th className="py-2 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {(reportData.attendanceRecords || []).map((r: any) => (
                  <tr key={r.id}>
                    <td className="py-2 px-3 font-mono tabular-nums">{r.sessionDate}</td>
                    <td className="py-2 px-3 font-mono">{r.registerNumber}</td>
                    <td className="py-2 px-3 font-semibold">{r.studentName}</td>
                    <td className="py-2 px-3">{r.subjectCode} · {r.subjectName}</td>
                    <td className="py-2 px-3 font-bold">{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
