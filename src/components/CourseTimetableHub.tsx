/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  Edit3,
  FileText,
  GripVertical,
  History,
  Layers,
  Moon,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  UserCheck,
  Video,
  X,
} from 'lucide-react';
import type { User } from '../db/mockDb';
import type {
  ConflictDiagnostic,
  CourseTimetableWorkspacePayload,
  DeliveryMode,
  EducationType,
  EnvironmentScope,
  PeriodType,
  RecurrenceRule,
  ScheduleStatus,
  SessionAttendanceRecord,
  TimetableEntry,
  WeekdayCode,
} from '../types/courseTimetable';
import { demoAuthorizedFetch, ensureDemoAuthToken, getAuthHeaders, getAuthToken } from '../utils/authSession';
import CurriculumManagerPanel from './CurriculumManagerPanel';

interface CourseTimetableHubProps {
  currentUser: User;
  institutionId: string;
  institutionName?: string;
  isDemoSandbox?: boolean;
  defaultEducationType?: EducationType;
  initialSubTab?: 'scheduler' | 'curriculum' | 'availability' | 'templates' | 'sessions' | 'history';
  compactPersonalFilter?: 'ALL' | 'MY_TEACHING' | 'MY_STUDENT_BATCH';
  onRefreshGlobalData?: () => void;
}

const WEEKDAY_NAMES: Record<WeekdayCode, string> = {
  MON: 'Monday',
  TUE: 'Tuesday',
  WED: 'Wednesday',
  THU: 'Thursday',
  FRI: 'Friday',
  SAT: 'Saturday',
  SUN: 'Sunday',
};

const ALL_DAYS: WeekdayCode[] = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];

function csvEscape(val: unknown): string {
  const s = String(val ?? '');
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function CourseTimetableHub({
  currentUser,
  institutionId,
  institutionName = 'SWANNEXA Campus',
  isDemoSandbox = false,
  defaultEducationType,
  initialSubTab = 'scheduler',
  compactPersonalFilter = 'ALL',
  onRefreshGlobalData,
}: CourseTimetableHubProps) {
  const roleUpper = (currentUser.role || 'STUDENT').toUpperCase();
  const inferredEduType: EducationType =
    defaultEducationType || (roleUpper === 'TRAINER' ? 'ACADEMY' : 'COLLEGE');

  const [educationType, setEducationType] = useState<EducationType>(inferredEduType);
  const environment: EnvironmentScope =
    isDemoSandbox ||
    institutionId === 'ten-demo-sandbox' ||
    institutionId === 'ten-early-college' ||
    institutionId === 'ten-early-academy'
      ? 'DEMO'
      : 'PRODUCTION';

  const [activeSubTab, setActiveSubTab] = useState<
    'scheduler' | 'curriculum' | 'availability' | 'templates' | 'sessions' | 'history'
  >(initialSubTab);

  const [calendarView, setCalendarView] = useState<'DAY' | 'WEEK' | 'MONTH'>('WEEK');
  const [selectedDay, setSelectedDay] = useState<WeekdayCode>('MON');
  const [monthCursor, setMonthCursor] = useState<{ year: number; month: number }>({
    year: 2026,
    month: 11, // December 2026 (0-indexed)
  });

  // Light / Dark Mode synced to root <html> class
  const [isDarkTheme, setIsDarkTheme] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : true
  );

  const toggleLightDark = () => {
    const next = !isDarkTheme;
    setIsDarkTheme(next);
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', next);
    }
  };

  // Server Workspace State
  const [workspace, setWorkspace] = useState<CourseTimetableWorkspacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [resettingDemo, setResettingDemo] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filters
  const [batchFilter, setBatchFilter] = useState<string>('ALL');
  const [teacherFilter, setTeacherFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [periodTypeFilter, setPeriodTypeFilter] = useState<string>('ALL');
  const [onlyMySchedule, setOnlyMySchedule] = useState<boolean>(compactPersonalFilter !== 'ALL');

  // Drag & Drop State
  const [draggedEntryId, setDraggedEntryId] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  // Entry Create/Edit Modal
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimetableEntry | null>(null);
  const [entryForm, setEntryForm] = useState<{
    programme_id: string;
    course_id: string;
    batch_id: string;
    subject_id: string;
    assigned_teacher_id: string;
    room_id: string;
    weekday: WeekdayCode;
    start_time: string;
    end_time: string;
    period_type: PeriodType;
    delivery_mode: DeliveryMode;
    meeting_link: string;
    recurrence_rule: RecurrenceRule;
    effective_date: string;
    module_title: string;
    schedule_status: ScheduleStatus;
  }>({
    programme_id: '',
    course_id: '',
    batch_id: '',
    subject_id: '',
    assigned_teacher_id: '',
    room_id: '',
    weekday: 'MON',
    start_time: '09:00',
    end_time: '09:55',
    period_type: 'THEORY',
    delivery_mode: 'OFFLINE',
    meeting_link: '',
    recurrence_rule: 'WEEKLY',
    effective_date: '2026-12-07',
    module_title: '',
    schedule_status: 'DRAFT',
  });
  const [dryRunConflicts, setDryRunConflicts] = useState<ConflictDiagnostic[] | null>(null);
  const [savingEntry, setSavingEntry] = useState(false);

  // Substitute Modal
  const [substituteTarget, setSubstituteTarget] = useState<TimetableEntry | null>(null);
  const [substituteTeacherId, setSubstituteTeacherId] = useState<string>('');
  const [substituteReason, setSubstituteReason] = useState<string>('Faculty on Academic Duty / Leave');

  // Class Session & Attendance Log Forms
  const [sessionForm, setSessionForm] = useState({
    timetable_entry_id: '',
    session_date: '2026-12-11',
    topic_covered: '',
    status: 'COMPLETED' as 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'SUBSTITUTED',
  });
  const [attendanceForm, setAttendanceForm] = useState({
    class_session_id: '',
    student_id: 'demo-st-1',
    status: 'PRESENT' as SessionAttendanceRecord['status'],
    remarks: 'Verified in Demo Session Register',
  });

  const isDemoMode = environment === 'DEMO';
  const demoContext = { isDemo: isDemoMode, role: roleUpper, tenantId: institutionId };

  // In Demo Version every timetable feature, role action, workflow transition, and template rule is unlocked
  const canEditSchedule =
    isDemoMode ||
    [
      'SUPER_ADMIN',
      'MD',
      'PRINCIPAL',
      'HOD',
      'COURSE_DIRECTOR',
      'TUTOR',
      'ADMIN',
      'ACADEMIC_ADMIN',
      'INSTRUCTOR',
      'TRAINER',
    ].includes(roleUpper);
  const canApprovePublish = isDemoMode || ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'ADMIN'].includes(roleUpper);
  const canEditTemplates =
    isDemoMode || ['SUPER_ADMIN', 'MD', 'PRINCIPAL', 'HOD', 'ADMIN', 'ACADEMIC_ADMIN'].includes(roleUpper);

  useEffect(() => {
    if (isDemoMode && !getAuthToken()) {
      ensureDemoAuthToken(roleUpper, institutionId);
    }
  }, [isDemoMode, roleUpper, institutionId]);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        institutionId,
        environment,
        educationType: 'ALL',
      });
      const res = await fetch(`/api/course-timetable/workspace?${qs.toString()}`, {
        headers: getAuthHeaders(),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: 'error', text: data.error || 'Could not load timetable workspace.' });
      } else {
        setWorkspace(data);
      }
    } catch {
      setBanner({ type: 'error', text: 'Failed to reach scheduling server.' });
    } finally {
      setLoading(false);
    }
  }, [institutionId, environment]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const isCollege = educationType === 'COLLEGE';
  const accentPrimary = isCollege
    ? 'bg-blue-600 hover:bg-blue-500 text-white'
    : 'bg-violet-600 hover:bg-violet-500 text-white';
  const accentBorder = isCollege
    ? 'border-blue-500/35 bg-blue-500/10 text-blue-700 dark:text-blue-200'
    : 'border-violet-500/35 bg-violet-500/10 text-violet-700 dark:text-violet-200';
  const accentText = isCollege ? 'text-blue-600 dark:text-blue-400' : 'text-violet-600 dark:text-violet-400';

  const activeTemplate = workspace?.timetable_templates.find((t) => t.education_type === educationType);
  const activeWeekdays: WeekdayCode[] =
    activeTemplate?.active_weekdays ||
    (isCollege ? ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] : ALL_DAYS);

  // Scoped datasets for selected education level
  const scopedCourses = (workspace?.courses || []).filter((c) => c.education_type === educationType);
  const scopedProgrammes = (workspace?.academic_programmes || []).filter((p) => p.education_type === educationType);
  const scopedSubjects = (workspace?.subjects || []).filter((s) => s.education_type === educationType);
  const scopedBatches = (workspace?.batches || []).filter((b) => b.education_type === educationType);
  const scopedTeachers = isCollege ? workspace?.faculty || [] : workspace?.trainers || [];
  const allTeachers = [...(workspace?.faculty || []), ...(workspace?.trainers || [])];

  const getTeacherName = (id?: string) =>
    allTeachers.find((t) => t.id === id)?.name || 'Unassigned Teacher';
  const getSubject = (id: string) => workspace?.subjects.find((s) => s.id === id);
  const getBatch = (id: string) => workspace?.batches.find((b) => b.id === id);
  const getRoom = (id: string) => workspace?.classrooms.find((r) => r.id === id);

  // Filtered entries
  const scopedEntries = (workspace?.timetable_entries || []).filter((e) => {
    if (e.education_type !== educationType) return false;
    if (batchFilter !== 'ALL' && e.batch_id !== batchFilter) return false;
    if (teacherFilter !== 'ALL' && (e.substitute_teacher_id || e.assigned_teacher_id) !== teacherFilter) {
      return false;
    }
    if (statusFilter !== 'ALL' && e.schedule_status !== statusFilter) return false;
    if (periodTypeFilter !== 'ALL' && e.period_type !== periodTypeFilter) return false;

    // Students & Parents only see PUBLISHED timetables in Production; Demo shows all workflow stages
    if (!isDemoMode && (roleUpper === 'STUDENT' || roleUpper === 'PARENT') && e.schedule_status !== 'PUBLISHED') {
      return false;
    }

    if (onlyMySchedule && (roleUpper === 'INSTRUCTOR' || roleUpper === 'TRAINER')) {
      const matchedTeacher = allTeachers.find(
        (t) =>
          t.user_id === currentUser.id ||
          t.email.toLowerCase() === (currentUser.email || '').toLowerCase() ||
          t.name === currentUser.name
      );
      if (matchedTeacher) {
        const effectiveId = e.substitute_teacher_id || e.assigned_teacher_id;
        if (effectiveId !== matchedTeacher.id) return false;
      }
    }
    return true;
  });

  const draftCount = (workspace?.timetable_entries || []).filter(
    (e) => e.education_type === educationType && e.schedule_status === 'DRAFT'
  ).length;
  const pendingApprovalCount = (workspace?.timetable_entries || []).filter(
    (e) => e.education_type === educationType && e.schedule_status === 'PENDING_APPROVAL'
  ).length;
  const publishedCount = (workspace?.timetable_entries || []).filter(
    (e) => e.education_type === educationType && e.schedule_status === 'PUBLISHED'
  ).length;

  const openCreateModal = (preset?: {
    weekday?: WeekdayCode;
    start_time?: string;
    end_time?: string;
    entry?: TimetableEntry;
  }) => {
    setDryRunConflicts(null);
    if (preset?.entry) {
      const e = preset.entry;
      setEditingEntry(e);
      setEntryForm({
        programme_id: e.programme_id,
        course_id: e.course_id,
        batch_id: e.batch_id,
        subject_id: e.subject_id,
        assigned_teacher_id: e.assigned_teacher_id,
        room_id: e.room_id,
        weekday: e.weekday,
        start_time: e.start_time,
        end_time: e.end_time,
        period_type: e.period_type,
        delivery_mode: e.delivery_mode,
        meeting_link: e.meeting_link || '',
        recurrence_rule: e.recurrence_rule,
        effective_date: e.effective_date || '2026-12-07',
        module_title: e.module_title || '',
        schedule_status: e.schedule_status,
      });
    } else {
      setEditingEntry(null);
      setEntryForm({
        programme_id: scopedProgrammes[0]?.id || '',
        course_id: scopedCourses[0]?.id || '',
        batch_id: scopedBatches[0]?.id || '',
        subject_id: scopedSubjects[0]?.id || '',
        assigned_teacher_id: scopedTeachers[0]?.id || allTeachers[0]?.id || '',
        room_id: (isCollege ? workspace?.classrooms[0]?.id : workspace?.classrooms.find((r) => r.is_virtual)?.id || workspace?.classrooms[0]?.id) || '',
        weekday: preset?.weekday || 'MON',
        start_time: preset?.start_time || (isCollege ? '09:00' : '18:30'),
        end_time: preset?.end_time || (isCollege ? '09:55' : '20:30'),
        period_type: isCollege ? 'THEORY' : 'ONLINE_LIVE',
        delivery_mode: isCollege ? 'OFFLINE' : 'ONLINE',
        meeting_link: '',
        recurrence_rule: 'WEEKLY',
        effective_date: '2026-12-07',
        module_title: '',
        schedule_status: isCollege ? 'DRAFT' : 'PUBLISHED',
      });
    }
    setEntryModalOpen(true);
  };

  const handleValidateDryRun = async () => {
    try {
      const res = await demoAuthorizedFetch(
        '/api/course-timetable/entries/validate',
        {
          method: 'POST',
          body: JSON.stringify({
            institutionId,
            environment,
            candidate: {
              id: editingEntry?.id,
              education_type: educationType,
              ...entryForm,
            },
          }),
        },
        demoContext
      );
      const data = await res.json();
      setDryRunConflicts(data.conflicts || []);
      if (data.valid) {
        setBanner({ type: 'success', text: 'Validation passed: Zero overlaps, room/teacher available.' });
      }
    } catch {
      setBanner({ type: 'error', text: 'Could not run server conflict check.' });
    }
  };

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingEntry(true);
    setDryRunConflicts(null);
    try {
      const isEdit = Boolean(editingEntry);
      const url = isEdit
        ? `/api/course-timetable/entries/${editingEntry!.id}`
        : '/api/course-timetable/entries';
      const method = isEdit ? 'PATCH' : 'POST';

      const bodyPayload = isEdit
        ? {
            institutionId,
            environment,
            updates: { education_type: educationType, ...entryForm },
          }
        : {
            institutionId,
            environment,
            entry: { education_type: educationType, ...entryForm },
          };

      const res = await demoAuthorizedFetch(
        url,
        {
          method,
          body: JSON.stringify(bodyPayload),
        },
        demoContext
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setDryRunConflicts(data.conflicts || [{ conflictType: 'RULE_VIOLATION', message: data.error }]);
        setBanner({ type: 'error', text: data.error || 'Schedule validation rejected this slot.' });
        return;
      }

      setEntryModalOpen(false);
      setBanner({
        type: 'success',
        text: isEdit
          ? `Updated ${entryForm.weekday} ${entryForm.start_time}–${entryForm.end_time}.`
          : `Created ${educationType} timetable entry (${data.entry.schedule_status}).`,
      });
      await loadWorkspace();
      onRefreshGlobalData?.();
    } catch {
      setBanner({ type: 'error', text: 'Failed to persist schedule change.' });
    } finally {
      setSavingEntry(false);
    }
  };

  // Drag-and-Drop Slot Handler (with server double-booking enforcement!)
  const handleDropIntoSlot = async (
    targetWeekday: WeekdayCode,
    targetStartTime: string,
    targetEndTime: string,
    isBreak: boolean
  ) => {
    setDragOverKey(null);
    if (!draggedEntryId || !canEditSchedule) return;

    if (isBreak) {
      setBanner({
        type: 'error',
        text: `Blocked drop into configured recess break (${targetStartTime}–${targetEndTime}).`,
      });
      setDraggedEntryId(null);
      return;
    }

    const draggedId = draggedEntryId;
    setDraggedEntryId(null);

    try {
      const res = await demoAuthorizedFetch(
        `/api/course-timetable/entries/${draggedId}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            institutionId,
            environment,
            updates: {
              weekday: targetWeekday,
              start_time: targetStartTime,
              end_time: targetEndTime,
              moveReason: `Drag-and-drop move to ${targetWeekday} ${targetStartTime}–${targetEndTime}`,
            },
          }),
        },
        demoContext
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setBanner({
          type: 'error',
          text: `Overlap / Conflict Blocked: ${data.error || 'Could not move period.'}`,
        });
        return;
      }
      setBanner({
        type: 'success',
        text: `Moved period cleanly to ${WEEKDAY_NAMES[targetWeekday]} (${targetStartTime}–${targetEndTime}).`,
      });
      await loadWorkspace();
    } catch {
      setBanner({ type: 'error', text: 'Drag-and-drop update failed.' });
    }
  };

  const handleWorkflowAction = async (action: 'SUBMIT' | 'APPROVE_PUBLISH' | 'RETURN_DRAFT') => {
    try {
      const res = await demoAuthorizedFetch(
        '/api/course-timetable/workflow',
        {
          method: 'POST',
          body: JSON.stringify({
            institutionId,
            environment,
            educationType,
            action,
          }),
        },
        demoContext
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setBanner({ type: 'error', text: data.error || 'Workflow transition failed.' });
        return;
      }
      setBanner({
        type: 'success',
        text:
          action === 'APPROVE_PUBLISH'
            ? `Published ${data.affected} ${educationType} timetable slot(s) and notified batches.`
            : action === 'SUBMIT'
            ? `Submitted ${data.affected} draft slot(s) for Principal approval.`
            : `Returned ${data.affected} slot(s) to DRAFT.`,
      });
      await loadWorkspace();
    } catch {
      setBanner({ type: 'error', text: 'Workflow update request failed.' });
    }
  };

  const handleAssignSubstitute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!substituteTarget) return;
    try {
      const res = await demoAuthorizedFetch(
        `/api/course-timetable/entries/${substituteTarget.id}/substitute`,
        {
          method: 'POST',
          body: JSON.stringify({
            institutionId,
            environment,
            substituteTeacherId,
            reason: substituteReason,
          }),
        },
        demoContext
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setBanner({ type: 'error', text: data.error || 'Substitute faculty conflict detected.' });
        return;
      }
      setSubstituteTarget(null);
      setBanner({
        type: 'success',
        text: `Assigned substitute faculty and sent notification to batch students.`,
      });
      await loadWorkspace();
    } catch {
      setBanner({ type: 'error', text: 'Failed to assign substitute faculty.' });
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    try {
      const qs = new URLSearchParams({ institutionId, environment });
      const res = await demoAuthorizedFetch(
        `/api/course-timetable/entries/${entryId}?${qs.toString()}`,
        { method: 'DELETE' },
        demoContext
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setBanner({ type: 'error', text: data.error || 'Unable to delete entry.' });
        return;
      }
      setBanner({ type: 'success', text: 'Deleted timetable slot and logged audit entry.' });
      await loadWorkspace();
    } catch {
      setBanner({ type: 'error', text: 'Network error while deleting slot.' });
    }
  };

  const handleCreateClassSession = async (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackEntry = scopedEntries[0] || workspace?.timetable_entries[0];
    const targetEntry =
      workspace?.timetable_entries.find((item) => item.id === sessionForm.timetable_entry_id) ||
      fallbackEntry;
    if (!targetEntry) {
      setBanner({ type: 'error', text: 'Create a timetable period first before logging a class session.' });
      return;
    }
    try {
      const res = await demoAuthorizedFetch(
        '/api/course-timetable/entities/class_sessions',
        {
          method: 'POST',
          body: JSON.stringify({
            institutionId,
            environment,
            record: {
              education_type: targetEntry.education_type,
              timetable_entry_id: targetEntry.id,
              batch_id: targetEntry.batch_id,
              subject_id: targetEntry.subject_id,
              teacher_id: targetEntry.substitute_teacher_id || targetEntry.assigned_teacher_id,
              room_id: targetEntry.room_id,
              session_date: sessionForm.session_date,
              start_time: targetEntry.start_time,
              end_time: targetEntry.end_time,
              topic_covered: sessionForm.topic_covered.trim() || targetEntry.module_title || 'Scheduled Topic Session',
              delivery_mode: targetEntry.delivery_mode,
              status: sessionForm.status,
            },
          }),
        },
        demoContext
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setBanner({ type: 'error', text: data.error || 'Unable to log class session.' });
        return;
      }
      setSessionForm((prev) => ({ ...prev, topic_covered: '' }));
      setBanner({ type: 'success', text: 'Logged class delivery session into timetable workspace.' });
      await loadWorkspace();
    } catch {
      setBanner({ type: 'error', text: 'Failed to log class session.' });
    }
  };

  const handleMarkSessionAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetSessionId = attendanceForm.class_session_id || workspace?.class_sessions[0]?.id;
    if (!targetSessionId) {
      setBanner({ type: 'error', text: 'Log or select a class session first to mark attendance.' });
      return;
    }
    try {
      const res = await demoAuthorizedFetch(
        '/api/course-timetable/entities/attendance',
        {
          method: 'POST',
          body: JSON.stringify({
            institutionId,
            environment,
            record: {
              class_session_id: targetSessionId,
              student_id: attendanceForm.student_id.trim() || 'demo-st-1',
              status: attendanceForm.status,
              marked_by: currentUser.name,
              marked_at: new Date().toISOString(),
              remarks: attendanceForm.remarks.trim(),
            },
          }),
        },
        demoContext
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setBanner({ type: 'error', text: data.error || 'Unable to record attendance.' });
        return;
      }
      setBanner({ type: 'success', text: `Recorded ${attendanceForm.status} attendance for ${attendanceForm.student_id}.` });
      await loadWorkspace();
    } catch {
      setBanner({ type: 'error', text: 'Failed to save attendance record.' });
    }
  };

  const handleResetDemoTimetable = async () => {
    if (!isDemoMode) return;
    setResettingDemo(true);
    try {
      const res = await fetch('/api/early-access/workspace/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId: institutionId }),
      });
      if (!res.ok) {
        setBanner({ type: 'error', text: 'Could not reset demo timetable data.' });
        return;
      }
      setBanner({ type: 'success', text: 'Demo timetable workspace reset cleanly with full sample schedules.' });
      await loadWorkspace();
      onRefreshGlobalData?.();
    } catch {
      setBanner({ type: 'error', text: 'Network error while resetting demo timetable.' });
    } finally {
      setResettingDemo(false);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'Education Level',
      'Status',
      'Weekday',
      'Start Time',
      'End Time',
      'Timezone',
      'Batch',
      'Subject Code',
      'Subject Name',
      'Type',
      'Mode',
      'Teacher',
      'Substitute',
      'Room',
      'Recurrence',
    ];
    const rows = scopedEntries.map((e) => {
      const subj = getSubject(e.subject_id);
      const batch = getBatch(e.batch_id);
      const room = getRoom(e.room_id);
      return [
        e.education_type,
        e.schedule_status,
        e.weekday,
        e.start_time,
        e.end_time,
        e.timezone,
        batch?.code || e.batch_id,
        subj?.code || e.subject_id,
        subj?.name || e.module_title || '',
        e.period_type,
        e.delivery_mode,
        getTeacherName(e.assigned_teacher_id),
        e.substitute_teacher_id ? getTeacherName(e.substitute_teacher_id) : '',
        room?.code || e.room_id,
        e.recurrence_rule,
      ]
        .map(csvEscape)
        .join(',');
    });
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `swanexa_${educationType.toLowerCase()}_timetable.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Helper to build Month calendar cells
  const buildMonthCells = () => {
    const { year, month } = monthCursor;
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday=0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ dateStr: string; dayNum: number; weekday: WeekdayCode } | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    const jsDayToCode: WeekdayCode[] = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(year, month, d);
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ dateStr: iso, dayNum: d, weekday: jsDayToCode[dt.getDay()] });
    }
    return cells;
  };

  if (loading && !workspace) {
    return (
      <div className="glass-card rounded-2xl p-8 space-y-4 animate-pulse">
        <div className="h-7 w-72 bg-slate-200 dark:bg-slate-800 rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-slate-200 dark:bg-slate-800/80 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 print-full-width">
      {/* Top Banner: Simulated vs Production + College ERP / Academy LMS Switcher + Theme/Export */}
      <div className="glass-card print-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`font-semibold ${accentText}`}>
                {isCollege ? 'College ERP Academic Scheduler' : 'Professional Academy LMS Cohort Scheduler'}
              </span>
              <span className="text-slate-400">·</span>
              <span className="font-mono text-slate-500 dark:text-slate-400">
                {activeTemplate?.timezone || 'Asia/Kolkata'}
              </span>
              {environment === 'DEMO' ? (
                <>
                  <span className="text-slate-400">·</span>
                  <span className="font-semibold text-violet-600 dark:text-violet-300">
                    Simulated Demo Schedules (Isolated From Production)
                  </span>
                </>
              ) : (
                <>
                  <span className="text-slate-400">·</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    Live Institutional Schedule Store
                  </span>
                </>
              )}
            </div>
            <h2 className="text-2xl font-serif font-bold text-slate-900 dark:text-white">
              {institutionName} — Course &amp; Timetable Control
            </h2>
          </div>

          {/* Right Toolbar */}
          <div className="flex flex-wrap items-center gap-2 no-print">
            {/* College ERP vs Academy LMS Dual Mode Switch */}
            <div className="inline-flex p-1 rounded-xl bg-slate-200/80 dark:bg-[#050918] border border-slate-300 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setEducationType('COLLEGE');
                  setBatchFilter('ALL');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  educationType === 'COLLEGE'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                College ERP
              </button>
              <button
                type="button"
                onClick={() => {
                  setEducationType('ACADEMY');
                  setBatchFilter('ALL');
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  educationType === 'ACADEMY'
                    ? 'bg-violet-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Academy LMS
              </button>
            </div>

            <button
              type="button"
              onClick={toggleLightDark}
              title="Toggle Light / Midnight Navy Mode"
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#050918] text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {isDarkTheme ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-blue-600" />}
              <span>{isDarkTheme ? 'Light Mode' : 'Navy Dark'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#050918] text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#050918] text-slate-700 dark:text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>PDF / Print</span>
            </button>

            {isDemoMode && (
              <button
                type="button"
                disabled={resettingDemo}
                onClick={handleResetDemoTimetable}
                className="px-3 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${resettingDemo ? 'animate-spin' : ''}`} />
                <span>{resettingDemo ? 'Resetting...' : 'Reset Demo Timetable'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Sub-navigation tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 no-print">
          {[
            { id: 'scheduler', label: 'Timetable Scheduler', icon: Calendar },
            { id: 'curriculum', label: isCollege ? 'Courses, Semesters & Papers' : 'Academy Courses & Modules', icon: BookOpen },
            { id: 'availability', label: 'Faculty & Classroom Availability', icon: Layers },
            { id: 'templates', label: 'Periods, Breaks & Calendar', icon: Clock },
            { id: 'sessions', label: 'Sessions & Attendance', icon: ClipboardCheck },
            { id: 'history', label: 'Change History & Student Alerts', icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id as any)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? accentPrimary
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback Banner */}
      {banner && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center justify-between gap-3 no-print ${
            banner.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/35 text-rose-700 dark:text-rose-300'
              : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <button type="button" onClick={() => setBanner(null)} className="font-semibold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: TIMETABLE SCHEDULER (DAY / WEEK / MONTH + DRAG-DROP + APPROVAL) */}
      {activeSubTab === 'scheduler' && workspace && (
        <div className="space-y-5">
          {/* Workflow Governance & Filters Strip */}
          <div className="glass-card rounded-2xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4 no-print">
            {/* Filters */}
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <div className="inline-flex p-1 rounded-lg bg-slate-200/70 dark:bg-[#050918] border border-slate-300 dark:border-slate-800">
                {(['DAY', 'WEEK', 'MONTH'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setCalendarView(mode)}
                    className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                      calendarView === mode
                        ? accentPrimary
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              <select
                value={batchFilter}
                onChange={(e) => setBatchFilter(e.target.value)}
                className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">All Batches ({scopedBatches.length})</option>
                {scopedBatches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>

              <select
                value={teacherFilter}
                onChange={(e) => setTeacherFilter(e.target.value)}
                className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">All Faculty &amp; Trainers ({scopedTeachers.length})</option>
                {scopedTeachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>

              <select
                value={periodTypeFilter}
                onChange={(e) => setPeriodTypeFilter(e.target.value)}
                className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">All Period Types</option>
                <option value="THEORY">Theory Lectures</option>
                <option value="PRACTICAL">Practical / Labs</option>
                <option value="TUTORIAL">Tutorials</option>
                <option value="EXAM">Examinations</option>
                <option value="WORKSHOP">Workshops</option>
                <option value="ONLINE_LIVE">Online Live Sessions</option>
                <option value="ASSIGNMENT_DEADLINE">Assignment Deadlines</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-slate-800 dark:text-slate-200"
              >
                <option value="ALL">All Statuses</option>
                <option value="PUBLISHED">Published ({publishedCount})</option>
                <option value="PENDING_APPROVAL">Pending Approval ({pendingApprovalCount})</option>
                <option value="DRAFT">Draft ({draftCount})</option>
              </select>

              {(roleUpper === 'INSTRUCTOR' || roleUpper === 'TRAINER') && (
                <button
                  type="button"
                  onClick={() => setOnlyMySchedule(!onlyMySchedule)}
                  className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                    onlyMySchedule ? accentBorder : 'border-slate-300 dark:border-slate-700 text-slate-500'
                  }`}
                >
                  {onlyMySchedule ? 'Showing My Schedule Only' : 'My Schedule Filter'}
                </button>
              )}
            </div>

            {/* Action & Approval Buttons */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {canEditSchedule && (
                <button
                  type="button"
                  onClick={() => openCreateModal()}
                  className={`px-3.5 py-2 rounded-xl font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${accentPrimary}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Schedule Period</span>
                </button>
              )}

              {canEditSchedule && draftCount > 0 && (
                <button
                  type="button"
                  onClick={() => handleWorkflowAction('SUBMIT')}
                  className="px-3 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold cursor-pointer whitespace-nowrap"
                >
                  Submit {draftCount} Draft(s) to Principal
                </button>
              )}

              {canApprovePublish && (pendingApprovalCount > 0 || draftCount > 0) && (
                <button
                  type="button"
                  onClick={() => handleWorkflowAction('APPROVE_PUBLISH')}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Approve &amp; Publish ({pendingApprovalCount + draftCount})</span>
                </button>
              )}

              {canApprovePublish && pendingApprovalCount > 0 && (
                <button
                  type="button"
                  onClick={() => handleWorkflowAction('RETURN_DRAFT')}
                  className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer whitespace-nowrap"
                >
                  Return Pending to Draft
                </button>
              )}

              <button
                type="button"
                onClick={loadWorkspace}
                title="Refresh Timetable"
                className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* WEEK VIEW (Editable Drag-and-Drop Grid on Desktop + Responsive Mobile Cards) */}
          {calendarView === 'WEEK' && (
            <>
              {canEditSchedule && (
                <p className="text-xs text-slate-500 dark:text-slate-400 no-print">
                  Drag and drop any period card onto another weekday or time slot to reschedule. Server-side validation automatically blocks teacher/room/batch overlaps and configured breaks.
                </p>
              )}

              {/* Desktop Editable Matrix */}
              <div className="hidden md:block glass-card print-card rounded-2xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-[#050918]/90">
                      <th className="p-3.5 font-mono text-slate-500 dark:text-slate-400 w-36">Period / Time</th>
                      {activeWeekdays.map((day) => (
                        <th key={day} className="p-3.5 font-semibold text-slate-900 dark:text-white min-w-[170px]">
                          {WEEKDAY_NAMES[day]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(activeTemplate?.periods_config || []).map((slot, rowIdx) => {
                      if (slot.is_break) {
                        return (
                          <tr
                            key={`brk-${rowIdx}`}
                            className="border-b border-slate-200 dark:border-slate-800/80 bg-amber-500/10"
                          >
                            <td className="p-3 font-mono tabular-nums text-amber-700 dark:text-amber-300 font-semibold">
                              {slot.start_time}–{slot.end_time}
                            </td>
                            <td
                              colSpan={activeWeekdays.length}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => {
                                e.preventDefault();
                                handleDropIntoSlot('MON', slot.start_time, slot.end_time, true);
                              }}
                              className="p-3 text-center font-semibold text-amber-700 dark:text-amber-300"
                            >
                              {slot.label} — Break Window (Scheduling Blocked)
                            </td>
                          </tr>
                        );
                      }

                      return (
                        <tr
                          key={`slot-${rowIdx}`}
                          className="border-b border-slate-200 dark:border-slate-800/70 align-top"
                        >
                          <td className="p-3 border-r border-slate-200 dark:border-slate-800/60 bg-slate-50/70 dark:bg-[#060b1d]/50">
                            <p className="font-semibold text-slate-900 dark:text-white">{slot.label}</p>
                            <p className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                              {slot.start_time} – {slot.end_time}
                            </p>
                          </td>

                          {activeWeekdays.map((day) => {
                            const cellKey = `${day}-${slot.start_time}`;
                            const matches = scopedEntries.filter(
                              (e) => e.weekday === day && e.start_time === slot.start_time
                            );
                            const isHighlighted = dragOverKey === cellKey;

                            return (
                              <td
                                key={cellKey}
                                onDragOver={(e) => {
                                  if (!canEditSchedule) return;
                                  e.preventDefault();
                                  setDragOverKey(cellKey);
                                }}
                                onDragLeave={() => setDragOverKey(null)}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  handleDropIntoSlot(day, slot.start_time, slot.end_time, false);
                                }}
                                className={`p-2 border-r border-slate-200 dark:border-slate-800/50 transition-colors min-h-[110px] ${
                                  isHighlighted
                                    ? isCollege
                                      ? 'bg-blue-500/15 ring-2 ring-inset ring-blue-500'
                                      : 'bg-violet-500/15 ring-2 ring-inset ring-violet-500'
                                    : ''
                                }`}
                              >
                                <div className="space-y-2">
                                  {matches.map((entry) => {
                                    const subj = getSubject(entry.subject_id);
                                    const room = getRoom(entry.room_id);
                                    const batch = getBatch(entry.batch_id);
                                    return (
                                      <div
                                        key={entry.id}
                                        draggable={canEditSchedule}
                                        onDragStart={() => setDraggedEntryId(entry.id)}
                                        onDragEnd={() => {
                                          setDraggedEntryId(null);
                                          setDragOverKey(null);
                                        }}
                                        className={`p-2.5 rounded-xl border transition-all space-y-1.5 ${
                                          entry.period_type === 'EXAM'
                                            ? 'bg-rose-500/10 border-rose-500/35'
                                            : isCollege
                                            ? 'bg-blue-500/10 border-blue-500/30'
                                            : 'bg-violet-500/10 border-violet-500/30'
                                        } ${canEditSchedule ? 'cursor-grab active:cursor-grabbing' : ''}`}
                                      >
                                        <div className="flex items-start justify-between gap-1">
                                          <span className={`font-mono text-[10px] font-bold ${accentText}`}>
                                            {subj?.code || entry.period_type} · {entry.period_type}
                                          </span>
                                          <div className="flex items-center gap-1 no-print">
                                            {canEditSchedule && (
                                              <GripVertical className="w-3 h-3 text-slate-400" />
                                            )}
                                          </div>
                                        </div>

                                        <p className="font-semibold text-slate-900 dark:text-white leading-snug">
                                          {entry.module_title || subj?.name || 'Scheduled Class'}
                                        </p>

                                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                          {batch?.code} · {room?.code || entry.room_id} ({entry.delivery_mode})
                                        </p>

                                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                          {entry.substitute_teacher_id ? (
                                            <span className="text-amber-600 dark:text-amber-300 font-semibold">
                                              Sub: {getTeacherName(entry.substitute_teacher_id)}
                                            </span>
                                          ) : (
                                            getTeacherName(entry.assigned_teacher_id)
                                          )}
                                        </p>

                                        <div className="flex items-center justify-between pt-1 border-t border-slate-200/70 dark:border-slate-700/50 text-[10px] font-mono">
                                          <span
                                            className={
                                              entry.schedule_status === 'PUBLISHED'
                                                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                                : entry.schedule_status === 'PENDING_APPROVAL'
                                                ? 'text-amber-600 dark:text-amber-300 font-semibold'
                                                : 'text-slate-500 dark:text-slate-400'
                                            }
                                          >
                                            {entry.schedule_status}
                                          </span>

                                          {canEditSchedule && (
                                            <div className="flex items-center gap-1.5 no-print">
                                              <button
                                                type="button"
                                                title="Assign Substitute"
                                                onClick={() => {
                                                  setSubstituteTarget(entry);
                                                  setSubstituteTeacherId(
                                                    allTeachers.find((t) => t.id !== entry.assigned_teacher_id)?.id || ''
                                                  );
                                                }}
                                                className="text-slate-500 hover:text-blue-500 cursor-pointer"
                                              >
                                                <UserCheck className="w-3 h-3" />
                                              </button>
                                              <button
                                                type="button"
                                                title="Edit Period"
                                                onClick={() => openCreateModal({ entry })}
                                                className="text-slate-500 hover:text-violet-500 cursor-pointer"
                                              >
                                                <Edit3 className="w-3 h-3" />
                                              </button>
                                              <button
                                                type="button"
                                                title="Remove Slot"
                                                onClick={() => handleDeleteEntry(entry.id)}
                                                className="text-slate-500 hover:text-rose-500 cursor-pointer"
                                              >
                                                <Trash2 className="w-3 h-3" />
                                              </button>
                                            </div>
                                          )}
                                        </div>

                                        {entry.meeting_link && (
                                          <a
                                            href={entry.meeting_link}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-violet-600 dark:text-violet-300 hover:underline no-print"
                                          >
                                            <Video className="w-3 h-3" /> Join Online Class
                                          </a>
                                        )}
                                      </div>
                                    );
                                  })}

                                  {matches.length === 0 && canEditSchedule && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openCreateModal({
                                          weekday: day,
                                          start_time: slot.start_time,
                                          end_time: slot.end_time,
                                        })
                                      }
                                      className="w-full py-4 rounded-xl border border-dashed border-slate-300 dark:border-slate-800 text-slate-400 hover:text-blue-500 hover:border-blue-500/40 text-[11px] flex items-center justify-center gap-1 cursor-pointer transition-colors no-print"
                                    >
                                      <Plus className="w-3 h-3" />
                                      <span>Add</span>
                                    </button>
                                  )}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}

                    {/* Additional custom-time entries not aligned cleanly to bell start_time */}
                    {scopedEntries
                      .filter(
                        (e) =>
                          !(activeTemplate?.periods_config || []).some(
                            (p) => !p.is_break && p.start_time === e.start_time
                          )
                      )
                      .map((extra) => {
                        const subj = getSubject(extra.subject_id);
                        const room = getRoom(extra.room_id);
                        const batch = getBatch(extra.batch_id);
                        return (
                          <tr
                            key={`custom-${extra.id}`}
                            className="border-b border-slate-200 dark:border-slate-800/70 bg-slate-50/40 dark:bg-[#050918]/40"
                          >
                            <td className="p-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                              Custom Slot · {extra.start_time}–{extra.end_time}
                            </td>
                            <td colSpan={activeWeekdays.length} className="p-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <span className={`font-mono font-bold mr-2 ${accentText}`}>
                                    {WEEKDAY_NAMES[extra.weekday]} · {subj?.code || extra.period_type}
                                  </span>
                                  <strong className="text-slate-900 dark:text-white">
                                    {extra.module_title || subj?.name}
                                  </strong>
                                  <span className="text-slate-500 dark:text-slate-400 ml-2">
                                    {batch?.code} · {room?.code} · {getTeacherName(extra.substitute_teacher_id || extra.assigned_teacher_id)}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2 font-mono">
                                  <span>{extra.schedule_status}</span>
                                  {canEditSchedule && (
                                    <button
                                      type="button"
                                      onClick={() => openCreateModal({ entry: extra })}
                                      className="text-blue-500 hover:underline cursor-pointer"
                                    >
                                      Edit
                                    </button>
                                  )}
                                </div>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Responsive Cards View */}
              <div className="md:hidden space-y-3">
                {scopedEntries.length === 0 ? (
                  <div className="glass-card rounded-2xl p-6 text-center text-xs text-slate-500">
                    No sessions match the selected filters.
                  </div>
                ) : (
                  scopedEntries.map((entry) => {
                    const subj = getSubject(entry.subject_id);
                    const room = getRoom(entry.room_id);
                    const batch = getBatch(entry.batch_id);
                    return (
                      <div key={entry.id} className="glass-card rounded-2xl p-4 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className={`font-mono font-bold ${accentText}`}>
                            {WEEKDAY_NAMES[entry.weekday]} · {entry.start_time}–{entry.end_time}
                          </span>
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            {entry.schedule_status}
                          </span>
                        </div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {entry.module_title || subj?.name}
                        </p>
                        <p className="text-slate-600 dark:text-slate-300">
                          {batch?.name} · Room {room?.code} ({entry.delivery_mode})
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">
                          Faculty/Trainer: {getTeacherName(entry.substitute_teacher_id || entry.assigned_teacher_id)}
                        </p>
                        {canEditSchedule && (
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 no-print">
                            <button
                              type="button"
                              onClick={() => {
                                setSubstituteTarget(entry);
                                setSubstituteTeacherId(
                                  allTeachers.find((t) => t.id !== entry.assigned_teacher_id)?.id || ''
                                );
                              }}
                              className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                            >
                              Substitute
                            </button>
                            <button
                              type="button"
                              onClick={() => openCreateModal({ entry })}
                              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${accentPrimary}`}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteEntry(entry.id)}
                              className="px-2.5 py-1 rounded-lg border border-rose-500/35 text-rose-500 font-semibold cursor-pointer"
                            >
                              Remove
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}

          {/* DAY VIEW */}
          {calendarView === 'DAY' && (
            <div className="glass-card print-card rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white">
                  {WEEKDAY_NAMES[selectedDay]} Detailed Timeline ({educationType})
                </h3>
                <div className="flex flex-wrap gap-1.5 no-print">
                  {activeWeekdays.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSelectedDay(d)}
                      className={`px-3 py-1 rounded-lg text-xs font-mono font-semibold cursor-pointer ${
                        selectedDay === d
                          ? accentPrimary
                          : 'bg-slate-100 dark:bg-[#050918] text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                {scopedEntries
                  .filter((e) => e.weekday === selectedDay)
                  .sort((a, b) => a.start_time.localeCompare(b.start_time))
                  .map((entry) => {
                    const subj = getSubject(entry.subject_id);
                    const room = getRoom(entry.room_id);
                    const batch = getBatch(entry.batch_id);
                    return (
                      <div
                        key={entry.id}
                        className="p-4 rounded-xl bg-slate-100/80 dark:bg-[#050918]/75 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 font-mono">
                            <span className={`font-bold ${accentText}`}>
                              {entry.start_time} – {entry.end_time}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span>{entry.period_type}</span>
                            <span className="text-slate-400">·</span>
                            <span>{entry.delivery_mode}</span>
                            <span className="text-slate-400">·</span>
                            <span>{entry.schedule_status}</span>
                          </div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white">
                            {subj?.code} — {entry.module_title || subj?.name}
                          </p>
                          <p className="text-slate-600 dark:text-slate-300">
                            Batch: {batch?.name} · Venue: {room?.name} · Teacher:{' '}
                            {getTeacherName(entry.substitute_teacher_id || entry.assigned_teacher_id)}
                            {entry.substitute_teacher_id ? ' (Substitute Active)' : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0 no-print">
                          {canEditSchedule && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setSubstituteTarget(entry);
                                  setSubstituteTeacherId(
                                    allTeachers.find((t) => t.id !== entry.assigned_teacher_id)?.id || ''
                                  );
                                }}
                                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                              >
                                Substitute
                              </button>
                              <button
                                type="button"
                                onClick={() => openCreateModal({ entry })}
                                className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${accentPrimary}`}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteEntry(entry.id)}
                                className="px-3 py-1.5 rounded-lg border border-rose-500/35 text-rose-500 font-semibold cursor-pointer"
                              >
                                Remove
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}

                {scopedEntries.filter((e) => e.weekday === selectedDay).length === 0 && (
                  <p className="text-xs text-slate-500 py-6 text-center">
                    No sessions scheduled on {WEEKDAY_NAMES[selectedDay]}.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* MONTH VIEW */}
          {calendarView === 'MONTH' && (
            <div className="glass-card print-card rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white">
                  {new Date(monthCursor.year, monthCursor.month, 1).toLocaleString('en-US', {
                    month: 'long',
                    year: 'numeric',
                  })}{' '}
                  — Monthly Academic &amp; Examination Calendar
                </h3>
                <div className="flex items-center gap-2 no-print">
                  <button
                    type="button"
                    onClick={() =>
                      setMonthCursor((m) =>
                        m.month === 0 ? { year: m.year - 1, month: 11 } : { year: m.year, month: m.month - 1 }
                      )
                    }
                    className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMonthCursor((m) =>
                        m.month === 11 ? { year: m.year + 1, month: 0 } : { year: m.year, month: m.month + 1 }
                      )
                    }
                    className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-2 text-xs">
                {ALL_DAYS.map((d) => (
                  <div key={d} className="text-center font-mono font-bold text-slate-500 py-1">
                    {d}
                  </div>
                ))}

                {buildMonthCells().map((cell, idx) => {
                  if (!cell) {
                    return <div key={`empty-${idx}`} className="min-h-[90px] rounded-xl bg-slate-100/40 dark:bg-[#050918]/30" />;
                  }
                  const holiday = activeTemplate?.holidays.find((h) => h.date === cell.dateStr);
                  const daySessions = holiday?.category === 'HOLIDAY'
                    ? []
                    : scopedEntries.filter((e) => {
                        if (e.recurrence_rule === 'ONE_TIME') return e.effective_date === cell.dateStr;
                        return e.weekday === cell.weekday;
                      });

                  return (
                    <div
                      key={cell.dateStr}
                      className={`min-h-[95px] p-2 rounded-xl border text-[11px] space-y-1 ${
                        holiday?.category === 'HOLIDAY'
                          ? 'bg-rose-500/10 border-rose-500/30'
                          : 'bg-slate-50/70 dark:bg-[#050918]/65 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono font-bold text-slate-700 dark:text-slate-300">
                        <span>{cell.dayNum}</span>
                        {holiday && <span className="text-[9px] text-rose-500">{holiday.category}</span>}
                      </div>

                      {holiday && <p className="text-[10px] text-rose-600 dark:text-rose-300 font-semibold">{holiday.title}</p>}

                      {daySessions.slice(0, 3).map((s) => (
                        <div
                          key={`${cell.dateStr}-${s.id}`}
                          className={`px-1.5 py-1 rounded text-[10px] truncate font-medium ${
                            s.period_type === 'EXAM' || s.period_type === 'ASSIGNMENT_DEADLINE'
                              ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200'
                              : isCollege
                              ? 'bg-blue-500/20 text-blue-800 dark:text-blue-200'
                              : 'bg-violet-500/20 text-violet-800 dark:text-violet-200'
                          }`}
                        >
                          {s.start_time} {getSubject(s.subject_id)?.code || s.period_type}
                        </div>
                      ))}
                      {daySessions.length > 3 && (
                        <p className="text-[10px] text-slate-400">+{daySessions.length - 3} more</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2 / 3 / 4: CURRICULUM, AVAILABILITY, TEMPLATES */}
      {workspace && (activeSubTab === 'curriculum' || activeSubTab === 'availability' || activeSubTab === 'templates') && (
        <CurriculumManagerPanel
          workspace={workspace}
          educationType={educationType}
          environment={environment}
          actorRole={roleUpper}
          canEdit={canEditSchedule}
          canEditTemplates={canEditTemplates}
          activeSubSection={activeSubTab}
          onWorkspaceUpdated={loadWorkspace}
          onStatusBanner={(type, text) => setBanner({ type, text })}
        />
      )}

      {/* TAB 5: CLASS SESSIONS & ATTENDANCE REGISTER */}
      {activeSubTab === 'sessions' && workspace && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="glass-card rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ClipboardCheck className={`w-4 h-4 ${accentText}`} />
              Conducted &amp; Scheduled Class Sessions ({workspace.class_sessions.length})
            </h3>
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1 text-xs">
              {workspace.class_sessions.map((ses) => {
                const subj = getSubject(ses.subject_id);
                const batch = getBatch(ses.batch_id);
                const room = getRoom(ses.room_id);
                return (
                  <div
                    key={ses.id}
                    className="p-3.5 rounded-xl bg-slate-100/80 dark:bg-[#050918]/75 border border-slate-200 dark:border-slate-800 space-y-1"
                  >
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className={`font-bold ${accentText}`}>
                        {ses.session_date} · {ses.start_time}–{ses.end_time}
                      </span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">{ses.status}</span>
                    </div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {subj?.code || ses.subject_id} — {ses.topic_covered}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      {batch?.code} · {room?.code} · {getTeacherName(ses.teacher_id)} ({ses.delivery_mode})
                    </p>
                  </div>
                );
              })}
            </div>

            {canEditSchedule && (
              <form
                onSubmit={handleCreateClassSession}
                className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs"
              >
                <select
                  value={sessionForm.timetable_entry_id || scopedEntries[0]?.id || ''}
                  onChange={(e) => setSessionForm({ ...sessionForm, timetable_entry_id: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 sm:col-span-2"
                >
                  {workspace.timetable_entries.map((te) => {
                    const subj = getSubject(te.subject_id);
                    return (
                      <option key={te.id} value={te.id}>
                        {te.education_type} · {te.weekday} {te.start_time} · {subj?.code || te.period_type} ({getBatch(te.batch_id)?.code})
                      </option>
                    );
                  })}
                </select>
                <input
                  type="date"
                  value={sessionForm.session_date}
                  onChange={(e) => setSessionForm({ ...sessionForm, session_date: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 font-mono"
                />
                <select
                  value={sessionForm.status}
                  onChange={(e) => setSessionForm({ ...sessionForm, status: e.target.value as any })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                >
                  <option value="COMPLETED">COMPLETED</option>
                  <option value="SCHEDULED">SCHEDULED</option>
                  <option value="SUBSTITUTED">SUBSTITUTED</option>
                  <option value="CANCELLED">CANCELLED</option>
                </select>
                <input
                  type="text"
                  required
                  placeholder="Topic covered in class / lab"
                  value={sessionForm.topic_covered}
                  onChange={(e) => setSessionForm({ ...sessionForm, topic_covered: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 sm:col-span-2"
                />
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-xl font-semibold sm:col-span-2 cursor-pointer ${accentPrimary}`}
                >
                  Log Timetable Class Session
                </button>
              </form>
            )}
          </div>

          <div className="glass-card rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <UserCheck className={`w-4 h-4 ${accentText}`} />
              Timetable Session Attendance Register ({workspace.attendance.length})
            </h3>
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1 text-xs">
              {workspace.attendance.map((att) => {
                const ses = workspace.class_sessions.find((s) => s.id === att.class_session_id);
                return (
                  <div
                    key={att.id}
                    className="p-3.5 rounded-xl bg-slate-100/80 dark:bg-[#050918]/75 border border-slate-200 dark:border-slate-800 space-y-1"
                  >
                    <div className="flex items-center justify-between font-mono text-[11px]">
                      <span className="font-bold text-slate-900 dark:text-white">{att.student_id}</span>
                      <span
                        className={`font-semibold ${
                          att.status === 'PRESENT'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : att.status === 'ABSENT'
                            ? 'text-rose-500'
                            : 'text-amber-500'
                        }`}
                      >
                        {att.status}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">
                      Session: {ses?.topic_covered || att.class_session_id}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      Marked by {att.marked_by} · {att.remarks || 'Standard check-in'}
                    </p>
                  </div>
                );
              })}
            </div>

            {canEditSchedule && (
              <form
                onSubmit={handleMarkSessionAttendance}
                className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs"
              >
                <select
                  value={attendanceForm.class_session_id || workspace.class_sessions[0]?.id || ''}
                  onChange={(e) => setAttendanceForm({ ...attendanceForm, class_session_id: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 sm:col-span-2"
                >
                  {workspace.class_sessions.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.session_date} {s.start_time} — {s.topic_covered}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Student ID (e.g. demo-st-1)"
                  value={attendanceForm.student_id}
                  onChange={(e) => setAttendanceForm({ ...attendanceForm, student_id: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 font-mono"
                />
                <select
                  value={attendanceForm.status}
                  onChange={(e) =>
                    setAttendanceForm({ ...attendanceForm, status: e.target.value as SessionAttendanceRecord['status'] })
                  }
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                >
                  <option value="PRESENT">PRESENT</option>
                  <option value="LATE">LATE</option>
                  <option value="EXCUSED">EXCUSED</option>
                  <option value="ABSENT">ABSENT</option>
                </select>
                <input
                  type="text"
                  placeholder="Remarks"
                  value={attendanceForm.remarks}
                  onChange={(e) => setAttendanceForm({ ...attendanceForm, remarks: e.target.value })}
                  className="bg-white dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 sm:col-span-2"
                />
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-xl font-semibold sm:col-span-2 cursor-pointer ${accentPrimary}`}
                >
                  Record Session Attendance
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: CHANGE HISTORY & STUDENT NOTIFICATIONS */}
      {activeSubTab === 'history' && workspace && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="glass-card rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <History className={`w-4 h-4 ${accentText}`} />
              Timetable Change History ({workspace.timetable_changes.length})
            </h3>
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1 text-xs">
              {workspace.timetable_changes.map((chg) => (
                <div
                  key={chg.id}
                  className="p-3.5 rounded-xl bg-slate-100/80 dark:bg-[#050918]/75 border border-slate-200 dark:border-slate-800 space-y-1"
                >
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className={`font-bold ${accentText}`}>{chg.action}</span>
                    <span className="text-slate-500">{chg.created_at.slice(0, 16).replace('T', ' ')}</span>
                  </div>
                  <p className="text-slate-800 dark:text-slate-200 font-medium">{chg.summary}</p>
                  <p className="text-slate-500 dark:text-slate-400">
                    Actor: {chg.changed_by_name} ({chg.changed_by_role})
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className={`w-4 h-4 ${accentText}`} />
              Student &amp; Batch Schedule Alerts ({workspace.schedule_notifications.length})
            </h3>
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1 text-xs">
              {workspace.schedule_notifications.map((n) => (
                <div
                  key={n.id}
                  className="p-3.5 rounded-xl bg-slate-100/80 dark:bg-[#050918]/75 border border-slate-200 dark:border-slate-800 space-y-1"
                >
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="text-emerald-600 dark:text-emerald-400 font-bold">{n.audience}</span>
                    <span className="text-slate-500">{n.created_at.slice(0, 16).replace('T', ' ')}</span>
                  </div>
                  <p className="font-semibold text-slate-900 dark:text-white">{n.title}</p>
                  <p className="text-slate-600 dark:text-slate-300">{n.message}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* CREATE / EDIT TIMETABLE ENTRY MODAL */}
      {entryModalOpen && workspace && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="w-full max-w-2xl bg-white dark:bg-[#080f24] border border-slate-200 dark:border-slate-700 rounded-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-serif font-bold text-slate-900 dark:text-white">
                {editingEntry ? 'Edit Scheduled Period' : `Create ${educationType} Timetable Entry`}
              </h3>
              <button type="button" onClick={() => setEntryModalOpen(false)} className="text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {dryRunConflicts && dryRunConflicts.length > 0 && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-700 dark:text-rose-300 space-y-1">
                <p className="font-bold">Conflict Diagnostics Detected:</p>
                {dryRunConflicts.map((c, idx) => (
                  <p key={idx}>• [{c.conflictType}] {c.message}</p>
                ))}
              </div>
            )}

            <form onSubmit={handleSaveEntry} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Course</label>
                <select
                  value={entryForm.course_id}
                  onChange={(e) => setEntryForm({ ...entryForm, course_id: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                >
                  {scopedCourses.map((c) => (
                    <option key={c.id} value={c.id}>{c.code} — {c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Student Batch</label>
                <select
                  value={entryForm.batch_id}
                  onChange={(e) => setEntryForm({ ...entryForm, batch_id: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                >
                  {scopedBatches.map((b) => (
                    <option key={b.id} value={b.id}>{b.code} — {b.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {isCollege ? 'Subject / Paper' : 'Module / Topic'}
                </label>
                <select
                  value={entryForm.subject_id}
                  onChange={(e) => setEntryForm({ ...entryForm, subject_id: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                >
                  {scopedSubjects.map((s) => (
                    <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  {isCollege ? 'Assigned Faculty' : 'Assigned Trainer'}
                </label>
                <select
                  value={entryForm.assigned_teacher_id}
                  onChange={(e) => setEntryForm({ ...entryForm, assigned_teacher_id: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                >
                  {scopedTeachers.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Classroom / Lab / Virtual</label>
                <select
                  value={entryForm.room_id}
                  onChange={(e) => setEntryForm({ ...entryForm, room_id: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                >
                  {workspace.classrooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} — {r.name} (Cap {r.capacity})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Weekday</label>
                <select
                  value={entryForm.weekday}
                  onChange={(e) => setEntryForm({ ...entryForm, weekday: e.target.value as WeekdayCode })}
                  className="w-full bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                >
                  {ALL_DAYS.map((d) => (
                    <option key={d} value={d}>{WEEKDAY_NAMES[d]}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Start Time</label>
                <input
                  type="time"
                  required
                  value={entryForm.start_time}
                  onChange={(e) => setEntryForm({ ...entryForm, start_time: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">End Time</label>
                <input
                  type="time"
                  required
                  value={entryForm.end_time}
                  onChange={(e) => setEntryForm({ ...entryForm, end_time: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Session Type</label>
                <select
                  value={entryForm.period_type}
                  onChange={(e) => setEntryForm({ ...entryForm, period_type: e.target.value as PeriodType })}
                  className="w-full bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                >
                  <option value="THEORY">THEORY</option>
                  <option value="PRACTICAL">PRACTICAL (Lab)</option>
                  <option value="TUTORIAL">TUTORIAL</option>
                  <option value="EXAM">EXAMINATION</option>
                  <option value="WORKSHOP">ACADEMY WORKSHOP</option>
                  <option value="ONLINE_LIVE">ONLINE LIVE</option>
                  <option value="ASSIGNMENT_DEADLINE">ASSIGNMENT DEADLINE</option>
                </select>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Delivery &amp; Recurrence</label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={entryForm.delivery_mode}
                    onChange={(e) => setEntryForm({ ...entryForm, delivery_mode: e.target.value as DeliveryMode })}
                    className="bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-2 text-slate-900 dark:text-slate-100"
                  >
                    <option value="OFFLINE">OFFLINE</option>
                    <option value="ONLINE">ONLINE</option>
                    <option value="HYBRID">HYBRID</option>
                  </select>
                  <select
                    value={entryForm.recurrence_rule}
                    onChange={(e) => setEntryForm({ ...entryForm, recurrence_rule: e.target.value as RecurrenceRule })}
                    className="bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-2 text-slate-900 dark:text-slate-100"
                  >
                    <option value="WEEKLY">WEEKLY</option>
                    <option value="BIWEEKLY">BIWEEKLY</option>
                    <option value="ONE_TIME">ONE_TIME</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Effective Date</label>
                <input
                  type="date"
                  value={entryForm.effective_date}
                  onChange={(e) => setEntryForm({ ...entryForm, effective_date: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Module / Exam Label (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Unit 3 Seminar / Mid-Term Paper"
                  value={entryForm.module_title}
                  onChange={(e) => setEntryForm({ ...entryForm, module_title: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Meeting Link (Online / Hybrid)</label>
                <input
                  type="url"
                  placeholder="https://meet.swanexa.ai/session"
                  value={entryForm.meeting_link}
                  onChange={(e) => setEntryForm({ ...entryForm, meeting_link: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 font-mono"
                />
              </div>

              {canApprovePublish && (
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Publication Status</label>
                  <select
                    value={entryForm.schedule_status}
                    onChange={(e) => setEntryForm({ ...entryForm, schedule_status: e.target.value as ScheduleStatus })}
                    className="w-full bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                  >
                    <option value="DRAFT">DRAFT</option>
                    <option value="PENDING_APPROVAL">PENDING_APPROVAL</option>
                    <option value="PUBLISHED">PUBLISHED</option>
                  </select>
                </div>
              )}

              <div className="sm:col-span-2 flex flex-wrap justify-between items-center gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={handleValidateDryRun}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                >
                  Check Server Overlaps
                </button>
                <button
                  type="submit"
                  disabled={savingEntry}
                  className={`px-5 py-2.5 rounded-xl font-semibold cursor-pointer ${accentPrimary}`}
                >
                  {savingEntry ? 'Validating & Saving...' : editingEntry ? 'Update Period' : 'Save Schedule Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SUBSTITUTE FACULTY MODAL */}
      {substituteTarget && workspace && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="w-full max-w-md bg-white dark:bg-[#080f24] border border-slate-200 dark:border-slate-700 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white">
                Substitute Faculty / Trainer Assignment
              </h3>
              <button type="button" onClick={() => setSubstituteTarget(null)} className="text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Slot: {WEEKDAY_NAMES[substituteTarget.weekday]} {substituteTarget.start_time}–{substituteTarget.end_time}. Server will verify zero overlap for the chosen substitute.
            </p>
            <form onSubmit={handleAssignSubstitute} className="space-y-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Select Available Substitute Teacher
                </label>
                <select
                  value={substituteTeacherId}
                  onChange={(e) => setSubstituteTeacherId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                >
                  <option value="">-- Clear Substitute Assignment --</option>
                  {allTeachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">Reason</label>
                <input
                  type="text"
                  value={substituteReason}
                  onChange={(e) => setSubstituteReason(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-[#050918] border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100"
                />
              </div>
              <button type="submit" className={`w-full py-2.5 rounded-xl font-semibold cursor-pointer ${accentPrimary}`}>
                Verify Availability &amp; Assign Substitute
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
