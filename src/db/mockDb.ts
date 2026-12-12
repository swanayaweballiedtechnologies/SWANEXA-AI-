/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { Tenant } from '../types/saas';
import { buildIsolatedTenantSeed } from './tenantSeed';

// Types & Database Schema
export type UserRole =
  | 'SUPER_ADMIN'
  | 'MD'
  | 'PRINCIPAL'
  | 'HOD'
  | 'ADMIN'
  | 'ACADEMIC_ADMIN'
  | 'EXAM_CONTROLLER'
  | 'COURSE_DIRECTOR'
  | 'INSTRUCTOR'
  | 'TRAINER'
  | 'TUTOR'
  | 'EVENT_COORDINATOR'
  | 'OFFICE_STAFF'
  | 'STUDENT'
  | 'ALUMNI'
  | 'REVIEWER'
  | 'FINANCE'
  | 'COUNSELLOR'
  | 'CAREER'
  | 'EMPLOYER'
  | 'PARENT'
  | 'STAFF'
  | 'COURSE_MANAGER'
  | 'REGISTERED_USER';

export interface User {
  id: string;
  username?: string;
  email: string;
  name: string;
  role: UserRole;
  tenantId?: string;
  department?: string;
  isDemo?: boolean;
  avatarUrl?: string;
  avatarFocus?: 'center' | 'top';
  phone?: string;
  guardianName?: string;
  guardianPhone?: string;
  academicBackground?: string;
  skills?: string[];
  bio?: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt?: string;
  isVerified?: boolean;
  studentIds?: string[];
  guardianPin?: string;
  whatsappPhone?: string;
  whatsappOptIn?: boolean;
  preferredCourseId?: string;
}

export interface IndustryTieUp {
  id: string;
  partnerName: string;
  sector: string;
  tieUpType: 'PLACEMENT_MOUS' | 'LAB_SPONSOR' | 'INTERNSHIP_TRACK' | 'JOINT_CERTIFICATION';
  seatsAllocated: number;
  activeSince: string;
  coordinator: string;
  status: 'ACTIVE' | 'RENEWAL_PENDING';
}

export interface Student {
  id: string; // matches user id or unique
  studentId: string; // e.g., SMA-2026-001
  admissionNumber: string; // e.g., ADM-2026-4012
  userId: string;
  name: string;
  email: string;
  phone: string;
  whatsappPhone?: string;
  whatsappOptIn?: boolean;
  guardianName: string;
  guardianPhone: string;
  academicBackground: string;
  avatarUrl?: string;
  status: 'ACTIVE' | 'INACTIVE' | 'ALUMNI';
  courseId: string;
  batchId: string;
  semesterId: string;
  enrollmentDate: string;
  skills: string[];
  projectsCount: number;
  certificatesCount: number;
  attendancePercentage: number;
  outstandingBalance: number;
  careerReadinessScore: number;
}

export interface Instructor {
  id: string;
  userId: string;
  name: string;
  email: string;
  phone: string;
  qualification: string;
  specialization: string;
  experience: string;
  bio: string;
  avatarUrl?: string;
  status: 'ACTIVE' | 'INACTIVE';
  assignedSubjects: string[]; // Subject IDs
}

export interface Course {
  id: string;
  code: string; // e.g. SMA-ADWDVC
  name: string;
  description: string;
  duration: string; // e.g. "12 Months"
  level: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'DIPLOMA';
  eligibility: string;
  fee: number; // in INR
  mode: 'PHYSICAL' | 'ONLINE' | 'HYBRID';
  status: 'ACTIVE' | 'ARCHIVED';
  thumbnailUrl: string;
  coordinator: string;
  learningObjectives: string[];
  careerOutcomes: string[];
}

export interface Semester {
  id: string;
  courseId: string;
  name: string; // e.g., Semester 1, Semester 2
  code: string;
}

export interface Subject {
  id: string;
  semesterId: string;
  code: string;
  name: string;
  credits: number;
  hours: number;
  description: string;
  learningOutcomes: string[];
  instructorId: string;
  assessmentMethod: string;
}

export interface Lesson {
  id: string;
  subjectId: string;
  title: string;
  description: string;
  videoUrl?: string;
  documentUrl?: string;
  documentName?: string; // Attached PDF name
  duration: string; // e.g., 45 mins
}

export interface Batch {
  id: string;
  name: string;
  code: string;
  courseId: string;
  startDate: string;
  endDate: string;
  schedule: string; // e.g., "Mon, Wed, Fri (10 AM - 1 PM)"
  instructorId: string;
  status: 'UPCOMING' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';
  maxCapacity?: number;
}

export interface ClassSchedule {
  id: string;
  courseId: string;
  batchId: string;
  subjectId: string;
  instructorId: string;
  date: string;
  startTime: string;
  endTime: string;
  room: string;
  meetingLink?: string;
  type: 'PHYSICAL' | 'ONLINE' | 'HYBRID' | 'WORKSHOP' | 'LAB' | 'HACKATHON';
}

export interface AttendanceRecord {
  id: string;
  classId: string;
  studentId: string;
  status: 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
  date: string;
  hour: number; // Hourly tracking (e.g. Hour 1, Hour 2, Hour 3, Hour 4)
}

export interface Assignment {
  id: string;
  title: string;
  description: string;
  subjectId: string;
  deadline: string;
  maxMarks: number;
  attachmentUrl?: string;
  submissionType: 'FILE' | 'LINK' | 'TEXT';
}

export interface Submission {
  id: string;
  assignmentId: string;
  studentId: string;
  submittedAt: string;
  content: string; // description, link or file name
  fileUrl?: string;
  status: 'PENDING' | 'SUBMITTED' | 'LATE' | 'EVALUATED';
  marksObtained?: number;
  feedback?: string;
  gradedBy?: string;
}

export interface Exam {
  id: string;
  name: string;
  courseId: string;
  semesterId: string;
  subjectId: string;
  date: string;
  duration: string;
  maxMarks: number;
  passingMarks: number;
  type: 'INTERNAL' | 'EXTERNAL' | 'SEM_FINAL' | 'QUIZ' | 'PRACTICAL' | 'PROJECT_EVAL' | 'VIVA';
}

export interface ExamResult {
  id: string;
  examId: string;
  studentId: string;
  marks: number;
  grade: string; // A+, A, B+, B, C, D, F
  pass: boolean;
  remarks: string;
  gradedBy: string;
}

export interface ExamAnnouncement {
  id: string;
  title: string;
  message: string;
  urgent: boolean;
  date: string;
  examDate?: string;
  startTime?: string;
  endTime?: string;
  examType?: 'SEMESTER_FINAL' | 'MID_TERM' | 'MCQ_ASSESSMENT' | 'PRACTICAL_JURY' | 'RE_EXAM';
  subjectCode?: string;
  subjectName?: string;
  courseId?: string;
  courseName?: string;
  batchId?: string;
  examId?: string;
  venue?: string;
  deliveryMode?: 'ONLINE_PORTAL' | 'CAMPUS_CENTER' | 'HYBRID';
  registrationDeadline?: string;
  instructions?: string;
  pdfUrl?: string;
  youtubeUrl?: string;
  active: boolean;
  approvalStatus?: 'OFFICIAL' | 'PENDING_MD' | 'ARCHIVED';
  createdById?: string;
  createdByName?: string;
  createdByRole?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ExamStudentSubmission {
  studentId: string;
  studentName: string;
  submittedAt: string;
  answerText: string;
  answerFileUrl?: string;
  marksObtained?: number;
  graded: boolean;
  feedback?: string;
}

export interface ExamCenter {
  id: string;
  name: string;
  location: string;
  totalCapacity: number;
  availableSeats: number;
}

export interface ExamRegistration {
  id: string;
  examSessionId: string;
  examTitle: string;
  subjectCode: string;
  subjectName: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentRegisterNo: string;
  courseId: string;
  courseName: string;
  batchId: string;
  batchName: string;
  registrationDate: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  hallTicketNo?: string;
  seatNumber?: string;
  examCenterId?: string; // Link to ExamCenter
  examCenterName?: string;
  rejectionReason?: string;
  approvedBy?: string;
  approvedAt?: string;
  feePaid: boolean;
  attendanceEligible: boolean;
}

export interface ExamSession {
  id: string;
  title: string;
  subjectCode: string;
  subjectName: string;
  courseId: string;
  batchId: string;
  scheduledDate: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  totalMarks: number;
  passMarks: number;
  status: 'SCHEDULED' | 'LIVE' | 'COMPLETED' | 'CANCELLED';
  registrationOpen?: boolean;
  registrationDeadline?: string;
  examFee?: number;
  venue?: string;
  pdfQuestionPaperUrl?: string;
  pdfQuestionPaperName?: string;
  youtubeVideoUrl?: string;
  instructions: string[];
  studentSubmissions?: ExamStudentSubmission[];
}

export interface ExamQuestionPaper {
  id: string;
  title: string;
  subjectCode: string;
  subjectName: string;
  courseId: string;
  courseName: string;
  durationMinutes: number;
  totalMarks: number;
  passMarks: number;
  instructions: string;
  paperContent: string;
  paperFileName?: string;
  paperFileType?: string;
  paperFileDataUrl?: string;
  createdById: string;
  createdByName: string;
  mdVerificationStatus: 'PENDING_MD' | 'VERIFIED' | 'REJECTED';
  mdVerifiedBy?: string;
  mdVerifiedAt?: string;
  mdRemarks?: string;
  createdAt: string;
  updatedAt: string;
}

export interface McqQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  marks: number;
}

export interface McqExam {
  id: string;
  title: string;
  subjectCode: string;
  subjectName: string;
  courseId: string;
  courseName: string;
  durationMinutes: number;
  totalMarks: number;
  passMarks: number;
  questions: McqQuestion[];
  createdById: string;
  createdByName: string;
  mdVerificationStatus: 'PENDING_MD' | 'VERIFIED' | 'REJECTED';
  mdVerifiedBy?: string;
  mdVerifiedAt?: string;
  mdRemarks?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StudentExamSubmission {
  id: string;
  mode: 'ANSWERBOOK' | 'MCQ';
  examRefId: string;
  examTitle: string;
  subjectCode: string;
  userId: string;
  studentId: string;
  studentName: string;
  studentRegisterNo: string;
  answerNotes?: string;
  answerFileName?: string;
  answerFileType?: string;
  answerFileDataUrl?: string;
  mcqAnswers?: Record<string, number>;
  autoScore?: number;
  maxMarks: number;
  passMarks: number;
  marksObtained?: number;
  grade?: string;
  pass?: boolean;
  evaluationStatus: 'SUBMITTED' | 'INSTRUCTOR_EVALUATED' | 'MD_VERIFIED' | 'RETURNED';
  evaluatorId?: string;
  evaluatorName?: string;
  evaluatorRemarks?: string;
  evaluatedAt?: string;
  mdVerifiedBy?: string;
  mdVerifiedAt?: string;
  mdVerificationRemarks?: string;
  submittedAt: string;
  updatedAt: string;
}

export interface Project {
  id: string;
  title: string;
  description: string;
  studentId: string;
  instructorId: string;
  semesterId: string;
  startDate: string;
  deadline: string;
  repoUrl?: string;
  liveUrl?: string;
  documentationUrl?: string;
  status: 'IDEA' | 'APPROVED' | 'DEVELOPMENT' | 'REVIEW' | 'COMPLETED';
  score?: number;
  feedback?: string;
}

export interface Hackathon {
  id: string;
  name: string;
  theme: string;
  description: string;
  date: string;
  duration: string; // e.g., 48 Hours
  location: string;
  mode: 'PHYSICAL' | 'ONLINE' | 'HYBRID';
  registrationDeadline: string;
  prizes: string[];
  rules: string[];
}

export interface HackathonRegistration {
  id: string;
  hackathonId: string;
  studentId: string;
  teamName: string;
  projectName?: string;
  projectDescription?: string;
  score?: number;
  rank?: string;
}

export interface AcademyReview {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: string;
  courseId: string;
  courseName: string;
  rating: number;
  title: string;
  comment: string;
  status: 'PUBLISHED' | 'FLAGGED';
  verifiedStudent: boolean;
  helpfulCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Certificate {
  id: string; // Used as Certificate Verification ID
  studentId: string;
  studentName: string;
  courseId: string;
  courseName: string;
  issueDate: string;
  completionDate: string;
  grade: string;
  type: 'COMPLETION' | 'DIPLOMA' | 'ADVANCED_DIPLOMA' | 'WORKSHOP' | 'ACHIEVEMENT';
  signatory: string;
  verificationUrl: string;
  qrCodeUrl?: string;
}

export type PaymentCategory =
  | 'TUITION'
  | 'EXAMINATION'
  | 'LAB_STUDIO'
  | 'ADMISSION'
  | 'HOSTEL_TRANSPORT'
  | 'CONDONATION_FEE'
  | 'ATTENDANCE_FINE'
  | 'LIBRARY_FINE'
  | 'LATE_FEE'
  | 'MISCELLANEOUS';

export type TransactionStatus = 'PAID' | 'PARTIAL' | 'PENDING';

export type FineCategory =
  | 'ATTENDANCE_FINE'
  | 'LATE_FEE'
  | 'LIBRARY_FINE'
  | 'LAB_DAMAGE'
  | 'CONDONATION_FEE'
  | 'DISCIPLINARY';

export type FeeDocumentCategory =
  | 'EDUCATIONAL_PDF'
  | 'CONDONATION_POLICY_PDF'
  | 'FINE_NOTICE_PDF'
  | 'SYLLABUS_HANDBOOK'
  | 'CONDONATION_PROOF_PDF';

export interface FeeStructure {
  id: string;
  tenantId?: string;
  title: string;
  category: 'TUITION' | 'EXAMINATION' | 'LAB_STUDIO' | 'ADMISSION' | 'HOSTEL_TRANSPORT' | 'OTHER';
  amount: number;
  frequency: 'ONE_TIME' | 'SEMESTER' | 'ANNUAL' | 'MONTHLY';
  dueDate: string;
  courseId?: string;
  active: boolean;
  createdAt?: string;
}

export interface InvoicePaymentItem {
  id: string;
  invoiceId?: string;
  studentId?: string;
  studentName?: string;
  courseId?: string;
  feeHeadTitle?: string;
  category?: PaymentCategory;
  status?: TransactionStatus;
  amount: number;
  date: string;
  method: string;
  receiptNo: string;
  referenceNo?: string;
  recordedBy?: string;
  notes?: string;
  updatedAt?: string;
}

export interface Invoice {
  id: string;
  tenantId?: string;
  invoiceNo?: string;
  studentId: string;
  studentName?: string;
  courseId: string;
  category?: PaymentCategory;
  feeHeadTitle?: string;
  amount: number;
  discountAmount?: number;
  dueDate: string;
  status: 'PAID' | 'PARTIAL' | 'PENDING' | 'OVERDUE' | 'REFUNDED';
  paidAmount: number;
  notes?: string;
  createdAt?: string;
  payments: InvoicePaymentItem[];
}

export interface CondonationPolicy {
  id: string;
  tenantId?: string;
  title: string;
  minRequiredAttendance: number;
  condonableMinAttendance: number;
  baseCondonationFee: number;
  perPercentShortageFine: number;
  lateFeePerDay: number;
  policySummary: string;
  policyDocumentId?: string;
  policyDocumentTitle?: string;
  updatedBy: string;
  updatedAt: string;
}

export interface FineRecord {
  id: string;
  tenantId?: string;
  studentId: string;
  studentName: string;
  courseId: string;
  category: FineCategory;
  reason: string;
  amount: number;
  dueDate: string;
  status: 'PENDING' | 'PAID' | 'WAIVED';
  linkedInvoiceId?: string;
  issuedBy: string;
  issuedByRole: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CondonationRequest {
  id: string;
  tenantId?: string;
  studentId: string;
  studentName: string;
  courseId: string;
  currentAttendance: number;
  reason: string;
  supportingDocId?: string;
  supportingDocName?: string;
  status: 'PENDING_HOD' | 'HOD_RECOMMENDED' | 'APPROVED_WITH_FINE' | 'APPROVED_WAIVED' | 'REJECTED';
  hodRemarks?: string;
  hodReviewedBy?: string;
  hodReviewedAt?: string;
  finalRemarks?: string;
  finalReviewedBy?: string;
  finalReviewedAt?: string;
  assessedFineAmount?: number;
  linkedInvoiceId?: string;
  linkedFineId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FeeDocument {
  id: string;
  tenantId?: string;
  title: string;
  category: FeeDocumentCategory;
  courseId?: string;
  courseName?: string;
  department?: string;
  description?: string;
  fileName: string;
  storedFileName?: string;
  fileSizeBytes: number;
  mimeType?: 'application/pdf';
  dataUrl?: string;
  uploadedBy: string;
  uploadedByRole: string;
  uploadedByUserId?: string;
  createdAt: string;
}

export interface AdmissionApplication {
  id: string;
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
  status: 'NEW' | 'CONTACTED' | 'COUNSELLING' | 'APPLIED' | 'UNDER_REVIEW' | 'ACCEPTED' | 'REJECTED' | 'ENROLLED';
  leadSource: string;
  createdAt: string;
  departmentVerificationStatus?: 'PENDING' | 'VERIFIED' | 'RETURNED' | 'REJECTED';
  departmentVerifiedBy?: string;
  departmentVerifiedRole?: string;
  departmentVerifiedAt?: string;
  departmentRemarks?: string;
  mdVerificationStatus?: 'PENDING_MD' | 'VERIFIED' | 'REJECTED';
  mdVerifiedBy?: string;
  mdVerifiedAt?: string;
  mdRemarks?: string;
}

export interface CourseSelectionRegistration {
  id: string;
  userId: string;
  studentId: string;
  studentName: string;
  studentEmail?: string;
  studentPhone?: string;
  source?: string;
  courseId: string;
  courseCode?: string;
  courseTitle: string;
  courseCategory?: string;
  answers?: {
    levelFilter?: string;
    studyMode?: string;
    preferredBatch?: string;
    preferredSchedule?: string;
    qualification?: string;
    experienceLevel?: string;
    priorExperience?: string;
    careerGoals?: string;
    reason?: string;
  };
  status: 'PENDING' | 'DEPARTMENT_VERIFIED' | 'MD_VERIFIED' | 'APPROVED' | 'RETURNED' | 'REJECTED';
  departmentVerificationStatus: 'PENDING' | 'VERIFIED' | 'RETURNED' | 'REJECTED';
  departmentVerifiedBy?: string;
  departmentVerifiedRole?: string;
  departmentVerifiedAt?: string;
  departmentRemarks?: string;
  mdVerificationStatus: 'PENDING_MD' | 'VERIFIED' | 'REJECTED';
  mdVerifiedBy?: string;
  mdVerifiedAt?: string;
  mdRemarks?: string;
  captchaVerifiedAt?: string;
  timestamp?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Lead {
  id: string;
  name: string;
  email: string;
  phone: string;
  courseId: string;
  source: string; // Website, Social Media, WhatsApp, etc.
  status: 'NEW' | 'CONTACTED' | 'INTERESTED' | 'COUNSELLING' | 'APPLICATION' | 'CONVERTED' | 'LOST';
  notes: string;
  assignedTo: string;
  createdAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: string; // INFO, WARNING, SUCCESS, ERROR
  read: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  userEmail: string;
  userName: string;
  action: string;
  entity: string;
  previousValue?: string;
  newValue?: string;
  timestamp: string;
  ipAddress: string;
}

export interface AcademySettings {
  academyName: string;
  logoText: string;
  address: string;
  phone: string;
  adminWhatsAppPhone: string;
  email: string;
  website: string;
  currency: string;
  timezone: string;
  language: string;
}

export interface FrontPageCohortItem {
  title: string;
  subtitle: string;
  badgeText: string;
}

export interface FrontPagePillar {
  title: string;
  description: string;
}

export interface FrontPagePosterItem {
  id: string;
  title: string;
  caption: string;
  imageUrl: string;
  ctaLabel?: string;
  ctaUrl?: string;
}

export interface FrontPageConfig {
  id: string;
  faviconUrl: string;
  brandLogoUrl: string;
  brandWordmark: string;
  brandSubtitle: string;
  portalButtonLabel: string;
  heroEyebrow: string;
  heroHeadlinePrefix: string;
  heroHeadlineHighlight: string;
  heroHeadlineSuffix: string;
  heroDescription: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  cohortCardTitle: string;
  cohortLocationLabel: string;
  cohortItems: FrontPageCohortItem[];
  programsEyebrow: string;
  programsTitle: string;
  programsSubtitle: string;
  philosophyEyebrow: string;
  philosophyTitle: string;
  philosophyDescription: string;
  philosophyPillars: FrontPagePillar[];
  testimonialQuote: string;
  testimonialAuthor: string;
  testimonialRole: string;
  testimonialAvatarUrl: string;
  reviewsEyebrow: string;
  reviewsTitle: string;
  reviewsSubtitle: string;
  blogEyebrow: string;
  blogTitle: string;
  blogSubtitle: string;
  admissionsEyebrow: string;
  admissionsTitle: string;
  admissionsSubtitle: string;
  footerBrandTitle: string;
  footerDescription: string;
  contactEmail: string;
  contactPhone: string;
  contactLocation: string;
  copyrightText: string;
  showReviewsSection: boolean;
  showBlogSection: boolean;
  showAdmissionsSection: boolean;
  showMediaShowcaseSection: boolean;
  mediaSectionEyebrow: string;
  mediaSectionTitle: string;
  mediaSectionSubtitle: string;
  featuredVideoTitle: string;
  featuredVideoCaption: string;
  featuredVideoUrl: string;
  featuredVideoPosterUrl: string;
  posters: FrontPagePosterItem[];
  updatedAt: string;
  updatedBy: string;
}

// Global Static Data / Fallback for Fresh Launch
export const INITIAL_SETTINGS: AcademySettings = {
  academyName: "Swanaya Media Academy",
  logoText: "SWANAYA",
  address: "Thiruvananthapuram, Kerala, India",
  phone: "+91 8289900297",
  adminWhatsAppPhone: "+91 8289900297",
  email: "academy@swanayamedia.com",
  website: "https://academy.swanayamedia.com",
  currency: "INR (₹)",
  timezone: "Asia/Kolkata",
  language: "English"
};

export const INITIAL_FRONT_PAGE_CONFIG: FrontPageConfig = {
  id: "front_page",
  faviconUrl: "/favicon.svg",
  brandLogoUrl: "",
  brandWordmark: "SWANAYA",
  brandSubtitle: "ACADEMY",
  portalButtonLabel: "Enterprise Portal",
  heroEyebrow: "Swanaya Media Enterprises Wing",
  heroHeadlinePrefix: "Training that builds",
  heroHeadlineHighlight: "job-ready professionals",
  heroHeadlineSuffix: "— not just certificates.",
  heroDescription: "Swanaya Media Academy delivers elite industry-focused certification programs in AI Media Production, High-Frequency Web Development, and Digital Strategy. Crafted by real professionals for high-caliber learners.",
  heroPrimaryCta: "Apply Online",
  heroSecondaryCta: "Explore Curriculum",
  cohortCardTitle: "Next Cohorts Starting Oct 2026",
  cohortLocationLabel: "Location · Trivandrum & Online",
  cohortItems: [
    {
      title: "Web Development & Vibe Coding",
      subtitle: "Duration: 12 Months · Advanced Diploma",
      badgeText: "Limited Seats"
    },
    {
      title: "AI Media & Integrated Marketing",
      subtitle: "Duration: 6 Months · Diploma",
      badgeText: "Filling Fast"
    },
    {
      title: "AI & Business Communication",
      subtitle: "Duration: 3 Months · Professional Certification",
      badgeText: "Open"
    }
  ],
  programsEyebrow: "ACADEMIC ECOSYSTEM",
  programsTitle: "Programs of Swanaya Media Academy",
  programsSubtitle: "Strict industry curriculum engineered to elevate digital skills to corporate standards.",
  philosophyEyebrow: "THE COGNITIVE SHIFT",
  philosophyTitle: "Why Swanaya Media Academy?",
  philosophyDescription: "Most educational systems teach outdated, generic documentation. At Swanaya, we build real code alongside LLMs in high-frequency vibe environments. We shoot real cinema on high-grade cameras. We deploy live, monetizable SaaS platforms.",
  philosophyPillars: [
    {
      title: "100% Industry Aligned",
      description: "Direct integration with Swanaya Media Enterprise projects."
    },
    {
      title: "Vibe Coding Mastery",
      description: "Continuous AI collaboration tools to ship software at extreme speeds."
    },
    {
      title: "Production Studio Access",
      description: "Professional cameras, lighting sets, and audio post-suites."
    },
    {
      title: "Verified Student Reviews",
      description: "Transparent peer ratings and feedback across every program."
    }
  ],
  testimonialQuote: "Swanaya Media Academy transformed my perspective on engineering. I didn't just learn React; I learned how to build production-grade interfaces using advanced AI prompts. Within three weeks of completing my Advanced Diploma, I was hired by a major regional SaaS team.",
  testimonialAuthor: "Aravind K. Kumar",
  testimonialRole: "Lead Web Architect · Alumnus 2026",
  testimonialAvatarUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=Aravind",
  reviewsEyebrow: "STUDENT FEEDBACK",
  reviewsTitle: "Academy Reviews & Ratings",
  reviewsSubtitle: "Read candid feedback from enrolled scholars and graduates, or share your experience with our curriculum and studio mentorship.",
  blogEyebrow: "INTELLECTUAL CAPITAL",
  blogTitle: "Academy Blog & Insights",
  blogSubtitle: "Deep dives into AI engineering, digital strategy, and the future of media production from our expert faculty.",
  admissionsEyebrow: "ONLINE APPLICATION",
  admissionsTitle: "Join the Next Cohort",
  admissionsSubtitle: "No complex procedures. Fill in your details and an admission counselor will contact you within 24 hours.",
  footerBrandTitle: "SWANAYA MEDIA ACADEMY",
  footerDescription: "Swanaya Media Academy is the official elite training and certification division of Swanaya Media Enterprises. Providing expert corporate readiness in AI, design, and software systems.",
  contactEmail: "academy@swanayamedia.com",
  contactPhone: "+91 8289900297",
  contactLocation: "Thiruvananthapuram, Kerala",
  copyrightText: "© 2026 Swanaya Media Academy. Training & Certification Wing of Swanaya Media Enterprises. All Rights Reserved.",
  showReviewsSection: true,
  showBlogSection: true,
  showAdmissionsSection: true,
  showMediaShowcaseSection: true,
  mediaSectionEyebrow: "CAMPUS SPOTLIGHT",
  mediaSectionTitle: "Posters & Featured Video",
  mediaSectionSubtitle: "Explore official academy posters, upcoming studio workshops, and featured campus reels.",
  featuredVideoTitle: "Inside Swanaya Media Academy",
  featuredVideoCaption: "Take a closer look at our cinema stages, AI engineering studios, and live cohort builds.",
  featuredVideoUrl: "",
  featuredVideoPosterUrl: "",
  posters: [],
  updatedAt: "2026-10-01T00:00:00.000Z",
  updatedBy: "System Default"
};

export const INITIAL_COURSES: Course[] = [];
export const INITIAL_SEMESTERS: Semester[] = [];
export const INITIAL_SUBJECTS: Subject[] = [];
export const INITIAL_LESSONS: Lesson[] = [];
export const INITIAL_BATCHES: Batch[] = [];

export const INITIAL_USERS: User[] = [
  { id: "usr-superadmin", username: "AADITHYAN M MENON", email: "swanayamediaenterprisesadmins@gmail.com", name: "AADITHYAN M MENON (Super Admin)", role: "SUPER_ADMIN", avatarUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=SwanexaAdmin", status: "ACTIVE", createdAt: "2026-01-01", isVerified: true },
  { id: "usr-md", username: "aadithyan", email: "aadithyan.menon@swanayamedia.com", name: "AADITHYAN M MENON", role: "MD", avatarUrl: "https://api.dicebear.com/7.x/adventurer/svg?seed=AdithyanMenon", status: "ACTIVE", createdAt: "2026-01-01", isVerified: true },
  { id: "usr-principal", username: "principal", email: "principal@swanayamedia.com", name: "Academy Principal", role: "PRINCIPAL", avatarUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=Principal", status: "ACTIVE", createdAt: "2026-01-01", isVerified: true },
  { id: "usr-hod", username: "hod", email: "hod@swanayamedia.com", name: "Head of Department (HOD)", role: "HOD", department: "Media & Computer Engineering", avatarUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=HODLead", status: "ACTIVE", createdAt: "2026-01-01", isVerified: true },
  { id: "usr-navven", username: "navven", email: "navven.admin@swanayamedia.com", name: "NAVVEN (Administrator)", role: "ADMIN", avatarUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=Naveen", status: "ACTIVE", createdAt: "2026-01-02", isVerified: true },
  { id: "usr-trainer", username: "trainer", email: "trainer@swanayamedia.com", name: "Lead Studio Trainer", role: "TRAINER", department: "Cinema & AI Labs", avatarUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=StudioTrainer", status: "ACTIVE", createdAt: "2026-01-03", isVerified: true },
  { id: "usr-reviewer", username: "reviewer", email: "reviewer@swanayamedia.com", name: "Academic Reviewer", role: "REVIEWER", avatarUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=Reviewer", status: "ACTIVE", createdAt: "2026-01-05", isVerified: true },
  { id: "usr-alumni", username: "alumni", email: "alumni@swanayamedia.com", name: "Alumni Graduate", role: "ALUMNI", avatarUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=Alumni", status: "ACTIVE", createdAt: "2026-01-08", isVerified: true }
];

export const INITIAL_INSTRUCTORS: Instructor[] = [];
export const INITIAL_STUDENTS: Student[] = [];
export const INITIAL_CLASSES: ClassSchedule[] = [];
export const INITIAL_ATTENDANCE: AttendanceRecord[] = [];
export const INITIAL_ASSIGNMENTS: Assignment[] = [];
export const INITIAL_SUBMISSIONS: Submission[] = [];
export const INITIAL_EXAMS: Exam[] = [];
export const INITIAL_EXAM_RESULTS: ExamResult[] = [];
export const INITIAL_PROJECTS: Project[] = [];
export const INITIAL_HACKATHONS: Hackathon[] = [];
export const INITIAL_HACKATHON_REGISTRATIONS: HackathonRegistration[] = [];
export const INITIAL_CERTIFICATES: Certificate[] = [];
export const INITIAL_INVOICES: Invoice[] = [];
export const INITIAL_LEADS: Lead[] = [];
export const INITIAL_APPLICATIONS: AdmissionApplication[] = [];
export const INITIAL_NOTIFICATIONS: Notification[] = [];
export const INITIAL_AUDIT_LOGS: AuditLog[] = [];

export const INITIAL_EXAM_ANNOUNCEMENTS: ExamAnnouncement[] = [];

export const INITIAL_EXAM_SESSIONS: ExamSession[] = [];

export const INITIAL_EXAM_REGISTRATIONS: ExamRegistration[] = [];

export const INITIAL_REVIEWS: AcademyReview[] = [];

export const INITIAL_QUESTION_PAPERS: ExamQuestionPaper[] = [];

export const INITIAL_MCQ_EXAMS: McqExam[] = [];

export const INITIAL_EXAM_SUBMISSIONS: StudentExamSubmission[] = [];

// Helper database controller with isolated multi-tenant localStorage namespaces
export class SwanayaDatabase {
  private static isInitializing = false;
  private static activeTenantId: string =
    typeof window !== 'undefined'
      ? localStorage.getItem('swanexa_active_tenant_id') || 'ten-swanaya-academy'
      : 'ten-swanaya-academy';
  private static activeTenantMeta: Tenant | null = (() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem('swanexa_active_tenant_meta');
      return raw ? (JSON.parse(raw) as Tenant) : null;
    } catch {
      return null;
    }
  })();

  static getActiveTenantId(): string {
    return this.activeTenantId || 'ten-swanaya-academy';
  }

  static getActiveTenant(): Tenant | null {
    return this.activeTenantMeta;
  }

  private static prefixForTenant(tenantId: string): string {
    return tenantId === 'ten-swanaya-academy' ? 'sma_' : `swanexa_${tenantId}_`;
  }

  private static storageKey(key: string): string {
    return `${this.prefixForTenant(this.getActiveTenantId())}${key}`;
  }

  static setActiveTenant(tenant: Tenant | string) {
    const tenantId = typeof tenant === 'string' ? tenant : tenant.id;
    const tenantObj = typeof tenant === 'string' ? null : tenant;
    this.activeTenantId = tenantId || 'ten-swanaya-academy';
    if (typeof window !== 'undefined') {
      localStorage.setItem('swanexa_active_tenant_id', this.activeTenantId);
      if (tenantObj) {
        this.activeTenantMeta = tenantObj;
        localStorage.setItem('swanexa_active_tenant_meta', JSON.stringify(tenantObj));
      } else if (this.activeTenantId === 'ten-swanaya-academy') {
        this.activeTenantMeta = null;
        localStorage.removeItem('swanexa_active_tenant_meta');
      }
    }

    if (tenantObj && this.activeTenantId !== 'ten-swanaya-academy') {
      this.ensureTenantSeeded(tenantObj);
    } else {
      this.init();
    }
  }

  static ensureTenantSeeded(tenant: Tenant) {
    const prefix = this.prefixForTenant(tenant.id);
    const seededMarker = `${prefix}seeded_v2`;
    if (localStorage.getItem(seededMarker)) return;

    const seed = buildIsolatedTenantSeed(tenant);
    Object.entries(seed).forEach(([key, value]) => {
      if (!localStorage.getItem(`${prefix}${key}`)) {
        localStorage.setItem(`${prefix}${key}`, JSON.stringify(value));
      }
    });
    localStorage.setItem(seededMarker, 'true');
  }

  static resetSandboxWorkspace(tenant: Tenant): boolean {
    const allowedSandboxIds = new Set(['ten-early-college', 'ten-early-academy', 'ten-demo-sandbox']);
    if (!tenant || !allowedSandboxIds.has(tenant.id)) {
      return false;
    }
    if (typeof window !== 'undefined') {
      const prefix = this.prefixForTenant(tenant.id);
      const keysToDelete: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(prefix)) {
          keysToDelete.push(k);
        }
      }
      keysToDelete.forEach((k) => localStorage.removeItem(k));
    }
    this.ensureTenantSeeded(tenant);
    return true;
  }

  static init() {
    if (this.isInitializing) return;
    this.isInitializing = true;

    try {
      const activeId = this.getActiveTenantId();
      if (activeId !== 'ten-swanaya-academy') {
        if (this.activeTenantMeta && this.activeTenantMeta.id === activeId) {
          this.ensureTenantSeeded(this.activeTenantMeta);
        }
        return;
      }

      if (!localStorage.getItem("sma_database_purged_all_demo_v5")) {
        localStorage.setItem("sma_database_purged_all_demo_v5", "true");
        this.clearAllPreloadedData();
      }

      const keys = {
        settings: INITIAL_SETTINGS,
        frontPageConfig: INITIAL_FRONT_PAGE_CONFIG,
        courses: [],
        semesters: [],
        subjects: [],
        lessons: [],
        batches: [],
        users: INITIAL_USERS,
        instructors: [],
        students: [],
        classes: [],
        attendance: [],
        assignments: [],
        submissions: [],
        exams: [],
        results: [],
        projects: [],
        hackathons: [],
        hackathonRegistrations: [],
        certificates: [],
        feeStructures: [],
        invoices: [],
        condonationPolicies: [],
        fines: [],
        condonationRequests: [],
        feeDocuments: [],
        leads: [],
        applications: [],
        courseRegistrations: [],
        notifications: [],
        auditLogs: [],
        examAnnouncements: [],
        examSessions: [],
        examRegistrations: [],
        reviews: [],
        questionPapers: [],
        mcqExams: [],
        examSubmissions: [],
        industryTieUps: []
      };

      Object.entries(keys).forEach(([key, defaultValue]) => {
        if (!localStorage.getItem(`sma_${key}`)) {
          localStorage.setItem(`sma_${key}`, JSON.stringify(defaultValue));
        }
      });

      const existingUsersRaw = localStorage.getItem("sma_users");
      const existingUsers: User[] = existingUsersRaw ? JSON.parse(existingUsersRaw) : [];
      if (Array.isArray(existingUsers)) {
        let changed = false;
        let nextUsers = [...existingUsers];
        for (const roleName of ["PRINCIPAL", "HOD", "TRAINER", "SUPER_ADMIN"] as UserRole[]) {
          if (!nextUsers.some((u) => u.role === roleName)) {
            const roleSeed = INITIAL_USERS.find((u) => u.role === roleName);
            if (roleSeed) {
              nextUsers = roleName === "SUPER_ADMIN" ? [roleSeed, ...nextUsers] : [...nextUsers, roleSeed];
              changed = true;
            }
          }
        }
        nextUsers = nextUsers.map((u) => {
          if (u.id === "usr-superadmin" && u.username !== "AADITHYAN M MENON") {
            changed = true;
            return { ...u, username: "AADITHYAN M MENON", name: "AADITHYAN M MENON (Super Admin)" };
          }
          return u;
        });
        if (changed) {
          localStorage.setItem("sma_users", JSON.stringify(nextUsers));
        }
      }
    } finally {
      this.isInitializing = false;
    }
  }

  static get<T>(key: string): T {
    this.init();
    const data = localStorage.getItem(this.storageKey(key));
    return data ? JSON.parse(data) : ([] as unknown as T);
  }

  static set(key: string, value: any) {
    localStorage.setItem(this.storageKey(key), JSON.stringify(value));
  }

  static log(userEmail: string, userName: string, action: string, entity: string, previousValue?: string, newValue?: string) {
    const logs = this.get<AuditLog[]>("auditLogs");
    const newLog: AuditLog = {
      id: `log-${Date.now()}`,
      userEmail,
      userName,
      action,
      entity,
      previousValue,
      newValue,
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      ipAddress: "127.0.0.1 (Local Session)"
    };
    this.set("auditLogs", [newLog, ...logs]);
  }

  static clearAllPreloadedData() {
    const defaultAdmins: User[] = [
      {
        id: "usr-md",
        username: "aadithyan",
        email: "aadithyan.menon@swanayamedia.com",
        name: "AADITHYAN M MENON",
        role: "MD",
        status: "ACTIVE",
        createdAt: new Date().toISOString().split('T')[0],
        isVerified: true
      },
      {
        id: "usr-principal",
        username: "principal",
        email: "principal@swanayamedia.com",
        name: "Academy Principal",
        role: "PRINCIPAL",
        avatarUrl: "https://api.dicebear.com/7.x/avataaars/svg?seed=Principal",
        status: "ACTIVE",
        createdAt: new Date().toISOString().split('T')[0],
        isVerified: true
      },
      {
        id: "usr-navven",
        username: "navven",
        email: "navven.admin@swanayamedia.com",
        name: "NAVVEN (Administrator)",
        role: "ADMIN",
        status: "ACTIVE",
        createdAt: new Date().toISOString().split('T')[0],
        isVerified: true
      },
      {
        id: "usr-reviewer",
        username: "reviewer",
        email: "reviewer@swanayamedia.com",
        name: "Academic Reviewer",
        role: "REVIEWER",
        status: "ACTIVE",
        createdAt: new Date().toISOString().split('T')[0],
        isVerified: true
      },
      {
        id: "usr-alumni",
        username: "alumni",
        email: "alumni@swanayamedia.com",
        name: "Alumni Graduate",
        role: "ALUMNI",
        status: "ACTIVE",
        createdAt: new Date().toISOString().split('T')[0],
        isVerified: true
      }
    ];

    localStorage.setItem("sma_courses", JSON.stringify([]));
    localStorage.setItem("sma_semesters", JSON.stringify([]));
    localStorage.setItem("sma_subjects", JSON.stringify([]));
    localStorage.setItem("sma_lessons", JSON.stringify([]));
    localStorage.setItem("sma_batches", JSON.stringify([]));
    localStorage.setItem("sma_users", JSON.stringify(defaultAdmins));
    localStorage.setItem("sma_instructors", JSON.stringify([]));
    localStorage.setItem("sma_students", JSON.stringify([]));
    localStorage.setItem("sma_classes", JSON.stringify([]));
    localStorage.setItem("sma_attendance", JSON.stringify([]));
    localStorage.setItem("sma_assignments", JSON.stringify([]));
    localStorage.setItem("sma_submissions", JSON.stringify([]));
    localStorage.setItem("sma_exams", JSON.stringify([]));
    localStorage.setItem("sma_results", JSON.stringify([]));
    localStorage.setItem("sma_projects", JSON.stringify([]));
    localStorage.setItem("sma_hackathons", JSON.stringify([]));
    localStorage.setItem("sma_hackathonRegistrations", JSON.stringify([]));
    localStorage.setItem("sma_certificates", JSON.stringify([]));
    localStorage.setItem("sma_feeStructures", JSON.stringify([]));
    localStorage.setItem("sma_invoices", JSON.stringify([]));
    localStorage.setItem("sma_condonationPolicies", JSON.stringify([]));
    localStorage.setItem("sma_fines", JSON.stringify([]));
    localStorage.setItem("sma_condonationRequests", JSON.stringify([]));
    localStorage.setItem("sma_feeDocuments", JSON.stringify([]));
    localStorage.setItem("sma_leads", JSON.stringify([]));
    localStorage.setItem("sma_applications", JSON.stringify([]));
    localStorage.setItem("sma_courseRegistrations", JSON.stringify([]));
    localStorage.setItem("sma_notifications", JSON.stringify([]));
    localStorage.setItem("sma_examAnnouncements", JSON.stringify([]));
    localStorage.setItem("sma_examSessions", JSON.stringify([]));
    localStorage.setItem("sma_examRegistrations", JSON.stringify([]));
    localStorage.setItem("sma_reviews", JSON.stringify([]));
    localStorage.setItem("sma_questionPapers", JSON.stringify([]));
    localStorage.setItem("sma_mcqExams", JSON.stringify([]));
    localStorage.setItem("sma_examSubmissions", JSON.stringify([]));
    
    const initialLog: AuditLog = {
      id: `log-${Date.now()}`,
      userEmail: "aadithyan.menon@swanayamedia.com",
      userName: "AADITHYAN M MENON (MD)",
      action: "DATA_CLEAR",
      entity: "Cleared preloaded content for fresh entry",
      timestamp: new Date().toISOString().replace('T', ' ').substring(0, 19),
      ipAddress: "127.0.0.1 (Local Session)"
    };
    localStorage.setItem("sma_auditLogs", JSON.stringify([initialLog]));
  }

  static restoreDefaultData() {
    const keys = {
      settings: INITIAL_SETTINGS,
      frontPageConfig: INITIAL_FRONT_PAGE_CONFIG,
      courses: INITIAL_COURSES,
      semesters: INITIAL_SEMESTERS,
      subjects: INITIAL_SUBJECTS,
      lessons: INITIAL_LESSONS,
      batches: INITIAL_BATCHES,
      users: INITIAL_USERS,
      instructors: INITIAL_INSTRUCTORS,
      students: INITIAL_STUDENTS,
      classes: INITIAL_CLASSES,
      attendance: INITIAL_ATTENDANCE,
      assignments: INITIAL_ASSIGNMENTS,
      submissions: INITIAL_SUBMISSIONS,
      exams: INITIAL_EXAMS,
      results: INITIAL_EXAM_RESULTS,
      projects: INITIAL_PROJECTS,
      hackathons: INITIAL_HACKATHONS,
      hackathonRegistrations: INITIAL_HACKATHON_REGISTRATIONS,
      certificates: INITIAL_CERTIFICATES,
      invoices: INITIAL_INVOICES,
      leads: INITIAL_LEADS,
      applications: INITIAL_APPLICATIONS,
      notifications: INITIAL_NOTIFICATIONS,
      auditLogs: INITIAL_AUDIT_LOGS,
      reviews: INITIAL_REVIEWS,
      questionPapers: INITIAL_QUESTION_PAPERS,
      mcqExams: INITIAL_MCQ_EXAMS,
      examSubmissions: INITIAL_EXAM_SUBMISSIONS
    };

    Object.entries(keys).forEach(([key, defaultValue]) => {
      localStorage.setItem(`sma_${key}`, JSON.stringify(defaultValue));
    });
    this.log("aadithyan.menon@swanayamedia.com", "AADITHYAN M MENON (MD)", "DATA_RESTORE", "Restored initial seed demo data");
  }
}
