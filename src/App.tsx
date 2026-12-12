/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  SwanayaDatabase, User, Student, Course, Batch, Instructor, Invoice, 
  Lead, AdmissionApplication, Notification, AuditLog, AcademySettings, Project, ClassSchedule, Semester, Subject, FrontPageConfig 
} from './db/mockDb';
import { applyDocumentFavicon } from './utils/favicon';

import PublicLanding from './components/PublicLanding';
import RoleSwitcher from './components/RoleSwitcher';
import StudentPortfolioPublic from './components/StudentPortfolioPublic';
import AuthGateway from './components/AuthGateway';
import LibraryPortal from './components/LibraryPortal';
import CourseRegistrationPortal from './components/CourseRegistrationPortal';
import CourseSelectionPage from './components/CourseSelectionPage';
import CourseVerificationPortal from './components/CourseVerificationPortal';

import AdminPortal from './components/AdminPortal';
import InstructorPortal from './components/InstructorPortal';
import StudentPortal from './components/StudentPortal';
import FinancePortal from './components/FinancePortal';
import CounsellorPortal from './components/CounsellorPortal';
import CareerPortal from './components/CareerPortal';
import ParentPortal from './components/ParentPortal';
import SettingsAuditPortal from './components/SettingsAuditPortal';
import StudentAiAssistant from './components/StudentAiAssistant';
import PrincipalDashboard from './components/PrincipalDashboard';
import HodPortal from './components/HodPortal';
import TrainerPortal from './components/TrainerPortal';
import BusinessIntelligenceDashboard from './components/BusinessIntelligenceDashboard';

import MediaHubModule from './components/MediaHubModule';
import ExamRegistrationPortal from './components/ExamRegistrationPortal';
import ExaminationEngineModule from './components/ExaminationEngineModule';
import ExamAnnouncementsPortal from './components/ExamAnnouncementsPortal';
import ReviewsPortal from './components/ReviewsPortal';
import IndividualProfileModal, { IndividualProfileTarget } from './components/IndividualProfileModal';
import SwanexaLanding from './components/SwanexaLanding';
import EarlyAccessHub from './components/EarlyAccessHub';
import SuperAdminSaaSConsole from './components/SuperAdminSaaSConsole';
import CourseTimetableHub from './components/CourseTimetableHub';
import InstitutionOnboardingModal from './components/InstitutionOnboardingModal';
import AcademyDirectorDashboard from './components/AcademyDirectorDashboard';
import BonafideLettersPortal from './components/BonafideLettersPortal';
import ExamSeatLocatorPortal from './components/ExamSeatLocatorPortal';
import PublicQrCampusNavigator from './components/PublicQrCampusNavigator';
import SemesterPlannerPortal from './components/SemesterPlannerPortal';
import EventsVenuesPortal from './components/EventsVenuesPortal';
import CourseSyllabusCreatorPortal from './components/CourseSyllabusCreatorPortal';
import MarksResultsPortal from './components/MarksResultsPortal';
import { PrincipalApprovalCenter } from './components/PrincipalApprovalCenter';
import { SystemOptimisationCenter } from './components/SystemOptimisationCenter';
import { EcosystemHubPortal } from './components/EcosystemHubPortal';
import FacultyOsPortal from './components/FacultyOsPortal';
import DjangoMigrationPortal from './components/DjangoMigrationPortal';
import { TrialRequestModal, QuoteEnquiryModal, InstitutionLoginModal } from './components/SwanexaModals';
import type { Tenant } from './types/saas';
import type { EarlyAccessTrack } from './types/earlyAccess';
import {
  SYNTHETIC_DEMO_TENANT,
  EARLY_ACCESS_COLLEGE_TENANT,
  EARLY_ACCESS_ACADEMY_TENANT,
} from './db/tenantSeed';
import { setAuthToken, getAuthToken } from './utils/authSession';
import { clearPocketBaseSession } from './lib/pocketbaseClient';

import {
  Home,
  Users,
  BookOpen,
  Layers,
  ClipboardCheck,
  FileText,
  Star,
  Briefcase,
  DollarSign,
  Settings,
  ShieldCheck,
  Bell,
  LogOut,
  Menu,
  X,
  ArrowLeft,
  ArrowUpRight,
  Sparkles,
  GraduationCap,
  CheckCircle2,
  AlertTriangle,
  Film,
  Megaphone,
  Building2,
  BarChart3,
  Wrench,
  Bot,
  Calendar,
  CalendarRange,
  RotateCcw,
  Download,
  MessageSquare,
  FileSignature,
  MapPin,
  Cpu,
  Globe,
  Award,
  QrCode,
  Server,
} from 'lucide-react';
import { useAuth } from './components/FirebaseAuthProvider';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, auth } from './firebase';
import { signOut } from 'firebase/auth';

export default function App() {
  // Initialize standard local db on boot
  useEffect(() => {
    SwanayaDatabase.init();
    const savedFrontPage = SwanayaDatabase.get<FrontPageConfig>('frontPageConfig');
    applyDocumentFavicon(savedFrontPage?.faviconUrl);
  }, []);

  // Multi-Tenant SWANEXA AI active tenant
  const [activeTenant, setActiveTenant] = useState<Tenant | null>(() => SwanayaDatabase.getActiveTenant());

  // SaaS Conversion Modals State
  const [isTrialModalOpen, setIsTrialModalOpen] = useState(false);
  const [isQuoteModalOpen, setIsQuoteModalOpen] = useState(false);
  const [prefilledQuotePlan, setPrefilledQuotePlan] = useState<string | undefined>(undefined);
  const [isInstitutionLoginOpen, setIsInstitutionLoginOpen] = useState(false);
  const [isOnboardingModalOpen, setIsOnboardingModalOpen] = useState(false);
  const [loginTargetTenantId, setLoginTargetTenantId] = useState<string | undefined>(undefined);

  // Check if a module is activated in the current tenant workspace
  const isModuleActive = (moduleId: string): boolean => {
    if (!activeTenant?.activatedModules || activeTenant.activatedModules.length === 0) {
      return true;
    }
    return activeTenant.activatedModules.includes(moduleId);
  };

  // Application general views
  // 'landing' | 'early-access' | 'college-website' | 'login' | 'portfolio' | 'portal' | 'course-selection' | 'super-admin' | 'public-qr'
  const [qrNavParams, setQrNavParams] = useState<{
    tenantId: string;
    nodeId?: string;
    qrSlug?: string;
    regNo?: string;
  }>(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      return {
        tenantId: sp.get('tenant') || 'ten-demo-sandbox',
        nodeId: sp.get('node') || undefined,
        qrSlug: sp.get('qr') || undefined,
        regNo: sp.get('reg') || undefined,
      };
    }
    return { tenantId: 'ten-demo-sandbox' };
  });

  const [currentView, setCurrentView] = useState<
    'landing' | 'early-access' | 'college-website' | 'login' | 'portfolio' | 'portal' | 'course-selection' | 'super-admin' | 'public-qr'
  >(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('nav') === '1' || sp.get('qr')) {
        return 'public-qr';
      }
    }
    return 'landing';
  });
  const [earlyAccessSessionId, setEarlyAccessSessionId] = useState<string | null>(null);
  const [sandboxResetBusy, setSandboxResetBusy] = useState(false);
  const [courseSelectionOrigin, setCourseSelectionOrigin] = useState<'landing' | 'login' | 'college-website'>('landing');
  const [preselectedCourseId, setPreselectedCourseId] = useState<string>('');
  const [authInitialMode, setAuthInitialMode] = useState<'signin' | 'register'>('signin');
  
  // Parameterized sub-view states
  const [selectedPortfolioStudent, setSelectedPortfolioStudent] = useState<Student | null>(null);

  // Individual Profile Modal State
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [profileTarget, setProfileTarget] = useState<IndividualProfileTarget | null>(null);
  const [profileInitialEditMode, setProfileInitialEditMode] = useState(false);

  const handleOpenProfileModal = (target: IndividualProfileTarget, editMode = false) => {
    setProfileTarget(target);
    setProfileInitialEditMode(editMode);
    setIsProfileModalOpen(true);
  };

  // Quick-Access Modal States (New focused features!)
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false);
  const [isSchedModalOpen, setIsSchedModalOpen] = useState(false);

  // Fast Student Enrollment Form State & Capacity Verification
  const [fastStudent, setFastStudent] = useState({
    name: '',
    email: '',
    phone: '',
    courseId: 'c-1',
    batchId: 'b-1'
  });
  const [enrollSuccess, setEnrollSuccess] = useState(false);
  const [fastEnrollOverrideConfirmed, setFastEnrollOverrideConfirmed] = useState(false);
  const [fastEnrollCapacityWarning, setFastEnrollCapacityWarning] = useState<string | null>(null);

  // Reactive DB states for quick modals
  const [batchesList, setBatchesList] = useState<Batch[]>(() => SwanayaDatabase.get<Batch[]>("batches"));
  const [studentsList, setStudentsList] = useState<Student[]>(() => SwanayaDatabase.get<Student[]>("students"));
  const [coursesList, setCoursesList] = useState<Course[]>(() => SwanayaDatabase.get<Course[]>("courses"));
  const [subjectsList, setSubjectsList] = useState<Subject[]>(() => SwanayaDatabase.get<Subject[]>("subjects"));

  // Fast Batch Scheduler Form State
  const [fastSchedule, setFastSchedule] = useState({
    courseId: 'c-1',
    batchId: 'b-1',
    subjectId: 'sub-101',
    date: '2026-10-05',
    startTime: '10:00 AM',
    endTime: '01:00 PM',
    room: 'Lab Alpha (2nd Floor)',
    type: 'HYBRID' as 'PHYSICAL' | 'ONLINE' | 'HYBRID' | 'WORKSHOP' | 'LAB' | 'HACKATHON'
  });
  const [scheduleSuccess, setScheduleSuccess] = useState(false);

  // Report Export State
  const [exportingReport, setExportingReport] = useState(false);
  const [reportSuccess, setReportSuccess] = useState(false);
  const [reportDepartment, setReportDepartment] = useState('all');
  const [reportStartDate, setReportStartDate] = useState('2026-01-01');
  const [reportEndDate, setReportEndDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [reportTemplate, setReportTemplate] = useState('summary');

  // Auth integration
  const { profile, loading: authLoading, isAdmin } = useAuth();

  // Users & Active User states (Requires authentication on login first)
  const [users, setUsers] = useState<User[]>(() => SwanayaDatabase.get<User[]>("users"));
  const [activeUser, setActiveUser] = useState<User | null>(null);

  useEffect(() => {
    if (profile) {
      setActiveUser(profile as User);
    } else {
      setActiveUser(null);
    }
  }, [profile]);

  // Re-fetch reactive states to update widgets instantly across CRUDs
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const handleRefreshAllData = () => {
    setRefreshTrigger(prev => prev + 1);
  };

  useEffect(() => {
    setBatchesList(SwanayaDatabase.get<Batch[]>("batches"));
    setStudentsList(SwanayaDatabase.get<Student[]>("students"));
    setCoursesList(SwanayaDatabase.get<Course[]>("courses"));
    setSubjectsList(SwanayaDatabase.get<Subject[]>("subjects"));
  }, [refreshTrigger, isEnrollModalOpen, isSchedModalOpen]);

  // Submit Fast Student Enrollment
  const handleFastEnrollSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fastStudent.name || !fastStudent.email) return;

    // Check target batch capacity
    const curBatches = SwanayaDatabase.get<Batch[]>("batches");
    const curStudents = SwanayaDatabase.get<Student[]>("students");
    const targetBatch = curBatches.find(b => b.id === fastStudent.batchId);
    const enrolledCount = curStudents.filter(s => s.batchId === fastStudent.batchId && s.status !== 'INACTIVE').length;
    const maxCapacity = targetBatch?.maxCapacity ?? 30;

    if (enrolledCount >= maxCapacity && !fastEnrollOverrideConfirmed) {
      setFastEnrollCapacityWarning(`⚠️ Target Batch Full: ${targetBatch?.name || 'Selected batch'} has reached its capacity limit of ${maxCapacity} students (${enrolledCount}/${maxCapacity} filled). Please check the confirmation box below to proceed.`);
      return;
    }

    setFastEnrollCapacityWarning(null);
    setEnrollSuccess(true);
    setTimeout(() => {
      const listStudents = SwanayaDatabase.get<Student[]>("students");
      const listUsers = SwanayaDatabase.get<User[]>("users");
      const listSems = SwanayaDatabase.get<Semester[]>("semesters");

      const studentIdCode = `SMA-2026-${Math.floor(100 + Math.random() * 900)}`;
      const admissionNum = `ADM-2026-${Math.floor(1000 + Math.random() * 9000)}`;
      const targetSem = listSems.find(s => s.courseId === fastStudent.courseId)?.id || 's-1-1';

      const newStudent: Student = {
        id: `stud-${Date.now()}`,
        studentId: studentIdCode,
        admissionNumber: admissionNum,
        userId: `usr-${Date.now()}`,
        name: fastStudent.name,
        email: fastStudent.email,
        phone: fastStudent.phone || '+91 94460 11223',
        guardianName: 'Self / Guardian',
        guardianPhone: '+91 94460 00000',
        academicBackground: 'Fast Enrollment Entry',
        avatarUrl: `https://api.dicebear.com/7.x/avataaars/svg?seed=${fastStudent.name}`,
        status: 'ACTIVE',
        courseId: fastStudent.courseId,
        batchId: fastStudent.batchId,
        semesterId: targetSem,
        enrollmentDate: new Date().toISOString().split('T')[0],
        skills: ['Fast Track'],
        projectsCount: 0,
        certificatesCount: 0,
        attendancePercentage: 100,
        outstandingBalance: 145000,
        careerReadinessScore: 40
      };

      const newUser: User = {
        id: newStudent.userId,
        email: fastStudent.email,
        name: fastStudent.name,
        role: 'STUDENT',
        avatarUrl: newStudent.avatarUrl,
        status: 'ACTIVE',
        createdAt: newStudent.enrollmentDate
      };

      SwanayaDatabase.set("students", [...listStudents, newStudent]);
      SwanayaDatabase.set("users", [...listUsers, newUser]);

      SwanayaDatabase.log(activeUser?.email || 'admin@swanayamedia.com', activeUser?.name || 'Administrator', "STUDENT_FAST_ENROLL", `Fast Enroll: ${fastStudent.name}`);
      
      setEnrollSuccess(false);
      setIsEnrollModalOpen(false);
      setFastStudent({ name: '', email: '', phone: '', courseId: 'c-1', batchId: 'b-1' });
      handleRefreshAllData();
    }, 1500);
  };

  // Submit Fast Class Batch Scheduling
  const handleFastScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setScheduleSuccess(true);
    setTimeout(() => {
      const listClasses = SwanayaDatabase.get<ClassSchedule[]>("classes");
      
      const newClass: ClassSchedule = {
        id: `cls-${Date.now()}`,
        courseId: fastSchedule.courseId,
        batchId: fastSchedule.batchId,
        subjectId: fastSchedule.subjectId,
        instructorId: 'inst-1', // Default instructor
        date: fastSchedule.date,
        startTime: fastSchedule.startTime,
        endTime: fastSchedule.endTime,
        room: fastSchedule.room,
        meetingLink: fastSchedule.type === 'ONLINE' || fastSchedule.type === 'HYBRID' ? 'https://zoom.us/j/944600123' : undefined,
        type: fastSchedule.type
      };

      SwanayaDatabase.set("classes", [...listClasses, newClass]);
      SwanayaDatabase.log(activeUser?.email || 'admin@swanayamedia.com', activeUser?.name || 'Administrator', "BATCH_FAST_SCHEDULE", `Scheduled Hour/Class for subject: ${fastSchedule.subjectId}`);
      
      setScheduleSuccess(false);
      setIsSchedModalOpen(false);
      setScheduleSuccess(false);
      handleRefreshAllData();
    }, 1500);
  };

  // Submit Fast Report Export
  const handleExportReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setExportingReport(true);
    setTimeout(() => {
      setExportingReport(false);
      setReportSuccess(true);
      SwanayaDatabase.log(
        activeUser?.email || 'admin@swanayamedia.com',
        activeUser?.name || 'Administrator',
        "REPORT_FAST_EXPORT",
        `Generated academic ledger summary PDF (Template: ${reportTemplate}, Department: ${reportDepartment}, Period: ${reportStartDate} to ${reportEndDate})`
      );
      setTimeout(() => {
        setReportSuccess(false);
        setIsReportModalOpen(false);
      }, 2000);
    }, 1500);
  };

  // Synchronize users and active student/instructor contexts
  const [students, setStudents] = useState<Student[]>([]);
  const [instructors, setInstructors] = useState<Instructor[]>([]);
  const [settings, setSettings] = useState<AcademySettings>(() => SwanayaDatabase.get<AcademySettings>("settings"));
  const [notifications, setNotifications] = useState<Notification[]>([]);

  useEffect(() => {
    setStudents(SwanayaDatabase.get<Student[]>("students"));
    setInstructors(SwanayaDatabase.get<Instructor[]>("instructors"));
    setSettings(SwanayaDatabase.get<AcademySettings>("settings"));
    setUsers(SwanayaDatabase.get<User[]>("users"));
    
    // Real-time synchronization of notifications across devices
    let unsubscribeNotifs: (() => void) | null = null;
    
    // Always initialize notifications from local database
    const localNotifs = SwanayaDatabase.get<Notification[]>("notifications") || [];
    setNotifications(localNotifs);

    if (auth.currentUser && activeUser) {
      try {
        const isUserAdmin = isAdmin || activeUser.role === 'SUPER_ADMIN' || activeUser.role === 'MD' || activeUser.role === 'PRINCIPAL';
        const q = isUserAdmin
          ? query(collection(db, "notifications"))
          : query(collection(db, "notifications"), where('userId', '==', auth.currentUser.uid));

        unsubscribeNotifs = onSnapshot(q, (snapshot) => {
          if (!snapshot.empty) {
            const list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Notification));
            setNotifications(list);
          }
        }, (error) => {
          // Gracefully handle permission errors when using local demo profiles
          console.warn("Notifications sync notice (using local data store):", error.message);
          setNotifications(SwanayaDatabase.get<Notification[]>("notifications") || []);
        });
      } catch (err: any) {
        console.warn("Notifications listener setup skipped:", err?.message);
      }
    } else if (!activeUser) {
      setNotifications([]);
    }

    return () => {
      if (unsubscribeNotifs) unsubscribeNotifs();
    };
  }, [activeUser, refreshTrigger, isAdmin]);

  // Find respective active student or instructor object matching active logged in user
  const activeStudentProfile = activeUser ? (students.find(s => s.userId === activeUser.id) || students[0]) : null;
  const activeInstructorProfile = activeUser ? (instructors.find(i => i.userId === activeUser.id) || instructors[0]) : null;

  // CRM submissions triggers from landing form & course selection page
  const handleApplyFromLanding = (leadData: {
    name: string;
    email: string;
    phone: string;
    courseId: string;
    qualification: string;
    preferredBatch: string;
    message: string;
    levelFilter?: string;
    studyMode?: 'HYBRID' | 'PHYSICAL' | 'ONLINE';
    preferredSchedule?: string;
    experienceLevel?: string;
    careerTrack?: string;
  }) => {
    // Write new Application Record with Department & MD verification defaults
    const apps = SwanayaDatabase.get<AdmissionApplication[]>("applications");
    const newApp: AdmissionApplication = {
      id: `app-${Date.now()}`,
      name: leadData.name,
      email: leadData.email,
      phone: leadData.phone,
      courseId: leadData.courseId,
      qualification: leadData.qualification,
      preferredBatch: leadData.preferredBatch,
      message: leadData.message,
      levelFilter: leadData.levelFilter,
      studyMode: leadData.studyMode,
      preferredSchedule: leadData.preferredSchedule,
      experienceLevel: leadData.experienceLevel,
      careerTrack: leadData.careerTrack,
      status: 'NEW',
      leadSource: leadData.careerTrack ? 'Course Selection Page' : 'Website Application Form',
      createdAt: new Date().toISOString().split('T')[0],
      departmentVerificationStatus: 'PENDING',
      mdVerificationStatus: 'PENDING_MD',
    };
    SwanayaDatabase.set("applications", [newApp, ...apps]);

    // Write new Lead Record in CRM pipeline
    const leads = SwanayaDatabase.get<Lead[]>("leads");
    const newLead: Lead = {
      id: `ld-${Date.now()}`,
      name: leadData.name,
      email: leadData.email,
      phone: leadData.phone,
      courseId: leadData.courseId,
      source: newApp.leadSource,
      status: 'NEW',
      notes: leadData.message || 'Submitted online admission form.',
      assignedTo: 'usr-counsel',
      createdAt: newApp.createdAt
    };
    SwanayaDatabase.set("leads", [newLead, ...leads]);

    // Send system notifications to Counsellors and MD
    const notificationsList = SwanayaDatabase.get<Notification[]>("notifications");
    const timestampStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const counselNotif: Notification = {
      id: `not-${Date.now()}`,
      userId: 'usr-counsel',
      title: 'New Course Selection Verification Request',
      message: `${leadData.name} submitted course selection options for ${leadData.preferredBatch}.`,
      type: 'INFO',
      read: false,
      createdAt: timestampStr
    };
    const mdNotif: Notification = {
      id: `not-md-${Date.now()}`,
      userId: 'usr-md',
      title: 'Course Selection Awaiting Department & MD Verification',
      message: `${leadData.name} selected course ${leadData.courseId} (${leadData.studyMode || 'HYBRID'}).`,
      type: 'INFO',
      read: false,
      createdAt: timestampStr
    };
    SwanayaDatabase.set("notifications", [counselNotif, mdNotif, ...notificationsList]);

    SwanayaDatabase.log("guest@swanaya.com", leadData.name, "COURSE_SELECTION_SUBMITTED", `Course: ${leadData.courseId} (${leadData.preferredBatch})`);
    handleRefreshAllData();
  };

  // Navigation Sidemenu logic (Dynamic depending on active role)
  // 'overview' | 'students' | 'courses' | 'curriculum' | 'attendance' | 'assignments' | 'projects' | 'finance' | 'cRM' | 'career' | 'settings' | 'media'
  const [activePortalTab, setActivePortalTab] = useState<string>('overview');

  // Triggered when RoleSwitcher or login changes user context
  const handleSelectUser = (user: User, tenantContext?: Tenant | null) => {
    const resolvedTenant = tenantContext || activeTenant;
    setActiveUser(user);
    if (
      resolvedTenant?.id === 'ten-demo-sandbox' ||
      resolvedTenant?.id === 'ten-early-college' ||
      resolvedTenant?.id === 'ten-early-academy' ||
      user.isDemo
    ) {
      fetch('/api/auth/demo-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: user.role, tenantId: resolvedTenant?.id }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (data?.ok && data?.token) {
            setAuthToken(data.token);
          }
        })
        .catch(() => {});
    }
    if (user.role === 'MD' && resolvedTenant?.educationType === 'ACADEMY') {
      setActivePortalTab('academy-director-desk');
    } else if (user.role === 'PRINCIPAL') {
      setActivePortalTab('principal-desk');
    } else if (user.role === 'HOD') {
      setActivePortalTab('hod-desk');
    } else if (user.role === 'EXAM_CONTROLLER') {
      setActivePortalTab('exam-seat-locator');
    } else if (user.role === 'COURSE_DIRECTOR') {
      setActivePortalTab('course-syllabus-creator');
    } else if (user.role === 'TUTOR') {
      setActivePortalTab('bonafide-letters');
    } else if (user.role === 'OFFICE_STAFF') {
      setActivePortalTab('facultyos');
    } else if (user.role === 'EVENT_COORDINATOR') {
      setActivePortalTab('events-venues');
    } else if (user.role === 'EMPLOYER') {
      setActivePortalTab('ecosystem-hub');
    } else if (user.role === 'TRAINER') {
      setActivePortalTab('trainer-desk');
    } else if (user.role === 'STUDENT' || user.role === 'ALUMNI') {
      setActivePortalTab('student');
    } else if (user.role === 'INSTRUCTOR') {
      setActivePortalTab('attendance');
    } else if (user.role === 'FINANCE') {
      setActivePortalTab('finance');
    } else if (user.role === 'COUNSELLOR') {
      setActivePortalTab('cRM');
    } else if (user.role === 'CAREER') {
      setActivePortalTab('career');
    } else if (user.role === 'PARENT') {
      setActivePortalTab('parent');
    } else {
      setActivePortalTab('overview');
    }
  };

  // Track active module visits during Early Access sandbox sessions
  useEffect(() => {
    if (currentView !== 'portal' || !earlyAccessSessionId || !activePortalTab) return;
    fetch(`/api/early-access/sessions/${earlyAccessSessionId}/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ module: activePortalTab }),
    }).catch(() => {});
  }, [currentView, earlyAccessSessionId, activePortalTab]);

  // Notification clear action
  const handleMarkNotificationsRead = () => {
    if (!activeUser) return;
    const list = SwanayaDatabase.get<Notification[]>("notifications");
    const updated = list.map(n => n.userId === activeUser.id || activeUser.role === 'SUPER_ADMIN' ? { ...n, read: true } : n);
    SwanayaDatabase.set("notifications", updated);
    handleRefreshAllData();
  };

  // Mobile menu expand
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);

  // Switch or launch isolated tenant workspace
  const handleTenantLaunch = (tenant: Tenant, role = 'ADMIN', userOverride?: User) => {
    SwanayaDatabase.setActiveTenant(tenant);
    setActiveTenant(tenant);
    const usersInTenant = SwanayaDatabase.get<User[]>('users') || [];
    let targetUser = userOverride || usersInTenant.find(u => u.role === role);
    if (!targetUser) {
      targetUser = usersInTenant[0] || {
        id: `usr-${tenant.id}-${role.toLowerCase()}`,
        name: `${tenant.institutionName} ${role === 'STUDENT' ? 'Scholar' : 'Administrator'}`,
        email: `admin@${tenant.slug}.edu.in`,
        role: role as any,
        tenantId: tenant.id,
        status: 'ACTIVE',
        createdAt: new Date().toISOString().split('T')[0],
      };
    }
    handleSelectUser(targetUser, tenant);
    setCurrentView('portal');
    handleRefreshAllData();
  };

  // Passwordless Direct Early Access Launcher (College ERP or Academy ERP)
  const handleLaunchEarlyAccessWorkspace = async (track: EarlyAccessTrack, role?: string) => {
    const targetTenant =
      track === 'ACADEMY' ? EARLY_ACCESS_ACADEMY_TENANT : EARLY_ACCESS_COLLEGE_TENANT;
    const targetRole = role || (track === 'ACADEMY' ? 'MD' : 'PRINCIPAL');

    try {
      const res = await fetch('/api/early-access/sessions/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          track,
          role: targetRole,
          tenantId: targetTenant.id,
          entrySource: 'early-access-hub',
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setAuthToken(data.token || null);
        if (data.session?.id) {
          setEarlyAccessSessionId(data.session.id);
        }
      }
    } catch {
      // Fallback gracefully to offline sandbox seeding below
    }

    SwanayaDatabase.setActiveTenant(targetTenant);
    setActiveTenant(targetTenant);
    const sandboxUsers = SwanayaDatabase.get<User[]>('users') || [];
    const matchingUser = sandboxUsers.find((u) => u.role === targetRole);
    const demoUser: User = matchingUser || {
      id: `ea-${track.toLowerCase()}-${targetRole.toLowerCase()}`,
      username: `ea.${targetRole.toLowerCase()}`,
      email: `${targetRole.toLowerCase()}@${targetTenant.slug}.swanexa.edu`,
      name: `${targetRole} (${track} Early Access)`,
      role: targetRole as any,
      tenantId: targetTenant.id,
      status: 'ACTIVE',
      isVerified: true,
      isDemo: true,
      createdAt: new Date().toISOString().split('T')[0],
    };
    handleTenantLaunch(targetTenant, targetRole, { ...demoUser, isDemo: true });
  };

  // Reset isolated sandbox state on client + backend without affecting production records
  const handleResetSandboxWorkspace = async (targetTenantId?: string): Promise<boolean> => {
    setSandboxResetBusy(true);
    try {
      const res = await fetch('/api/early-access/workspace/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tenantId: targetTenantId || '' }),
      });

      if (targetTenantId) {
        const tenantMap: Record<string, Tenant> = {
          [EARLY_ACCESS_COLLEGE_TENANT.id]: EARLY_ACCESS_COLLEGE_TENANT,
          [EARLY_ACCESS_ACADEMY_TENANT.id]: EARLY_ACCESS_ACADEMY_TENANT,
          [SYNTHETIC_DEMO_TENANT.id]: SYNTHETIC_DEMO_TENANT,
        };
        if (tenantMap[targetTenantId]) {
          SwanayaDatabase.resetSandboxWorkspace(tenantMap[targetTenantId]);
        }
      } else {
        SwanayaDatabase.resetSandboxWorkspace(EARLY_ACCESS_COLLEGE_TENANT);
        SwanayaDatabase.resetSandboxWorkspace(EARLY_ACCESS_ACADEMY_TENANT);
        SwanayaDatabase.resetSandboxWorkspace(SYNTHETIC_DEMO_TENANT);
      }

      handleRefreshAllData();
      return res.ok;
    } catch {
      return false;
    } finally {
      setSandboxResetBusy(false);
    }
  };

  // Export isolated sandbox workspace snapshot as downloadable JSON
  const handleExportDemoSnapshot = () => {
    if (!activeTenant) return;
    const allowedIds = new Set(['ten-early-college', 'ten-early-academy', 'ten-demo-sandbox']);
    if (!allowedIds.has(activeTenant.id) && !activeUser?.isDemo) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      environment: 'EARLY_ACCESS_DEMO_SANDBOX',
      tenant: activeTenant,
      courses: SwanayaDatabase.get('courses'),
      subjects: SwanayaDatabase.get('subjects'),
      projects: SwanayaDatabase.get('projects'),
      batches: SwanayaDatabase.get('batches'),
      classes: SwanayaDatabase.get('classes'),
      invoices: SwanayaDatabase.get('invoices'),
      settings: SwanayaDatabase.get('settings'),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `swannexa-demo-snapshot-${activeTenant.institutionCode.toLowerCase()}-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  // One-click Synthetic Demo Sandbox Launcher from Landing / Interactive Demo
  const handleLaunchDemoRole = async (role: string) => {
    await handleLaunchEarlyAccessWorkspace('COLLEGE', role);
  };

  // Render main core layout depending on current overall navigation view
  if (currentView === 'public-qr') {
    return (
      <PublicQrCampusNavigator
        tenantId={qrNavParams.tenantId}
        initialNodeId={qrNavParams.nodeId}
        initialQrSlug={qrNavParams.qrSlug}
        initialRegNo={qrNavParams.regNo}
        onExitToPortal={() => {
          if (typeof window !== 'undefined' && window.location.search) {
            window.history.replaceState({}, '', window.location.pathname);
          }
          setCurrentView(activeUser ? 'portal' : 'landing');
        }}
      />
    );
  }

  if (currentView === 'early-access') {
    return (
      <div className="min-h-screen bg-[#050918] text-slate-100 flex flex-col font-sans">
        <EarlyAccessHub
          activeSessionId={earlyAccessSessionId}
          onBackToLanding={() => setCurrentView('landing')}
          onOpenInstitutionLogin={() => setIsInstitutionLoginOpen(true)}
          onLaunchWorkspace={handleLaunchEarlyAccessWorkspace}
          onResetSandbox={handleResetSandboxWorkspace}
        />
        <InstitutionLoginModal
          isOpen={isInstitutionLoginOpen}
          initialTenantId={loginTargetTenantId}
          onClose={() => setIsInstitutionLoginOpen(false)}
          onLoginSuccess={(tenant, role, user) => {
            handleTenantLaunch(tenant, role, user);
          }}
          onOpenSuperAdminConsole={() => setCurrentView('super-admin')}
          onOpenManualAuthGateway={(mode = 'signin') => {
            setIsInstitutionLoginOpen(false);
            setAuthInitialMode(mode);
            setCurrentView('login');
          }}
        />
      </div>
    );
  }

  if (currentView === 'course-selection') {
    return (
      <CourseSelectionPage
        initialCourseId={preselectedCourseId}
        originView={courseSelectionOrigin}
        onBack={() => setCurrentView(courseSelectionOrigin)}
        onNavigateToPortal={() => {
          setAuthInitialMode('signin');
          setCurrentView(activeUser ? 'portal' : 'login');
        }}
        onConfirmForRegistration={(courseId) => {
          setPreselectedCourseId(courseId);
          setAuthInitialMode('register');
          setCurrentView('login');
        }}
        onApplyLead={handleApplyFromLanding}
      />
    );
  }

  // SWANEXA SUPER ADMIN MULTI-TENANT MANAGEMENT CONSOLE
  if (currentView === 'super-admin') {
    return (
      <div className="min-h-screen bg-[#07090E] text-slate-100 flex flex-col font-sans">
        <SuperAdminSaaSConsole
          onBackToLanding={() => setCurrentView('landing')}
          onLaunchTenantWorkspace={(tenant) => {
            handleTenantLaunch(tenant, 'ADMIN');
          }}
        />
        <TrialRequestModal
          isOpen={isTrialModalOpen}
          onClose={() => setIsTrialModalOpen(false)}
        />
        <QuoteEnquiryModal
          isOpen={isQuoteModalOpen}
          onClose={() => setIsQuoteModalOpen(false)}
        />
        <InstitutionLoginModal
          isOpen={isInstitutionLoginOpen}
          initialTenantId={loginTargetTenantId}
          onClose={() => setIsInstitutionLoginOpen(false)}
          onLoginSuccess={(tenant, role, user) => {
            handleTenantLaunch(tenant, role, user);
          }}
          onOpenSuperAdminConsole={() => setCurrentView('super-admin')}
          onOpenManualAuthGateway={(mode = 'signin') => {
            setIsInstitutionLoginOpen(false);
            setAuthInitialMode(mode);
            setCurrentView('login');
          }}
        />
      </div>
    );
  }

  // SWANNEXA AI FLAGSHIP B2B SAAS LANDING PAGE
  if (currentView === 'landing') {
    return (
      <div className="min-h-screen bg-[#050918] text-slate-100 flex flex-col font-sans">
        <SwanexaLanding
          onOpenTrialModal={() => setIsTrialModalOpen(true)}
          onOpenQuoteModal={(planSummary) => {
            setPrefilledQuotePlan(planSummary);
            setIsQuoteModalOpen(true);
          }}
          onOpenInstitutionLogin={(tenantId) => {
            setLoginTargetTenantId(tenantId);
            setIsInstitutionLoginOpen(true);
          }}
          onOpenSuperAdminConsole={() => setCurrentView('super-admin')}
          onOpenEarlyAccess={() => setCurrentView('early-access')}
          onSelectTenantDemo={(tenant) => {
            handleTenantLaunch(tenant, 'ADMIN');
          }}
          onLaunchDemoRole={(role) => {
            handleLaunchDemoRole(role);
          }}
          onLaunchEarlyAccessWorkspace={handleLaunchEarlyAccessWorkspace}
          onPreviewCollegeWebsite={() => {
            setCurrentView('college-website');
          }}
          onOpenOnboardingModal={() => setIsOnboardingModalOpen(true)}
        />
        <InstitutionOnboardingModal
          isOpen={isOnboardingModalOpen}
          onClose={() => setIsOnboardingModalOpen(false)}
          onSuccess={(tenant, user) => {
            SwanayaDatabase.setActiveTenant(tenant);
            setActiveTenant(tenant);
            handleSelectUser(user);
            setCurrentView('portal');
            if (tenant.educationType === 'ACADEMY') {
              setActivePortalTab('academy-director-desk');
            } else {
              setActivePortalTab('principal-desk');
            }
            handleRefreshAllData();
          }}
        />
        <TrialRequestModal
          isOpen={isTrialModalOpen}
          onClose={() => setIsTrialModalOpen(false)}
        />
        <QuoteEnquiryModal
          isOpen={isQuoteModalOpen}
          onClose={() => {
            setIsQuoteModalOpen(false);
            setPrefilledQuotePlan(undefined);
          }}
          initialCustomNotes={prefilledQuotePlan}
        />
        <InstitutionLoginModal
          isOpen={isInstitutionLoginOpen}
          initialTenantId={loginTargetTenantId}
          onClose={() => setIsInstitutionLoginOpen(false)}
          onLoginSuccess={(tenant, role, user) => {
            handleTenantLaunch(tenant, role, user);
          }}
          onOpenSuperAdminConsole={() => setCurrentView('super-admin')}
          onOpenManualAuthGateway={(mode = 'signin') => {
            setIsInstitutionLoginOpen(false);
            setAuthInitialMode(mode);
            setCurrentView('login');
          }}
        />
      </div>
    );
  }

  // INDIVIDUAL COLLEGE PUBLIC WEBSITE PREVIEW
  if (currentView === 'college-website') {
    const listCourses = SwanayaDatabase.get<Course[]>("courses");
    return (
      <div className="relative min-h-screen bg-[#07090E] text-slate-100 flex flex-col font-sans">
        {/* Top Control Bar for College Website Mode */}
        <div className="sticky top-0 z-50 bg-[#0A0D14]/95 border-b border-amber-500/30 px-6 py-2.5 flex items-center justify-between backdrop-blur-md">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setCurrentView('landing')}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 text-black rounded text-xs font-mono font-bold uppercase tracking-wider hover:bg-amber-400 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return to SWANEXA AI
            </button>
            <span className="text-xs font-mono text-slate-300 hidden sm:inline">
              Campus Website: <strong className="text-amber-400">{activeTenant?.institutionName || 'Swanaya Media Academy'}</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setAuthInitialMode('signin');
                setCurrentView(activeUser ? 'portal' : 'login');
              }}
              className="px-3 py-1.5 bg-slate-900 border border-slate-800 text-slate-200 hover:text-white rounded text-xs font-semibold transition-colors cursor-pointer"
            >
              Enter Campus ERP / LMS →
            </button>
          </div>
        </div>
        <PublicLanding 
          courses={listCourses}
          onNavigateToPortal={() => {
            setAuthInitialMode('signin');
            setCurrentView(activeUser ? 'portal' : 'login');
          }}
          onNavigateToCourseSelection={(courseId) => {
            setPreselectedCourseId(courseId || '');
            setCourseSelectionOrigin('college-website');
            setCurrentView('course-selection');
          }}
          onApplyLead={handleApplyFromLanding}
        />
      </div>
    );
  }

  if (currentView === 'login' || !activeUser) {
    return (
      <>
        <AuthGateway 
          initialCourseId={preselectedCourseId}
          initialAuthMode={authInitialMode}
          onOpenCourseSelection={(courseId) => {
            setPreselectedCourseId(courseId || '');
            setCourseSelectionOrigin('login');
            setCurrentView('course-selection');
          }}
          onLoginSuccess={(user) => {
            const currentActive = SwanayaDatabase.getActiveTenant();
            if (currentActive) {
              setActiveTenant(currentActive);
            }
            handleSelectUser(user, currentActive);
            setCurrentView('portal');
            handleRefreshAllData();
          }}
          onBack={() => setCurrentView('landing')}
        />
        <InstitutionLoginModal
          isOpen={isInstitutionLoginOpen}
          initialTenantId={loginTargetTenantId}
          onClose={() => setIsInstitutionLoginOpen(false)}
          onLoginSuccess={(tenant, role, user) => {
            handleTenantLaunch(tenant, role, user);
          }}
          onOpenSuperAdminConsole={() => setCurrentView('super-admin')}
          onOpenManualAuthGateway={(mode = 'signin') => {
            setIsInstitutionLoginOpen(false);
            setAuthInitialMode(mode);
            setCurrentView('login');
          }}
        />
      </>
    );
  }

  if (currentView === 'portfolio' && selectedPortfolioStudent) {
    const listProjects = SwanayaDatabase.get<Project[]>("projects");
    const listHacks = SwanayaDatabase.get<any[]>("hackathonRegistrations");
    return (
      <StudentPortfolioPublic 
        student={selectedPortfolioStudent}
        projects={listProjects}
        hackathons={listHacks}
        onBack={() => {
          setSelectedPortfolioStudent(null);
          setCurrentView('portal');
        }}
      />
    );
  }

  // --- SAAS ENTERPRISE WORKSPACE PORTAL LAYOUT ---
  const isSyntheticDemo =
    activeTenant?.id === 'ten-demo-sandbox' ||
    activeTenant?.id === 'ten-early-college' ||
    activeTenant?.id === 'ten-early-academy' ||
    Boolean(activeUser?.isDemo);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#050918] text-slate-900 dark:text-slate-100 flex flex-col font-sans">
      {/* SaaS Header Bar (1 Row, 3 Zones) */}
      <div className="no-print sticky top-0 z-40 bg-[#060b1d]/95 border-b border-blue-500/20 px-6 py-4 flex items-center justify-between backdrop-blur-md">
        {/* Zone 1: Branding & Tenant Context */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setCurrentView(isSyntheticDemo ? 'early-access' : 'landing')}
            className="flex items-center gap-1.5 px-2.5 py-1 bg-[#0b132b] border border-blue-500/25 rounded-lg text-xs font-semibold text-slate-200 hover:text-blue-300 hover:border-blue-400/50 transition-colors cursor-pointer"
            title={isSyntheticDemo ? 'Return to Early Access Portal' : 'Return to SWANNEXA AI Landing'}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isSyntheticDemo ? 'Early Access' : 'SWANNEXA AI'}</span>
          </button>

          <div className="hidden sm:flex items-center gap-2 border-l border-slate-800 pl-3">
            <span className="text-base font-serif font-bold tracking-wider text-white">
              {activeTenant?.institutionName || settings.logoText || 'SWANAYA MEDIA'}
            </span>
            <span className="text-[10px] tracking-widest text-blue-300 font-mono font-bold uppercase">
              · {activeTenant?.institutionCode || 'SMA-001'}
            </span>
            {isSyntheticDemo && (
              <>
                <span className="px-2 py-0.5 bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[10px] font-mono font-bold uppercase rounded">
                  EARLY ACCESS
                </span>
                <span className="px-2 py-0.5 bg-violet-500/15 border border-violet-400/40 text-violet-200 text-[10px] font-mono font-bold uppercase rounded">
                  DEMO VERSION
                </span>
              </>
            )}
          </div>
        </div>

        {/* Zone 2: Notifications & Active Profile */}
        <div className="flex items-center gap-6 shrink-0">
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifDropdownOpen(!notifDropdownOpen);
                if (!notifDropdownOpen) handleMarkNotificationsRead();
              }}
              className="p-1.5 bg-[#0b132b] border border-slate-700 rounded-lg text-slate-300 hover:text-blue-300 hover:border-blue-500/40 transition-colors relative cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {notifications.some((n) => !n.read) && (
                <span className="absolute top-0 right-0 h-2 w-2 rounded-full bg-blue-400 ring-2 ring-[#060b1d]" />
              )}
            </button>

            {notifDropdownOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setNotifDropdownOpen(false)} />
                <div className="absolute right-0 mt-2 w-80 bg-[#060b1d] border border-blue-500/30 rounded-xl shadow-2xl z-50 p-3 max-h-96 overflow-y-auto">
                  <p className="text-[10px] font-bold tracking-widest text-blue-300 uppercase pb-2 border-b border-slate-800 mb-2 font-mono">
                    Campus Alerts Inbox
                  </p>
                  <div className="space-y-2">
                    {notifications.map((n) => (
                      <div key={n.id} className="p-2.5 bg-[#0b132b] rounded-lg text-xs space-y-1 border border-slate-800">
                        <div className="flex justify-between items-center text-[9px] font-mono text-slate-400">
                          <span>{n.createdAt}</span>
                          <span className="text-blue-300 font-bold">{n.type}</span>
                        </div>
                        <p className="font-semibold text-slate-100">{n.title}</p>
                        <p className="text-[11px] text-slate-400 leading-normal">{n.message}</p>
                      </div>
                    ))}
                    {notifications.length === 0 && (
                      <p className="text-xs text-slate-500 italic text-center py-6">No new alerts.</p>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>

          {activeUser && (
            <button
              type="button"
              onClick={() =>
                handleOpenProfileModal(
                  {
                    type:
                      activeUser.role === 'STUDENT'
                        ? 'STUDENT'
                        : activeUser.role === 'INSTRUCTOR'
                        ? 'INSTRUCTOR'
                        : 'USER',
                    id: activeUser.id,
                  },
                  true
                )
              }
              className="hidden md:flex items-center gap-2 border-l border-slate-800 pl-4 font-mono text-xs text-slate-300 hover:text-blue-300 transition-colors cursor-pointer text-left whitespace-nowrap shrink-0"
              title="Edit Profile & Avatar Settings"
            >
              <img
                src={
                  activeUser.avatarUrl ||
                  `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(activeUser.name)}`
                }
                alt={activeUser.name}
                referrerPolicy="no-referrer"
                className={`w-6 h-6 rounded-full bg-slate-900 border border-slate-700 object-cover ${
                  activeUser.avatarFocus === 'center' ? 'object-center' : 'object-top'
                }`}
              />
              <strong className="text-white underline decoration-blue-400/50 underline-offset-4">
                {activeUser.name}
              </strong>
            </button>
          )}
        </div>

        {/* Zone 3: Campus Switch, Super Admin & Logout */}
        <div className="flex items-center gap-2.5 shrink-0">
          {!isSyntheticDemo && (
            <button
              type="button"
              onClick={() => setIsInstitutionLoginOpen(true)}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 bg-[#0b132b] border border-slate-700 rounded-lg text-xs font-mono text-slate-200 hover:text-blue-300 hover:border-blue-400/40 transition-colors cursor-pointer"
              title="Switch Active Campus or Sign In"
            >
              <Building2 className="w-3.5 h-3.5 text-blue-400" />
              <span>Switch Campus</span>
            </button>
          )}

          {!activeUser?.isDemo &&
            (activeUser?.role === 'SUPER_ADMIN' ||
              activeUser?.email === 'swanayamediaenterprisesadmins@gmail.com' ||
              isAdmin) && (
              <button
                type="button"
                onClick={() => setCurrentView('super-admin')}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-500 hover:to-violet-500 text-white font-mono font-bold text-xs rounded-lg transition-all cursor-pointer"
                title="Open SWANNEXA Super Admin SaaS Console"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Super Admin Desk</span>
              </button>
            )}

          {isSyntheticDemo && (
            <button
              type="button"
              onClick={() => setCurrentView('early-access')}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#0b132b] hover:bg-amber-500/15 border border-amber-400/35 text-amber-200 font-mono font-bold text-xs rounded-lg transition-all cursor-pointer"
              title="Submit Early Access Feedback & Feature Requests"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Feedback &amp; Roadmap</span>
            </button>
          )}

          <button
            type="button"
            onClick={async () => {
              const tok = getAuthToken();
              if (tok) {
                fetch('/api/auth/logout', {
                  method: 'POST',
                  headers: { Authorization: `Bearer ${tok}` },
                }).catch(() => {});
              }
              setAuthToken(null);
              clearPocketBaseSession();
              setEarlyAccessSessionId(null);
              try {
                await signOut(auth);
              } catch {
                // Ignore if signed in via local/server username auth
              }
              setActiveUser(null);
              setCurrentView('landing');
            }}
            className="p-1.5 bg-[#0b132b] border border-slate-700 rounded-lg text-rose-300 hover:bg-rose-500/15 hover:border-rose-500/30 transition-all cursor-pointer"
            title="Exit Workspace"
          >
            <LogOut className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-1.5 bg-[#0b132b] border border-slate-700 rounded-lg text-slate-300 hover:text-white md:hidden cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Subheader Tenant Status & Sandbox Notice */}
      <div className="no-print bg-[#080f24] border-b border-blue-500/15 px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
        <div className="flex flex-wrap items-center gap-2.5">
          <span>
            {activeTenant?.institutionName || 'Swanaya Media Academy'} ·{' '}
            <strong className="text-blue-300">{activeUser.role.replace('_', ' ')}</strong> ·{' '}
            {activeTenant?.packageType || 'COMPLETE'} Tier
          </span>
          {isSyntheticDemo && (
            <span className="text-[11px] font-mono text-amber-300 font-semibold">
              · Isolated Early Access Demo (Commercial licensing bypassed · No production data)
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isSyntheticDemo && (
            <>
              <button
                type="button"
                onClick={handleExportDemoSnapshot}
                className="px-2.5 py-1 bg-[#0b132b] hover:bg-blue-500/15 border border-blue-500/30 text-blue-200 rounded text-[11px] font-mono transition-colors flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" />
                <span>Export Demo JSON</span>
              </button>
              <button
                type="button"
                disabled={sandboxResetBusy}
                onClick={() => handleResetSandboxWorkspace(activeTenant?.id)}
                className="px-2.5 py-1 bg-[#0b132b] hover:bg-amber-500/15 border border-amber-400/35 text-amber-200 rounded text-[11px] font-mono transition-colors flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className={`w-3 h-3 ${sandboxResetBusy ? 'animate-spin' : ''}`} />
                <span>Reset Demo</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setCurrentView('college-website')}
            className="px-2.5 py-1 bg-[#0b132b] hover:bg-slate-800 border border-slate-700 text-slate-200 hover:text-blue-300 rounded text-[11px] font-mono transition-colors flex items-center gap-1 cursor-pointer"
          >
            <span>Public Website</span>
            <ArrowUpRight className="w-3 h-3" />
          </button>
          <a
            href={`https://wa.me/${(settings.adminWhatsAppPhone || '+91 8289900297')
              .replace(/[^\d+]/g, '')
              .replace(/^\+/, '')}?text=${encodeURIComponent(
              `Hello Admin! Support inquiry for ${activeTenant?.institutionName || 'SWANNEXA AI'}.`
            )}`}
            target="_blank"
            rel="noopener noreferrer"
            className="px-2.5 py-1 bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/35 text-emerald-300 rounded text-[11px] font-bold font-mono transition-colors flex items-center gap-1.5"
          >
            <span>WhatsApp Admin</span>
            <ArrowUpRight className="w-3 h-3 text-emerald-400" />
          </a>
        </div>
      </div>

      {/* Sidebar & Workspace layout wrapper */}
      <div className="flex-grow flex flex-col md:flex-row relative">
        <aside
          className={`w-full md:w-64 bg-[#060b1d]/95 border-r border-blue-500/15 flex flex-col shrink-0 md:sticky md:top-[64px] md:h-[calc(100vh-64px)] transition-all ${
            mobileMenuOpen ? 'block' : 'hidden md:flex'
          }`}
        >
          <div className="p-4 space-y-1 flex-grow overflow-y-auto">
            <p className="text-[9px] font-bold tracking-widest text-slate-500 uppercase font-mono px-3 mb-2">
              Campus Workspaces
            </p>

            {/* PRINCIPAL EXECUTIVE DASHBOARD */}
            {(activeUser.role === 'PRINCIPAL' || activeUser.role === 'MD' || activeUser.role === 'SUPER_ADMIN') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('principal-desk');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'principal-desk'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Briefcase className="w-4 h-4 text-blue-400" />
                Principal Desk
              </button>
            )}

            {/* ACADEMY DIRECTOR DESK */}
            {(activeUser.role === 'MD' ||
              activeUser.role === 'SUPER_ADMIN' ||
              (activeUser.role === 'PRINCIPAL' && activeTenant?.educationType === 'ACADEMY')) && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('academy-director-desk');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'academy-director-desk'
                    ? 'bg-violet-500/15 text-violet-200 border border-violet-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Sparkles className="w-4 h-4 text-violet-400" />
                Academy Director Desk
              </button>
            )}

            {/* HOD OPERATIONS DESK */}
            {(activeUser.role === 'HOD' ||
              activeUser.role === 'PRINCIPAL' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'ADMIN' ||
              activeUser.role === 'SUPER_ADMIN') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('hod-desk');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'hod-desk'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Layers className="w-4 h-4 text-violet-400" />
                HOD &amp; Timetables
              </button>
            )}

            {/* SWANNEXA AI — FACULTYOS & QR ATTENDANCE SUITE */}
            {activeUser.role !== 'EMPLOYER' && activeUser.role !== 'CAREER' && activeUser.role !== 'COUNSELLOR' && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('facultyos');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'facultyos'
                    ? 'bg-amber-500/15 text-amber-200 border border-amber-500/35'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <QrCode className="w-4 h-4 text-amber-400" />
                FacultyOS &amp; QR Suite
              </button>
            )}

            {/* UNIFIED EXECUTIVE APPROVAL CENTRE */}
            {(activeUser.role === 'SUPER_ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'PRINCIPAL' ||
              activeUser.role === 'HOD' ||
              activeUser.role === 'ADMIN' ||
              activeUser.role === 'ACADEMIC_ADMIN') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('approval-center');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'approval-center'
                    ? 'bg-amber-500/15 text-amber-200 border border-amber-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 text-amber-400" />
                Approval Centre
              </button>
            )}

            {/* COURSE MANAGEMENT & TIMETABLE SCHEDULER */}
            {(isSyntheticDemo ||
              activeUser.role === 'SUPER_ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'PRINCIPAL' ||
              activeUser.role === 'HOD' ||
              activeUser.role === 'COURSE_DIRECTOR' ||
              activeUser.role === 'TUTOR' ||
              activeUser.role === 'EXAM_CONTROLLER' ||
              activeUser.role === 'ADMIN' ||
              activeUser.role === 'ACADEMIC_ADMIN' ||
              activeUser.role === 'INSTRUCTOR' ||
              activeUser.role === 'TRAINER' ||
              activeUser.role === 'STUDENT' ||
              activeUser.role === 'PARENT' ||
              activeUser.role === 'REVIEWER') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('course-timetable');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'course-timetable'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Calendar className="w-4 h-4 text-sky-400" />
                Course &amp; Timetable
              </button>
            )}

            {/* COURSE CREATOR & ONLINE SYLLABUS */}
            {(isSyntheticDemo ||
              activeUser.role === 'SUPER_ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'PRINCIPAL' ||
              activeUser.role === 'HOD' ||
              activeUser.role === 'COURSE_DIRECTOR' ||
              activeUser.role === 'TUTOR' ||
              activeUser.role === 'ADMIN' ||
              activeUser.role === 'ACADEMIC_ADMIN' ||
              activeUser.role === 'INSTRUCTOR' ||
              activeUser.role === 'TRAINER' ||
              activeUser.role === 'STUDENT') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('course-syllabus-creator');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'course-syllabus-creator'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <BookOpen className="w-4 h-4 text-amber-400" />
                Course &amp; Syllabus Builder
              </button>
            )}

            {/* SEMESTER & ACADEMIC PLANNER */}
            {(isSyntheticDemo ||
              activeUser.role === 'SUPER_ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'PRINCIPAL' ||
              activeUser.role === 'HOD' ||
              activeUser.role === 'COURSE_DIRECTOR' ||
              activeUser.role === 'TUTOR' ||
              activeUser.role === 'ADMIN' ||
              activeUser.role === 'ACADEMIC_ADMIN' ||
              activeUser.role === 'INSTRUCTOR' ||
              activeUser.role === 'TRAINER' ||
              activeUser.role === 'STUDENT' ||
              activeUser.role === 'PARENT') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('semester-planner');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'semester-planner'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <CalendarRange className="w-4 h-4 text-sky-400" />
                Semester Planner
              </button>
            )}

            {/* REQUEST LETTERS, BONAFIDE & APPROVALS */}
            {activeUser.role !== 'EMPLOYER' && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('bonafide-letters');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'bonafide-letters'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <FileSignature className="w-4 h-4 text-emerald-400" />
                Request Letters &amp; Seals
              </button>
            )}

            {/* EXAMINATION SEAT LOCATOR */}
            {activeUser.role !== 'EMPLOYER' && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('exam-seat-locator');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'exam-seat-locator'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <MapPin className="w-4 h-4 text-amber-400" />
                Exam Control &amp; Campus Map
              </button>
            )}

            {/* MARKS, GRADING & SGPA/CGPA RESULTS */}
            {(activeUser.role === 'SUPER_ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'PRINCIPAL' ||
              activeUser.role === 'EXAM_CONTROLLER' ||
              activeUser.role === 'HOD' ||
              activeUser.role === 'COURSE_DIRECTOR' ||
              activeUser.role === 'ADMIN' ||
              activeUser.role === 'ACADEMIC_ADMIN' ||
              activeUser.role === 'INSTRUCTOR' ||
              activeUser.role === 'TRAINER' ||
              activeUser.role === 'STUDENT' ||
              activeUser.role === 'PARENT') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('marks-results');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'marks-results'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Award className="w-4 h-4 text-rose-400" />
                Marks &amp; GPA Results
              </button>
            )}

            {/* EVENTS, INDUSTRIAL VISITS, LLL & VENUE BOOKINGS */}
            {activeUser.role !== 'EMPLOYER' && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('events-venues');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'events-venues'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Megaphone className="w-4 h-4 text-violet-400" />
                Events, IV, LLL &amp; Venues
              </button>
            )}

            {/* ECOSYSTEM HUB: PASSPORT, EMPLOYERS, RESEARCH & DIGITAL TWIN */}
            <button
              type="button"
              onClick={() => {
                setActivePortalTab('ecosystem-hub');
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                activePortalTab === 'ecosystem-hub'
                  ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Globe className="w-4 h-4 text-emerald-400" />
              Passport, Careers &amp; Twin
            </button>

            {/* SYSTEM OPTIMISATION & INTELLIGENCE CENTRE */}
            {(activeUser.role === 'SUPER_ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'PRINCIPAL' ||
              activeUser.role === 'ADMIN' ||
              activeUser.role === 'ACADEMIC_ADMIN' ||
              activeUser.role === 'HOD' ||
              activeUser.role === 'EXAM_CONTROLLER') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('system-optimisation');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'system-optimisation'
                    ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Cpu className="w-4 h-4 text-emerald-400" />
                System Optimisation
              </button>
            )}

            {(activeUser.role === 'SUPER_ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'PRINCIPAL' ||
              activeUser.role === 'ADMIN' ||
              activeUser.role === 'ACADEMIC_ADMIN') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('django-migration');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'django-migration'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Server className="w-4 h-4 text-blue-400" />
                Django Migration
              </button>
            )}

            {/* BUSINESS INTELLIGENCE DASHBOARD */}
            {(activeUser.role === 'SUPER_ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'PRINCIPAL' ||
              activeUser.role === 'ADMIN' ||
              activeUser.role === 'HOD' ||
              activeUser.role === 'FINANCE') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('bi-dashboard');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'bi-dashboard'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <BarChart3 className="w-4 h-4 text-blue-400" />
                Business Intelligence
              </button>
            )}

            {/* ADMIN / ACADEMIC ADMIN / REVIEWER CORE MODULES */}
            {(activeUser.role === 'SUPER_ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'PRINCIPAL' ||
              activeUser.role === 'HOD' ||
              activeUser.role === 'ADMIN' ||
              activeUser.role === 'ACADEMIC_ADMIN' ||
              activeUser.role === 'REVIEWER') && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setActivePortalTab('overview');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                    activePortalTab === 'overview'
                      ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Home className="w-4 h-4 text-blue-400" />
                  Performance Overview
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActivePortalTab('students');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                    activePortalTab === 'students'
                      ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Users className="w-4 h-4 text-blue-400" />
                  Campus Students
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActivePortalTab('courses');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                    activePortalTab === 'courses'
                      ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <BookOpen className="w-4 h-4 text-blue-400" />
                  Syllabi &amp; Courses
                </button>
              </>
            )}

            {/* TRAINER COMPETENCY PORTAL */}
            {(activeUser.role === 'TRAINER' ||
              activeUser.role === 'INSTRUCTOR' ||
              activeUser.role === 'ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'SUPER_ADMIN') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('trainer-desk');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'trainer-desk'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Wrench className="w-4 h-4 text-violet-400" />
                Trainer Workshop Desk
              </button>
            )}

            {/* FACULTY ATTENDANCE & EXAMS */}
            {(activeUser.role === 'SUPER_ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'INSTRUCTOR' ||
              activeUser.role === 'REVIEWER') && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setActivePortalTab('attendance');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                    activePortalTab === 'attendance'
                      ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <ClipboardCheck className="w-4 h-4 text-blue-400" />
                  Class Attendance
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActivePortalTab('assignments');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                    activePortalTab === 'assignments'
                      ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <FileText className="w-4 h-4 text-blue-400" />
                  Assignments Hub
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActivePortalTab('instructor-exams');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                    activePortalTab === 'instructor-exams'
                      ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <FileText className="w-4 h-4 text-blue-400" />
                  Papers, MCQs &amp; Grading
                </button>
              </>
            )}

            {/* ADMISSIONS COUNSELLOR CRM */}
            {(activeUser.role === 'SUPER_ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'COUNSELLOR' ||
              activeUser.role === 'ADMIN') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('cRM');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'cRM'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Layers className="w-4 h-4 text-blue-400" />
                Admissions CRM
              </button>
            )}

            {/* STUDENT & ALUMNI PORTAL */}
            {(activeUser.role === 'STUDENT' || activeUser.role === 'ALUMNI') && activeStudentProfile && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setActivePortalTab('student');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                    activePortalTab === 'student'
                      ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <GraduationCap className="w-4 h-4 text-blue-400" />
                  {activeUser.role === 'ALUMNI' ? 'Alumni Classroom' : 'My Study Classroom'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActivePortalTab('exams');
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                    activePortalTab === 'exams'
                      ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <FileText className="w-4 h-4 text-blue-400" />
                  Exams &amp; Answerbooks
                </button>
              </>
            )}

            {/* CHATGPT ASTRA MULTIMODAL ASSISTANT TAB (All Logged-In Users) */}
            <button
              type="button"
              onClick={() => {
                setActivePortalTab('astra-ai');
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                activePortalTab === 'astra-ai'
                  ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Bot className="w-4 h-4 text-violet-400" />
              ChatGPT Astra Support
            </button>

            {activeUser.role === 'STUDENT' && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('registration');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'registration'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <BookOpen className="w-4 h-4 text-blue-400" />
                Course Registration
              </button>
            )}

            {(activeUser.role === 'STUDENT' ||
              activeUser.role === 'ALUMNI' ||
              activeUser.role === 'ADMIN' ||
              activeUser.role === 'ACADEMIC_ADMIN' ||
              activeUser.role === 'HOD' ||
              activeUser.role === 'INSTRUCTOR') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('exam-registration');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'exam-registration'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <ClipboardCheck className="w-4 h-4 text-blue-400" />
                {activeUser.role === 'STUDENT' || activeUser.role === 'ALUMNI'
                  ? 'Exam Registration'
                  : 'Exam Sessions'}
              </button>
            )}

            {(activeUser.role === 'MD' || activeUser.role === 'PRINCIPAL' || activeUser.role === 'SUPER_ADMIN') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('exam-announcements');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'exam-announcements'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Megaphone className="w-4 h-4 text-blue-400" />
                Announced Exams
              </button>
            )}

            {(activeUser.role === 'SUPER_ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'PRINCIPAL' ||
              activeUser.role === 'HOD' ||
              activeUser.role === 'ADMIN' ||
              activeUser.role === 'ACADEMIC_ADMIN' ||
              activeUser.role === 'INSTRUCTOR' ||
              activeUser.role === 'REVIEWER' ||
              activeUser.role === 'COUNSELLOR') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('course-verification');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'course-verification'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-blue-400" />
                Course Verification
              </button>
            )}

            {(activeUser.role === 'SUPER_ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'PRINCIPAL' ||
              activeUser.role === 'HOD' ||
              activeUser.role === 'ADMIN' ||
              activeUser.role === 'ACADEMIC_ADMIN' ||
              activeUser.role === 'REVIEWER') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('exam-verification');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'exam-verification'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <ShieldCheck className="w-4 h-4 text-violet-400" />
                Exam Paper Sign-Off
              </button>
            )}

            {/* PARENT / GUARDIAN PORTAL */}
            {(activeUser.role === 'SUPER_ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'PARENT' ||
              activeUser.role === 'REVIEWER') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('parent');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'parent'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Users className="w-4 h-4 text-blue-400" />
                Parent Portal
              </button>
            )}

            {/* MEDIA HUB & BLOG */}
            <button
              type="button"
              onClick={() => {
                setActivePortalTab('media');
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                activePortalTab === 'media'
                  ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Film className="w-4 h-4 text-blue-400" />
              Media Hub &amp; Blog
            </button>

            {/* REVIEWS */}
            <button
              type="button"
              onClick={() => {
                setActivePortalTab('reviews');
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                activePortalTab === 'reviews'
                  ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Star className="w-4 h-4 text-blue-400" />
              Campus Reviews
            </button>

            {/* CAREER & INDUSTRY TIE-UPS HUB */}
            {(activeUser.role === 'SUPER_ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'PRINCIPAL' ||
              activeUser.role === 'HOD' ||
              activeUser.role === 'CAREER' ||
              activeUser.role === 'REVIEWER') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('career');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'career'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Briefcase className="w-4 h-4 text-blue-400" />
                Placements &amp; Tie-Ups
              </button>
            )}

            {/* FEES & BILLING */}
            {(activeUser.role === 'SUPER_ADMIN' ||
              activeUser.role === 'MD' ||
              activeUser.role === 'PRINCIPAL' ||
              activeUser.role === 'HOD' ||
              activeUser.role === 'FINANCE' ||
              activeUser.role === 'ADMIN') && (
              <button
                type="button"
                onClick={() => {
                  setActivePortalTab('finance');
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                  activePortalTab === 'finance'
                    ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <DollarSign className="w-4 h-4 text-blue-400" />
                Fees &amp; Billing
              </button>
            )}

            {/* SETTINGS, FRONT PAGE EDITOR & ROLE SWITCHER */}
            {(activeUser.role === 'SUPER_ADMIN' || activeUser.role === 'MD' || activeUser.role === 'PRINCIPAL' || isSyntheticDemo) && (
              <>
                {(activeUser.role === 'SUPER_ADMIN' || activeUser.role === 'MD') && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setActivePortalTab('front-page');
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                        activePortalTab === 'front-page'
                          ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Sparkles className="w-4 h-4 text-blue-400" />
                      Front Page Editor
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setActivePortalTab('settings');
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                        activePortalTab === 'settings'
                          ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <Settings className="w-4 h-4 text-blue-400" />
                      System Config &amp; Audits
                    </button>
                  </>
                )}

                <div className="px-2 py-2">
                  <p className="text-[9px] font-bold tracking-widest text-slate-500 uppercase font-mono mb-2">
                    Role Switcher
                  </p>
                  <RoleSwitcher users={users} activeUser={activeUser} onSelectUser={handleSelectUser} />
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                setActivePortalTab('library');
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider transition-all cursor-pointer ${
                activePortalTab === 'library'
                  ? 'bg-blue-500/15 text-blue-200 border border-blue-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <BookOpen className="w-4 h-4 text-blue-400" />
              Public Library
            </button>

            <button
              type="button"
              onClick={() => {
                handleOpenProfileModal(
                  {
                    type:
                      activeUser.role === 'STUDENT'
                        ? 'STUDENT'
                        : activeUser.role === 'INSTRUCTOR'
                        ? 'INSTRUCTOR'
                        : 'USER',
                    id: activeUser.id,
                  },
                  true
                );
                setMobileMenuOpen(false);
              }}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold uppercase tracking-wider text-slate-300 hover:text-blue-200 hover:bg-blue-500/10 transition-all cursor-pointer"
            >
              <Settings className="w-4 h-4 text-blue-400" />
              Edit Profile &amp; Photo
            </button>
          </div>

          {/* User Profile Footer */}
          <button
            type="button"
            onClick={() =>
              handleOpenProfileModal({
                type:
                  activeUser.role === 'STUDENT'
                    ? 'STUDENT'
                    : activeUser.role === 'INSTRUCTOR'
                    ? 'INSTRUCTOR'
                    : 'USER',
                id: activeUser.id,
              })
            }
            className="p-4 border-t border-slate-800 bg-[#050918]/70 flex items-center gap-3 hover:bg-[#0b132b] transition-colors cursor-pointer w-full text-left group"
            title="Open Individual Profile"
          >
            <img
              src={
                activeUser.avatarUrl ||
                `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(activeUser.name)}`
              }
              alt={activeUser.name}
              referrerPolicy="no-referrer"
              className={`w-9 h-9 rounded-full bg-slate-900 border border-slate-700 group-hover:border-blue-400 transition-colors object-cover shrink-0 ${
                activeUser.avatarFocus === 'center' ? 'object-center' : 'object-top'
              }`}
            />
            <div className="truncate text-left flex-grow">
              <p className="text-xs font-bold text-slate-100 group-hover:text-blue-300 transition-colors truncate">
                {activeUser.name}
              </p>
              <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-blue-400 block">
                {activeUser.role.replace('_', ' ')} · Profile
              </span>
            </div>
          </button>
        </aside>

        {/* WORKSPACE CONTENT FIELD */}
        <div className="print-full-width flex-grow p-6 md:p-8 max-w-7xl mx-auto w-full overflow-y-auto">
          <div className="space-y-6">
            {activePortalTab === 'course-timetable' && (
              <CourseTimetableHub
                currentUser={activeUser}
                institutionId={activeTenant?.id || 'ten-swanaya-academy'}
                institutionName={activeTenant?.institutionName || settings.logoText || 'SWANNEXA Campus'}
                isDemoSandbox={Boolean(isSyntheticDemo)}
                defaultEducationType={
                  activeUser.role === 'TRAINER'
                    ? 'ACADEMY'
                    : activeTenant?.institutionType === 'MEDIA_ACADEMY' && activeUser.role !== 'HOD'
                    ? 'ACADEMY'
                    : 'COLLEGE'
                }
                onRefreshGlobalData={handleRefreshAllData}
              />
            )}

            {activePortalTab === 'principal-desk' &&
              (activeUser.role === 'PRINCIPAL' || activeUser.role === 'MD' || activeUser.role === 'SUPER_ADMIN') && (
                <PrincipalDashboard
                  currentUser={activeUser}
                  activeTenant={activeTenant}
                  institutionName={activeTenant?.institutionName || settings.logoText || 'Campus'}
                  onRefreshAllData={handleRefreshAllData}
                  onNavigate={(tab) => setActivePortalTab(tab)}
                  onUpdateTenantModules={(mods) => {
                    if (activeTenant) {
                      setActiveTenant({ ...activeTenant, activatedModules: mods });
                    }
                  }}
                />
              )}

            {activePortalTab === 'academy-director-desk' &&
              (activeUser.role === 'MD' || activeUser.role === 'PRINCIPAL' || activeUser.role === 'SUPER_ADMIN') && (
                <AcademyDirectorDashboard
                  currentUser={activeUser}
                  activeTenant={activeTenant}
                  onRefreshAllData={handleRefreshAllData}
                  onNavigate={(tab) => setActivePortalTab(tab)}
                  onUpdateTenantModules={(mods) => {
                    if (activeTenant) {
                      setActiveTenant({ ...activeTenant, activatedModules: mods });
                    }
                  }}
                />
              )}

            {activePortalTab === 'hod-desk' &&
              (activeUser.role === 'HOD' ||
                activeUser.role === 'PRINCIPAL' ||
                activeUser.role === 'MD' ||
                activeUser.role === 'ADMIN' ||
                activeUser.role === 'SUPER_ADMIN') && (
                <HodPortal
                  currentUser={activeUser}
                  onRefreshAllData={handleRefreshAllData}
                  onNavigate={(tab) => setActivePortalTab(tab)}
                />
              )}

            {activePortalTab === 'trainer-desk' &&
              (activeUser.role === 'TRAINER' ||
                activeUser.role === 'INSTRUCTOR' ||
                activeUser.role === 'ADMIN' ||
                activeUser.role === 'MD' ||
                activeUser.role === 'SUPER_ADMIN') && (
                <TrainerPortal currentUser={activeUser} onRefreshAllData={handleRefreshAllData} />
              )}

            {activePortalTab === 'bi-dashboard' &&
              (activeUser.role === 'SUPER_ADMIN' ||
                activeUser.role === 'MD' ||
                activeUser.role === 'PRINCIPAL' ||
                activeUser.role === 'ADMIN' ||
                activeUser.role === 'HOD' ||
                activeUser.role === 'FINANCE') && (
                <BusinessIntelligenceDashboard
                  institutionName={activeTenant?.institutionName || settings.logoText}
                  onNavigate={(tab) => setActivePortalTab(tab)}
                />
              )}

            {activePortalTab === 'astra-ai' && (
              <StudentAiAssistant
                embedded
                defaultOpen
                studentName={activeUser.name}
                userRole={activeUser.role}
                institutionName={activeTenant?.institutionName || settings.logoText}
                courseName={
                  activeStudentProfile
                    ? coursesList.find((c) => c.id === activeStudentProfile.courseId)?.name
                    : 'Institutional Syllabus & Exam Preparation'
                }
              />
            )}

            {(activePortalTab === 'overview' || activePortalTab === 'students' || activePortalTab === 'courses') &&
              (activeUser.role === 'SUPER_ADMIN' ||
                activeUser.role === 'MD' ||
                activeUser.role === 'PRINCIPAL' ||
                activeUser.role === 'HOD' ||
                activeUser.role === 'ADMIN' ||
                activeUser.role === 'ACADEMIC_ADMIN' ||
                activeUser.role === 'REVIEWER') && (
                <AdminPortal
                  activeRole={activeUser.role as any}
                  currentUser={activeUser}
                  onRefreshAllData={handleRefreshAllData}
                  onOpenProfile={handleOpenProfileModal}
                  onNavigate={(tab) => setActivePortalTab(tab)}
                />
              )}

            {(activePortalTab === 'attendance' || activePortalTab === 'assignments') &&
              (activeUser.role === 'SUPER_ADMIN' ||
                activeUser.role === 'MD' ||
                activeUser.role === 'INSTRUCTOR' ||
                activeUser.role === 'REVIEWER') &&
              activeInstructorProfile && (
                <InstructorPortal
                  instructorUser={activeInstructorProfile}
                  currentUser={activeUser}
                  onRefreshAllData={handleRefreshAllData}
                  onOpenProfile={handleOpenProfileModal}
                />
              )}

            {activePortalTab === 'cRM' &&
              (activeUser.role === 'SUPER_ADMIN' ||
                activeUser.role === 'MD' ||
                activeUser.role === 'COUNSELLOR' ||
                activeUser.role === 'ADMIN') && (
                <CounsellorPortal currentUser={activeUser} onRefreshAllData={handleRefreshAllData} />
              )}

            {activePortalTab === 'student' &&
              (activeUser.role === 'STUDENT' || activeUser.role === 'ALUMNI') &&
              activeStudentProfile && (
                <StudentPortal
                  studentUser={activeStudentProfile}
                  currentUser={activeUser}
                  onRefreshAllData={handleRefreshAllData}
                  onOpenProfile={handleOpenProfileModal}
                />
              )}

            {activePortalTab === 'parent' &&
              (activeUser.role === 'SUPER_ADMIN' ||
                activeUser.role === 'MD' ||
                activeUser.role === 'PARENT' ||
                activeUser.role === 'REVIEWER') && (
                <ParentPortal parentUser={activeUser} onRefreshAllData={handleRefreshAllData} />
              )}

            {activePortalTab === 'media' && <MediaHubModule currentUser={activeUser} />}

            {activePortalTab === 'reviews' && (
              <ReviewsPortal
                currentUser={activeUser}
                studentProfile={activeStudentProfile}
                onRefreshAllData={handleRefreshAllData}
              />
            )}

            {activePortalTab === 'exam-announcements' &&
              (activeUser.role === 'MD' || activeUser.role === 'PRINCIPAL' || activeUser.role === 'SUPER_ADMIN') && (
                <ExamAnnouncementsPortal
                  currentUser={activeUser}
                  studentProfile={activeStudentProfile}
                  onNavigateTab={(tab) => setActivePortalTab(tab)}
                  onRefreshAllData={handleRefreshAllData}
                />
              )}

            {activePortalTab === 'exam-registration' && (
              <ExamRegistrationPortal
                currentUser={activeUser}
                studentProfile={activeStudentProfile}
                onRefreshAllData={handleRefreshAllData}
              />
            )}

            {activePortalTab === 'course-verification' &&
              (activeUser.role === 'SUPER_ADMIN' ||
                activeUser.role === 'MD' ||
                activeUser.role === 'PRINCIPAL' ||
                activeUser.role === 'HOD' ||
                activeUser.role === 'ADMIN' ||
                activeUser.role === 'ACADEMIC_ADMIN' ||
                activeUser.role === 'INSTRUCTOR' ||
                activeUser.role === 'REVIEWER' ||
                activeUser.role === 'COUNSELLOR') && (
                <CourseVerificationPortal currentUser={activeUser} onRefreshAllData={handleRefreshAllData} />
              )}

            {activePortalTab === 'exam-verification' &&
              (activeUser.role === 'SUPER_ADMIN' ||
                activeUser.role === 'MD' ||
                activeUser.role === 'PRINCIPAL' ||
                activeUser.role === 'HOD' ||
                activeUser.role === 'ADMIN' ||
                activeUser.role === 'ACADEMIC_ADMIN' ||
                activeUser.role === 'REVIEWER') && (
                <ExaminationEngineModule
                  mode="MD"
                  currentUser={activeUser}
                  onRefreshAllData={handleRefreshAllData}
                />
              )}

            {activePortalTab === 'instructor-exams' &&
              (activeUser.role === 'SUPER_ADMIN' ||
                activeUser.role === 'MD' ||
                activeUser.role === 'INSTRUCTOR' ||
                activeUser.role === 'ADMIN' ||
                activeUser.role === 'REVIEWER') && (
                <ExaminationEngineModule
                  mode="INSTRUCTOR"
                  currentUser={activeUser}
                  onRefreshAllData={handleRefreshAllData}
                />
              )}

            {activePortalTab === 'exams' &&
              (activeUser.role === 'STUDENT' || activeUser.role === 'ALUMNI') &&
              activeStudentProfile && (
                <ExaminationEngineModule
                  mode="STUDENT"
                  currentUser={activeUser}
                  studentProfile={activeStudentProfile}
                  onRefreshAllData={handleRefreshAllData}
                />
              )}

            {activePortalTab === 'career' &&
              (activeUser.role === 'SUPER_ADMIN' ||
                activeUser.role === 'MD' ||
                activeUser.role === 'PRINCIPAL' ||
                activeUser.role === 'HOD' ||
                activeUser.role === 'CAREER' ||
                activeUser.role === 'REVIEWER') && (
                <CareerPortal
                  onSelectPortfolio={(student) => {
                    setSelectedPortfolioStudent(student);
                    setCurrentView('portfolio');
                  }}
                  onRefreshAllData={handleRefreshAllData}
                />
              )}

            {activePortalTab === 'finance' &&
              (activeUser.role === 'SUPER_ADMIN' ||
                activeUser.role === 'MD' ||
                activeUser.role === 'PRINCIPAL' ||
                activeUser.role === 'HOD' ||
                activeUser.role === 'FINANCE' ||
                activeUser.role === 'ADMIN') && (
                <FinancePortal
                  currentUser={activeUser}
                  activeTenant={activeTenant}
                  institutionName={activeTenant?.institutionName || settings.logoText}
                  onRefreshAllData={handleRefreshAllData}
                />
              )}

            {(activePortalTab === 'settings' || activePortalTab === 'front-page') &&
              (activeUser.role === 'SUPER_ADMIN' || activeUser.role === 'MD') && (
                <SettingsAuditPortal
                  currentUser={activeUser}
                  onRefreshAllData={handleRefreshAllData}
                  initialTab={activePortalTab === 'front-page' ? 'front-page' : 'academy'}
                  onPreviewLanding={() => setCurrentView('landing')}
                />
              )}

            {activePortalTab === 'library' && <LibraryPortal />}

            {activePortalTab === 'registration' && activeStudentProfile && (
              <CourseRegistrationPortal studentUser={activeStudentProfile} onRefreshAllData={handleRefreshAllData} />
            )}

            {activePortalTab === 'approval-center' &&
              (activeUser.role === 'SUPER_ADMIN' ||
                activeUser.role === 'MD' ||
                activeUser.role === 'PRINCIPAL' ||
                activeUser.role === 'HOD' ||
                activeUser.role === 'ADMIN' ||
                activeUser.role === 'ACADEMIC_ADMIN') && (
                <PrincipalApprovalCenter
                  currentUser={activeUser}
                  institutionId={activeTenant?.id || 'ten-swanaya-academy'}
                  institutionName={activeTenant?.institutionName || settings.logoText || 'Swanaya Media Academy'}
                  isDemoSandbox={Boolean(isSyntheticDemo)}
                  onRefreshAllData={handleRefreshAllData}
                />
              )}

            {activePortalTab === 'bonafide-letters' && activeUser.role !== 'EMPLOYER' && (
              <BonafideLettersPortal
                currentUser={activeUser}
                institutionId={activeTenant?.id || 'ten-swanaya-academy'}
                institutionName={activeTenant?.institutionName || settings.logoText || 'Swanaya Media Academy'}
                isDemoSandbox={Boolean(isSyntheticDemo)}
                onRefreshAllData={handleRefreshAllData}
              />
            )}

            {activePortalTab === 'exam-seat-locator' && activeUser.role !== 'EMPLOYER' && (
              <ExamSeatLocatorPortal
                currentUser={activeUser}
                institutionId={activeTenant?.id || 'ten-swanaya-academy'}
                institutionName={activeTenant?.institutionName || settings.logoText || 'Swanaya Media Academy'}
                isDemoSandbox={Boolean(isSyntheticDemo)}
                addon3dNavigation={activeTenant?.addon3dNavigation ?? Boolean(isSyntheticDemo)}
                onUpdateCampusConfig={async (updates) => {
                  const targetTenantId = activeTenant?.id || 'ten-swanaya-academy';
                  const token = getAuthToken();
                  const res = await fetch(`/api/saas/tenants/${encodeURIComponent(targetTenantId)}/campus-config`, {
                    method: 'PATCH',
                    headers: {
                      'Content-Type': 'application/json',
                      ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    },
                    body: JSON.stringify(updates),
                  });
                  const data = await res.json();
                  if (res.ok && data.ok && data.tenant) {
                    SwanayaDatabase.setActiveTenant(data.tenant);
                    setActiveTenant(data.tenant);
                    handleRefreshAllData();
                  } else {
                    throw new Error(data.error || 'Failed to update 3D campus add-on configuration.');
                  }
                }}
                onOpenVisitorQr={(nodeId, regNo) => {
                  setQrNavParams({
                    tenantId: activeTenant?.id || 'ten-swanaya-academy',
                    nodeId,
                    regNo,
                  });
                  setCurrentView('public-qr');
                }}
                onRefreshAllData={handleRefreshAllData}
              />
            )}

            {activePortalTab === 'semester-planner' && (
              <SemesterPlannerPortal
                currentUser={activeUser}
                institutionId={activeTenant?.id || 'ten-swanaya-academy'}
                isDemoSandbox={Boolean(isSyntheticDemo)}
                onRefreshAllData={handleRefreshAllData}
              />
            )}

            {activePortalTab === 'events-venues' && activeUser.role !== 'EMPLOYER' && (
              <EventsVenuesPortal
                currentUser={activeUser}
                institutionId={activeTenant?.id || 'ten-swanaya-academy'}
                institutionName={activeTenant?.institutionName || settings.logoText || 'Swanaya Media Academy'}
                isDemoSandbox={Boolean(isSyntheticDemo)}
                onRefreshAllData={handleRefreshAllData}
              />
            )}

            {activePortalTab === 'course-syllabus-creator' && (
              <CourseSyllabusCreatorPortal
                currentUser={activeUser}
                institutionId={activeTenant?.id || 'ten-swanaya-academy'}
                institutionName={activeTenant?.institutionName || settings.logoText || 'Swanaya Media Academy'}
                isDemoSandbox={Boolean(isSyntheticDemo)}
                onRefreshAllData={handleRefreshAllData}
              />
            )}

            {activePortalTab === 'marks-results' && (
              <MarksResultsPortal
                currentUser={activeUser}
                institutionId={activeTenant?.id || 'ten-swanaya-academy'}
                institutionName={activeTenant?.institutionName || settings.logoText || 'Swanaya Media Academy'}
                isDemoSandbox={Boolean(isSyntheticDemo)}
                onRefreshAllData={handleRefreshAllData}
              />
            )}

            {activePortalTab === 'system-optimisation' && (
              <SystemOptimisationCenter
                currentUser={activeUser}
                institutionName={activeTenant?.institutionName || settings.logoText || 'Swanaya Media Academy'}
              />
            )}

            {activePortalTab === 'ecosystem-hub' && (
              <EcosystemHubPortal
                currentUser={activeUser}
                institutionId={activeTenant?.id || 'ten-swanaya-academy'}
                institutionName={activeTenant?.institutionName || settings.logoText || 'Swanaya Media Academy'}
                isDemoSandbox={Boolean(isSyntheticDemo)}
                onRefreshAllData={handleRefreshAllData}
              />
            )}

            {activePortalTab === 'facultyos' && (
              <FacultyOsPortal
                currentUser={activeUser}
                institutionId={activeTenant?.id || 'ten-swanaya-academy'}
                institutionName={activeTenant?.institutionName || settings.logoText || 'Swanaya Media Academy'}
                isDemoSandbox={Boolean(isSyntheticDemo)}
                onRefreshAllData={handleRefreshAllData}
              />
            )}

            {activePortalTab === 'django-migration' && (
              <DjangoMigrationPortal tenantId={activeTenant?.id} />
            )}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* QUICK-ACCESS SYSTEM MODAL OVERLAYS (Integrated with real local DB triggers!) */}
      {/* ========================================================================= */}

      {/* QUICK MODAL 1: GENERATE SYSTEM REPORT */}
      {isReportModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-slate-800 rounded-lg max-w-md w-full p-6 space-y-5 relative shadow-2xl">
            <button 
              onClick={() => setIsReportModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 bg-slate-900 border border-slate-800 rounded text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1 border-b border-slate-850 pb-3">
              <span className="text-[9px] font-mono font-bold text-amber-500 uppercase tracking-wider block">EXECUTIVE LEDGER AUDITOR</span>
              <h3 className="text-base font-serif font-bold text-white">Generate Academic Performance Report</h3>
              <p className="text-[11px] text-slate-500">Compiles students enrollment stats, overall attendance registers, and overdue balance ledgers into a secure analytical report.</p>
            </div>

            <form onSubmit={handleExportReportSubmit} className="space-y-4">
              {reportSuccess ? (
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg text-center space-y-2 animate-pulse">
                  <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                  <p className="text-xs font-bold uppercase tracking-wider">Analysis Completed Successfully!</p>
                  <p className="text-[11px] text-slate-400">PDF generated and logged to the global system audit ledger.</p>
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-500 uppercase font-bold">Report Template</label>
                    <select 
                      value={reportTemplate}
                      onChange={(e) => setReportTemplate(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200"
                    >
                      <option value="summary">Summary (High-level enrollment &amp; attendance overview)</option>
                      <option value="detailed">Detailed (Full syllabus, grading ledger &amp; attendance)</option>
                      <option value="financial">Financial Focus (Fee collections, dues &amp; ledger transactions)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-500 uppercase font-bold">Target Cohort Group</label>
                    <select className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200">
                      <option value="all">All Academy Students & Programs</option>
                      <option value="c-1">Advanced Diploma in Web Dev (SMA-ADWDVC)</option>
                      <option value="c-2">Diploma in AI Media Production (SMA-DAIMPIDM)</option>
                      <option value="c-3">AI & Business Communication (SMA-AIBC)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-500 uppercase font-bold">Department Filter</label>
                    <select 
                      value={reportDepartment}
                      onChange={(e) => setReportDepartment(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200"
                    >
                      <option value="all">All Departments (Institution-Wide)</option>
                      <option value="Media & Computer Engineering">Media &amp; Computer Engineering</option>
                      <option value="AI & Full-Stack Engineering">AI &amp; Full-Stack Engineering</option>
                      <option value="Production Studio & Labs">Production Studio &amp; Labs</option>
                      <option value="Cinema & AI Labs">Cinema &amp; AI Labs</option>
                      <option value="Campus Administration">Campus Administration</option>
                      <option value="Institutional Governance">Institutional Governance</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[10px] text-slate-500 uppercase font-bold">Report Start Date</label>
                      <input 
                        type="date"
                        value={reportStartDate}
                        onChange={(e) => setReportStartDate(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 font-mono"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[10px] text-slate-500 uppercase font-bold">Report End Date</label>
                      <input 
                        type="date"
                        value={reportEndDate}
                        onChange={(e) => setReportEndDate(e.target.value)}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 font-mono"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-500 uppercase font-bold">Report Analytics Depth</label>
                    <div className="grid grid-cols-2 gap-2 text-xs text-slate-300">
                      <label className="p-2.5 bg-slate-900 border border-slate-850 rounded flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" defaultChecked className="accent-amber-500" />
                        <span>Attendance Rates</span>
                      </label>
                      <label className="p-2.5 bg-slate-900 border border-slate-850 rounded flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" defaultChecked className="accent-amber-500" />
                        <span>Grading Ledger</span>
                      </label>
                      <label className="p-2.5 bg-slate-900 border border-slate-850 rounded flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" defaultChecked className="accent-amber-500" />
                        <span>Admissions Funnel</span>
                      </label>
                      <label className="p-2.5 bg-slate-900 border border-slate-850 rounded flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" defaultChecked className="accent-amber-500" />
                        <span>Outstanding Dues</span>
                      </label>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-850 flex justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setIsReportModalOpen(false)}
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-850 border border-slate-800 rounded text-xs text-slate-400 font-bold uppercase"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={exportingReport}
                      className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-black text-xs font-mono font-bold uppercase rounded cursor-pointer transition-colors shadow-md shadow-amber-500/10 flex items-center gap-1.5"
                    >
                      {exportingReport ? 'Running Analyzer...' : 'Compile Audit PDF'}
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}

      {/* QUICK MODAL 2: FAST NEW STUDENT ENROLLMENT */}
      {isEnrollModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-slate-800 rounded-lg max-w-md w-full p-6 space-y-5 relative shadow-2xl">
            <button 
              onClick={() => setIsEnrollModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 bg-slate-900 border border-slate-800 rounded text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1 border-b border-slate-850 pb-3">
              <span className="text-[9px] font-mono font-bold text-amber-500 uppercase tracking-wider block">ACADEMIC REGISTRAR</span>
              <h3 className="text-base font-serif font-bold text-white">Fast-Track Student Enrollment</h3>
              <p className="text-[11px] text-slate-500">Quickly register a new scholar and instantly deploy their default LMS database account.</p>
            </div>

            <form onSubmit={handleFastEnrollSubmit} className="space-y-4">
              {fastEnrollCapacityWarning && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded text-xs space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-rose-400">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>Capacity Exceeded Notice</span>
                  </div>
                  <p className="text-[11px] text-slate-300">{fastEnrollCapacityWarning}</p>
                </div>
              )}

              {enrollSuccess ? (
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg text-center space-y-2 animate-pulse">
                  <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                  <p className="text-xs font-bold uppercase tracking-wider">Enrollment Authorized!</p>
                  <p className="text-[11px] text-slate-400">Student and User database profile initialized in local storage.</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5 col-span-2">
                      <label className="text-[10px] text-slate-500 uppercase font-bold">Scholar Full Name</label>
                      <input 
                        type="text" 
                        required
                        value={fastStudent.name}
                        onChange={(e) => setFastStudent({ ...fastStudent, name: e.target.value })}
                        placeholder="e.g. Rahul Nair"
                        className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[10px] text-slate-500 uppercase font-bold">Email Address</label>
                      <input 
                        type="email" 
                        required
                        value={fastStudent.email}
                        onChange={(e) => setFastStudent({ ...fastStudent, email: e.target.value })}
                        placeholder="name@gmail.com"
                        className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[10px] text-slate-500 uppercase font-bold">Contact Number</label>
                      <input 
                        type="text" 
                        value={fastStudent.phone}
                        onChange={(e) => setFastStudent({ ...fastStudent, phone: e.target.value })}
                        placeholder="+91 8289900297"
                        className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[10px] text-slate-500 uppercase font-bold">Syllabus Program</label>
                      {coursesList.length === 0 ? (
                        <div className="p-2 bg-amber-500/10 border border-amber-500/30 rounded text-[10px] text-amber-300">
                          ⚠️ No courses created yet. Admin must add courses before fast enrollment.
                        </div>
                      ) : (
                        <select 
                          value={fastStudent.courseId}
                          onChange={(e) => setFastStudent({ ...fastStudent, courseId: e.target.value })}
                          className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 focus:outline-none"
                        >
                          {coursesList.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex justify-between items-center">
                        <label className="text-[10px] text-slate-500 uppercase font-bold">Target Cohort Batch</label>
                        {(() => {
                          const selBatch = batchesList.find(b => b.id === fastStudent.batchId);
                          const count = studentsList.filter(s => s.batchId === fastStudent.batchId && s.status !== 'INACTIVE').length;
                          const maxCap = selBatch?.maxCapacity ?? 30;
                          const isFull = count >= maxCap;
                          return (
                            <span className={`text-[9px] font-mono ${isFull ? 'text-rose-400 font-bold' : 'text-emerald-400'}`}>
                              {count}/{maxCap} {isFull ? 'FULL' : 'filled'}
                            </span>
                          );
                        })()}
                      </div>
                      <select 
                        value={fastStudent.batchId}
                        onChange={(e) => {
                          setFastStudent({ ...fastStudent, batchId: e.target.value });
                          setFastEnrollCapacityWarning(null);
                        }}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 focus:outline-none"
                      >
                        {batchesList.map(b => {
                          const count = studentsList.filter(s => s.batchId === b.id && s.status !== 'INACTIVE').length;
                          const maxCap = b.maxCapacity ?? 30;
                          const isFull = count >= maxCap;
                          return (
                            <option key={b.id} value={b.id}>
                              {b.name} ({count}/{maxCap} {isFull ? '• FULL' : ''})
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  </div>

                  {/* BATCH CAPACITY WARNING BOX */}
                  {(() => {
                    const selBatch = batchesList.find(b => b.id === fastStudent.batchId);
                    const count = studentsList.filter(s => s.batchId === fastStudent.batchId && s.status !== 'INACTIVE').length;
                    const maxCap = selBatch?.maxCapacity ?? 30;
                    const isFull = count >= maxCap;

                    if (!isFull) return null;

                    return (
                      <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-lg text-amber-300 space-y-2">
                        <div className="flex items-center gap-2 font-bold text-amber-400 text-xs uppercase tracking-wide">
                          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                          <span>⚠️ Target Batch Full Warning</span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-snug">
                          <strong className="text-amber-200">{selBatch?.name}</strong> has reached its maximum capacity limit of <strong className="font-mono text-amber-400">{maxCap} students</strong> ({count}/{maxCap} filled).
                        </p>
                        <div className="flex items-center gap-2 pt-1 border-t border-amber-500/20">
                          <input 
                            type="checkbox"
                            id="fastEnrollOverrideCheck"
                            checked={fastEnrollOverrideConfirmed}
                            onChange={(e) => setFastEnrollOverrideConfirmed(e.target.checked)}
                            className="w-3.5 h-3.5 accent-amber-500 cursor-pointer rounded"
                          />
                          <label htmlFor="fastEnrollOverrideCheck" className="text-[11px] text-amber-200 font-semibold cursor-pointer select-none">
                            I understand this batch is full and wish to proceed with enrollment
                          </label>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="pt-2 border-t border-slate-850 flex justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsEnrollModalOpen(false);
                        setFastEnrollCapacityWarning(null);
                        setFastEnrollOverrideConfirmed(false);
                      }}
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-850 border border-slate-800 rounded text-xs text-slate-400 font-bold uppercase"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-black text-xs font-mono font-bold uppercase rounded cursor-pointer transition-colors shadow-md shadow-amber-500/10"
                    >
                      Issue Scholar Admission
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}

      {/* QUICK MODAL 3: BATCH HOUR SCHEDULER */}
      {isSchedModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-slate-950 border border-slate-800 rounded-lg max-w-md w-full p-6 space-y-5 relative shadow-2xl">
            <button 
              onClick={() => setIsSchedModalOpen(false)}
              className="absolute top-4 right-4 p-1.5 bg-slate-900 border border-slate-800 rounded text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1 border-b border-slate-850 pb-3">
              <span className="text-[9px] font-mono font-bold text-amber-500 uppercase tracking-wider block">CLASSROOM COORDINATOR</span>
              <h3 className="text-base font-serif font-bold text-white">Schedule Batch Hourly Session</h3>
              <p className="text-[11px] text-slate-500">Configure custom daily time slots, assign rooms, and provision online study room links dynamically.</p>
            </div>

            <form onSubmit={handleFastScheduleSubmit} className="space-y-4">
              {scheduleSuccess ? (
                <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-lg text-center space-y-2 animate-pulse">
                  <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                  <p className="text-xs font-bold uppercase tracking-wider">Session Registered & Synced!</p>
                  <p className="text-[11px] text-slate-400">Batch timetable updated. Notification dispatched to students.</p>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[10px] text-slate-500 uppercase font-bold font-mono">Target Batch</label>
                      <select 
                        value={fastSchedule.batchId}
                        onChange={(e) => setFastSchedule({ ...fastSchedule, batchId: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 focus:outline-none"
                      >
                        <option value="b-1">Web Dev Elite Batch A</option>
                        <option value="b-2">Integrated Marketing Cohort B</option>
                        <option value="b-3">AI Business Weekend</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[10px] text-slate-500 uppercase font-bold font-mono">Course Syllabus</label>
                      {coursesList.length === 0 ? (
                        <div className="p-2 bg-amber-500/10 border border-amber-500/30 rounded text-[10px] text-amber-300">
                          No active courses available.
                        </div>
                      ) : (
                        <select 
                          value={fastSchedule.courseId}
                          onChange={(e) => setFastSchedule({ ...fastSchedule, courseId: e.target.value })}
                          className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 focus:outline-none"
                        >
                          {coursesList.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] text-slate-500 uppercase font-bold font-mono">Subject Paper</label>
                    {subjectsList.length === 0 ? (
                      <div className="p-2 bg-amber-500/10 border border-amber-500/30 rounded text-[10px] text-amber-300">
                        No subjects published yet.
                      </div>
                    ) : (
                      <select 
                        value={fastSchedule.subjectId}
                        onChange={(e) => setFastSchedule({ ...fastSchedule, subjectId: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 focus:outline-none"
                      >
                        {subjectsList.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.code})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-[10px] text-slate-500 uppercase font-bold font-mono">Physical Room Lab</label>
                      <input 
                        type="text" 
                        required
                        value={fastSchedule.room}
                        onChange={(e) => setFastSchedule({ ...fastSchedule, room: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[10px] text-slate-500 uppercase font-bold font-mono">Session Mode</label>
                      <select 
                        value={fastSchedule.type}
                        onChange={(e) => setFastSchedule({ ...fastSchedule, type: e.target.value as any })}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-2 text-xs text-slate-200 focus:outline-none"
                      >
                        <option value="HYBRID">Hybrid Broadcast</option>
                        <option value="PHYSICAL">Physical Attendance only</option>
                        <option value="ONLINE">Zoom Streaming Link</option>
                        <option value="LAB">Concept Sandbox Laboratory</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="space-y-1.5 col-span-1">
                      <label className="text-[10px] text-slate-500 uppercase font-bold font-mono">Date</label>
                      <input 
                        type="date" 
                        required
                        value={fastSchedule.date}
                        onChange={(e) => setFastSchedule({ ...fastSchedule, date: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-2 text-xs text-slate-100 font-mono"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[10px] text-slate-500 uppercase font-bold font-mono">Start Time</label>
                      <input 
                        type="text" 
                        required
                        value={fastSchedule.startTime}
                        onChange={(e) => setFastSchedule({ ...fastSchedule, startTime: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-2 text-xs text-slate-100 font-mono"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[10px] text-slate-500 uppercase font-bold font-mono">End Time</label>
                      <input 
                        type="text" 
                        required
                        value={fastSchedule.endTime}
                        onChange={(e) => setFastSchedule({ ...fastSchedule, endTime: e.target.value })}
                        className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-2 text-xs text-slate-100 font-mono"
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-850 flex justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setIsSchedModalOpen(false)}
                      className="px-4 py-2 bg-slate-900 hover:bg-slate-850 border border-slate-800 rounded text-xs text-slate-400 font-bold uppercase"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-black text-xs font-mono font-bold uppercase rounded cursor-pointer transition-colors shadow-md shadow-amber-500/10"
                    >
                      Deploy Hour Slot
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Individual Profile Modal View */}
      <IndividualProfileModal 
        isOpen={isProfileModalOpen}
        onClose={() => {
          setIsProfileModalOpen(false);
          setProfileInitialEditMode(false);
        }}
        target={profileTarget}
        currentUser={activeUser}
        initialEditMode={profileInitialEditMode}
        onUserUpdated={(updatedUser) => {
          if (activeUser && updatedUser.id === activeUser.id) {
            setActiveUser(updatedUser);
          }
        }}
        onRefreshAllData={handleRefreshAllData}
      />

      {/* Floating ChatGPT Astra Student Support Widget */}
      {activePortalTab !== 'astra-ai' && (
        <StudentAiAssistant
          studentName={activeUser.name}
          userRole={activeUser.role}
          institutionName={activeTenant?.institutionName || settings.logoText}
          courseName={
            activeStudentProfile
              ? coursesList.find((c) => c.id === activeStudentProfile.courseId)?.name
              : undefined
          }
        />
      )}

      {/* SaaS Global Conversion & Institutional Access Modals */}
      <TrialRequestModal
        isOpen={isTrialModalOpen}
        onClose={() => setIsTrialModalOpen(false)}
      />
      <QuoteEnquiryModal
        isOpen={isQuoteModalOpen}
        onClose={() => setIsQuoteModalOpen(false)}
      />
      <InstitutionLoginModal
        isOpen={isInstitutionLoginOpen}
        initialTenantId={loginTargetTenantId}
        onClose={() => setIsInstitutionLoginOpen(false)}
        onLoginSuccess={(tenant, role, user) => {
          handleTenantLaunch(tenant, role, user);
        }}
        onOpenSuperAdminConsole={() => setCurrentView('super-admin')}
        onOpenManualAuthGateway={(mode = 'signin') => {
          setIsInstitutionLoginOpen(false);
          setAuthInitialMode(mode);
          setCurrentView('login');
        }}
      />

    </div>
  );
}
