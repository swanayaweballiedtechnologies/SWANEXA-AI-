/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type ErpEnvironment = 'PRODUCTION' | 'DEMO';

// =========================================================================
// MODULE 01: BONAFIDE & OFFICIAL REQUEST LETTERS
// =========================================================================

export type LetterCategory =
  | 'BONAFIDE'
  | 'STUDY_CERTIFICATE'
  | 'INTERNSHIP_PERMISSION'
  | 'OFFICIAL_REQUEST';

export type LetterWorkflowStatus =
  | 'SUBMITTED'
  | 'TUTOR_VERIFIED'
  | 'HOD_VERIFIED'
  | 'OFFICE_PROCESSED'
  | 'PRINCIPAL_APPROVED'
  | 'RETURNED'
  | 'REJECTED';

export interface LetterTemplate {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  code: string;
  title: string;
  category: LetterCategory;
  bodyTemplate: string;
  requiresTutorVerify: boolean;
  requiresHodVerify: boolean;
  requiresOfficeProcess: boolean;
  createdBy: string;
  updatedAt: string;
}

export interface LetterAuditStep {
  timestamp: string;
  actorName: string;
  actorRole: string;
  action: string;
  remarks?: string;
}

export interface CertificateRequest {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  requestNo: string;
  templateId?: string;
  category: LetterCategory;
  studentId: string;
  studentName: string;
  registerNumber: string;
  departmentName: string;
  courseName: string;
  semesterLabel: string;
  purpose: string;
  addressedTo?: string;
  customDetails?: string;
  workflowStatus: LetterWorkflowStatus;
  tutorRemark?: string;
  hodRemark?: string;
  officeRemark?: string;
  principalRemark?: string;
  digitalSignatureHash?: string;
  qrVerificationCode?: string;
  issuedAt?: string;
  createdAt: string;
  updatedAt: string;
  auditTrail: LetterAuditStep[];
}

// =========================================================================
// MODULE 02: EXAMINATION SEAT LOCATOR
// =========================================================================

export interface ExaminationCentre {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  code: string;
  name: string;
  campusAddress: string;
  chiefSuperintendent: string;
}

export interface ExaminationRoom {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  centreId: string;
  building: string;
  floorLabel: string;
  roomCode: string;
  rowsCount: number;
  colsCount: number;
  totalCapacity: number;
  invigilatorId?: string;
  invigilatorName?: string;
}

export interface SeatAllocation {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  examSessionId: string;
  examTitle: string;
  examDate: string;
  examSlot: string;
  roomId: string;
  seatNumber: string;
  rowIndex: number;
  colIndex: number;
  studentId: string;
  studentName: string;
  registerNumber: string;
  courseCode: string;
  hallTicketNo: string;
  attendanceStatus: 'PENDING' | 'PRESENT' | 'ABSENT' | 'MALPRACTICE';
  allocatedBy: string;
  allocatedAt: string;
}

export interface ExamSessionConfig {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  examSessionId: string;
  examTitle: string;
  courseCode: string;
  semesterLabel: string;
  subjectCode: string;
  subjectName: string;
  examDate: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  centreId: string;
  roomIds: string[];
  status: 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED';
  updatedAt: string;
}

// =========================================================================
// MODULE 03: SMART CAMPUS NAVIGATION, 2D/3D DIGITAL TWIN & QR WAYFINDING
// =========================================================================

export type CampusNodeType =
  | 'UNIVERSITY'
  | 'CAMPUS'
  | 'BLOCK'
  | 'BUILDING'
  | 'FLOOR'
  | 'DEPARTMENT'
  | 'CLASSROOM'
  | 'EXAM_HALL'
  | 'LAB'
  | 'OFFICE'
  | 'LIBRARY'
  | 'ENTRANCE'
  | 'ELEVATOR'
  | 'RAMP'
  | 'FACILITY';

export interface CampusEntity {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  name: string;
  code: string;
  city: string;
  address: string;
  qrCodeSlug: string;
}

export interface CampusBuildingEntity {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  campusId: string;
  blockName: string;
  name: string;
  code: string;
  floorsCount: number;
  gridX: number;
  gridZ: number;
  widthUnits: number;
  depthUnits: number;
  accentColor: string;
  accessibleEntranceNodeId?: string;
  gltfModelUrl?: string;
  walkthroughVideoUrl?: string;
  mapBlueprintUrl?: string;
  description: string;
}

export interface CampusFloorEntity {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  buildingId: string;
  levelNumber: number;
  floorLabel: string;
  blueprintImageUrl?: string;
  widthUnits: number;
  depthUnits: number;
  elevationMeters: number;
}

export interface CampusLocationNode {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  campusId: string;
  buildingId: string;
  floorId: string;
  parentDepartmentName?: string;
  roomCode: string;
  name: string;
  nodeType: CampusNodeType;
  examRoomId?: string;
  x: number;
  y: number;
  levelNumber: number;
  capacity: number;
  accessible: boolean;
  currentOccupancy: number;
  occupancyStatus: 'AVAILABLE' | 'OCCUPIED' | 'EXAM_IN_PROGRESS' | 'RESERVED' | 'MAINTENANCE';
  description?: string;
  qrCodeSlug: string;
}

export interface CampusNavEdge {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  fromNodeId: string;
  toNodeId: string;
  distanceMeters: number;
  indoor: boolean;
  accessible: boolean;
  floorTransition: 'SAME_FLOOR' | 'STAIRS' | 'ELEVATOR' | 'RAMP' | 'OUTDOOR_WALKWAY';
  stepInstruction: string;
}

export interface CampusMediaAsset {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  assetType: 'MAP_2D' | 'MODEL_3D' | 'WALKTHROUGH_VIDEO';
  title: string;
  buildingId?: string;
  floorId?: string;
  urlOrDataUrl: string;
  fileName?: string;
  uploadedBy: string;
  createdAt: string;
}

export interface QrNavigationPoint {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  nodeId: string;
  label: string;
  targetType: CampusNodeType;
  qrSlug: string;
  deepLinkPath: string;
  scanCount: number;
  createdAt: string;
}

export interface CampusRouteStep {
  fromNodeId: string;
  toNodeId: string;
  fromLabel: string;
  toLabel: string;
  distanceMeters: number;
  indoor: boolean;
  accessible: boolean;
  floorTransition: CampusNavEdge['floorTransition'];
  instruction: string;
}

export interface CampusRouteSolution {
  fromNodeId: string;
  toNodeId: string;
  accessibleOnly: boolean;
  totalDistanceMeters: number;
  estimatedWalkMinutes: number;
  pathNodeIds: string[];
  pathNodes: CampusLocationNode[];
  steps: CampusRouteStep[];
}

// =========================================================================
// MODULE 04: SEMESTER & ACADEMIC PLANNER
// =========================================================================

export interface AcademicYearRecord {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  label: string;
  startDate: string;
  endDate: string;
  status: 'UPCOMING' | 'ACTIVE' | 'COMPLETED';
}

export interface SemesterPlan {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  academicYearId: string;
  title: string;
  departmentName: string;
  semesterNumber: number;
  commencementDate: string;
  instructionEndDate: string;
  examStartDate: string;
  examEndDate: string;
  workingDaysTarget: number;
  progressPercentage: number;
  approvalStatus: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'RETURNED';
  approvedBy?: string;
  createdAt: string;
}

export type AcademicCalendarEventType =
  | 'HOLIDAY'
  | 'EXAM'
  | 'ASSIGNMENT_DEADLINE'
  | 'PROJECT_SUBMISSION'
  | 'INTERNSHIP'
  | 'MILESTONE'
  | 'COMMENCEMENT';

export interface AcademicCalendarEvent {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  semesterPlanId: string;
  title: string;
  eventType: AcademicCalendarEventType;
  startDate: string;
  endDate: string;
  departmentName: string;
  description: string;
  completed: boolean;
}

// =========================================================================
// MODULE 05 & 06: EVENTS & ACTIVITIES + VENUE & RESOURCE BOOKING
// =========================================================================

export type VenueResourceType =
  | 'AUDITORIUM'
  | 'SEMINAR_HALL'
  | 'CLASSROOM'
  | 'LABORATORY'
  | 'EQUIPMENT';

export interface VenueResource {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  code: string;
  name: string;
  resourceType: VenueResourceType;
  building: string;
  capacity: number;
  amenities: string;
  status: 'AVAILABLE' | 'MAINTENANCE';
}

export interface VenueBooking {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  resourceId: string;
  resourceName: string;
  purpose: string;
  departmentName: string;
  bookingDate: string;
  startTime: string;
  endTime: string;
  requestedBy: string;
  requestedByRole: string;
  approvalStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
  approvedBy?: string;
  remarks?: string;
  createdAt: string;
}

export type InstitutionalEventCategory =
  | 'CULTURAL'
  | 'WORKSHOP'
  | 'SEMINAR'
  | 'GUEST_LECTURE'
  | 'INDUSTRIAL_VISIT'
  | 'LLL_EVENT'
  | 'SPORTS'
  | 'COMPETITION'
  | 'ASSOCIATION';

export interface EventExpenseItem {
  id: string;
  title: string;
  amount: number;
  recordedAt: string;
}

export interface InstitutionalEvent {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  title: string;
  category: InstitutionalEventCategory;
  departmentName: string;
  coordinatorName: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  venueId?: string;
  venueName: string;
  industryPartner?: string;
  destinationCity?: string;
  itineraryNotes?: string;
  safetyCleared?: boolean;
  lllCredits?: number;
  budgetAllocated: number;
  expenses: EventExpenseItem[];
  maxParticipants: number;
  approvalStatus: 'PENDING_PRINCIPAL' | 'APPROVED' | 'COMPLETED' | 'REJECTED';
  approvedBy?: string;
  summaryReport?: string;
  galleryCaption?: string;
  createdAt: string;
}

export interface EventRegistration {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  eventId: string;
  participantId: string;
  participantName: string;
  registerNumber: string;
  departmentName: string;
  guardianConsent?: boolean;
  attended: boolean;
  certificateIssued: boolean;
  certificateCode?: string;
  registeredAt: string;
}

export interface DepartmentEventAnnouncement {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  title: string;
  departmentName: string;
  targetAudience: string;
  eventType: 'DEPARTMENT_MEET' | 'SEMINAR' | 'INDUSTRIAL_VISIT' | 'LLL_SESSION' | 'EXAM_BRIEFING' | 'CLUB_ACTIVITY';
  eventDate: string;
  venue: string;
  summary: string;
  priority: 'NORMAL' | 'HIGH' | 'URGENT';
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'PUBLISHED' | 'ARCHIVED';
  createdBy: string;
  approvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

// =========================================================================
// MODULE 08 & 09: COURSE CREATOR & ONLINE SYLLABUS CREATOR
// =========================================================================

export interface CourseBlueprintSubject {
  id: string;
  code: string;
  title: string;
  semesterNumber: number;
  credits: number;
  teachingHours: number;
  facultyName: string;
}

export interface CourseBlueprint {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  code: string;
  title: string;
  departmentName: string;
  durationLabel: string;
  totalSemesters: number;
  totalCredits: number;
  courseDirectorName: string;
  tutorName: string;
  facultyNames: string[];
  enrolledStudentIds: string[];
  description: string;
  subjects: CourseBlueprintSubject[];
  approvalStatus: 'DRAFT' | 'HOD_PENDING' | 'PRINCIPAL_PENDING' | 'PUBLISHED' | 'ARCHIVED' | 'RETURNED';
  publishedToStudents: boolean;
  approvalNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SyllabusUnit {
  id: string;
  unitNumber: number;
  title: string;
  hours: number;
  topics: string[];
  subtopics: string[];
  learningObjectives: string[];
}

export interface CourseOutcomeSpec {
  code: string; // e.g., CO1
  statement: string;
  poMapping: Record<string, 1 | 2 | 3>; // e.g., { PO1: 3, PO2: 2 }
}

export interface SyllabusDocument {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  courseBlueprintId: string;
  courseTitle: string;
  semesterNumber: number;
  subjectCode: string;
  subjectTitle: string;
  credits: number;
  theoryHours: number;
  practicalHours: number;
  programmeOutcomes: string[];
  courseOutcomes: CourseOutcomeSpec[];
  units: SyllabusUnit[];
  readingReferences: string[];
  examPattern: {
    internalMarks: number;
    externalMarks: number;
    practicalMarks: number;
    durationHours: number;
    passCriteria: string;
  };
  versionNumber: number;
  approvalStatus: 'DRAFT' | 'HOD_APPROVED' | 'PUBLISHED' | 'RETURNED';
  authoredBy: string;
  approvedBy?: string;
  updatedAt: string;
}

// =========================================================================
// MODULE 10 & RESULTS ENGINE: MARKS, GRADING, SGPA/CGPA & REVALUATION
// =========================================================================

export interface GradeBandRule {
  grade: string;
  minPercentage: number;
  gradePoint: number;
  description: string;
}

export interface GradingScaleConfig {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  programmeName: string;
  passingPercentage: number;
  internalWeightage: number;
  externalWeightage: number;
  bands: GradeBandRule[];
  updatedBy: string;
  updatedAt: string;
}

export interface MarksAuditEntry {
  timestamp: string;
  actorName: string;
  actorRole: string;
  action: string;
  previousTotal?: number;
  newTotal?: number;
  note?: string;
}

export interface MarksEntry {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  examType: 'SEMESTER_REGULAR' | 'INTERNAL_ASSESSMENT' | 'PRACTICAL_PROJECT' | 'SUPPLEMENTARY';
  semesterNumber: number;
  courseCode: string;
  subjectCode: string;
  subjectName: string;
  credits: number;
  studentId: string;
  studentName: string;
  registerNumber: string;
  departmentName: string;
  internalMarks: number;
  assignmentMarks: number;
  seminarMarks: number;
  practicalMarks: number;
  externalMarks: number;
  maxMarks: number;
  minPassMarks: number;
  totalObtained: number;
  percentage: number;
  letterGrade: string;
  gradePoints: number;
  passStatus: 'PASS' | 'ARREAR';
  workflowStatus: 'DRAFT' | 'SUBMITTED_TO_HOD' | 'RETURNED_FOR_CORRECTION' | 'CONTROLLER_LOCKED' | 'PUBLISHED';
  isLocked: boolean;
  versionNo: number;
  facultyName: string;
  remarks?: string;
  updatedAt: string;
  auditHistory: MarksAuditEntry[];
}

export interface RevaluationRequest {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  marksEntryId: string;
  studentId: string;
  studentName: string;
  registerNumber: string;
  subjectCode: string;
  subjectName: string;
  requestType: 'REVALUATION' | 'RETOTALING' | 'PHOTOCOPY';
  previousMarks: number;
  revisedMarks?: number;
  reason: string;
  status: 'REQUESTED' | 'UNDER_REVIEW' | 'REVISED' | 'NO_CHANGE' | 'REJECTED';
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
}

// =========================================================================
// ECOSYSTEM HUB: EMPLOYERS, RESEARCH HUB & DIGITAL CAMPUS TWIN
// =========================================================================

export interface EmployerPosting {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  companyName: string;
  roleTitle: string;
  packageCtc: string;
  eligibleDepartments: string[];
  minCgpa: number;
  driveDate: string;
  status: 'OPEN' | 'SHORTLISTING' | 'CLOSED';
  applicantIds: string[];
}

export interface ResearchProjectRecord {
  id: string;
  institutionId: string;
  environment: ErpEnvironment;
  title: string;
  departmentName: string;
  leadInvestigator: string;
  fundingAgency: string;
  grantAmount: number;
  patentStatus: string;
  stage: 'PROPOSED' | 'ACTIVE_LAB' | 'PEER_REVIEW' | 'PUBLISHED';
}

export interface DigitalTwinZone {
  id: string;
  code: string;
  name: string;
  building: string;
  occupancyCurrent: number;
  occupancyMax: number;
  powerKw: number;
  status: 'ACTIVE' | 'STANDBY' | 'EXAM_MODE';
}

// =========================================================================
// SYSTEM OPTIMISATION & INTELLIGENCE CENTRE
// =========================================================================

export interface SystemErrorEvent {
  id: string;
  timestamp: string;
  severity: 'INFO' | 'WARN' | 'ERROR';
  source: string;
  endpoint?: string;
  message: string;
  institutionId?: string;
}

export interface DatabaseIntegrityCheck {
  checkName: string;
  status: 'PASS' | 'WARN' | 'FAIL';
  details: string;
  affectedCount: number;
}

export interface SystemDiagnosticsReport {
  generatedAt: string;
  uptimeSeconds: number;
  nodeVersion: string;
  memoryRssMb: number;
  heapUsedMb: number;
  totalApiRequests: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  errorCount24h: number;
  slowEndpoints: { path: string; avgMs: number; calls: number }[];
  dataStores: { name: string; sizeKb: number; recordCount: number; status: 'HEALTHY' | 'MISSING' }[];
  integrityChecks: DatabaseIntegrityCheck[];
  recommendations: { id: string; priority: 'HIGH' | 'MEDIUM' | 'LOW'; title: string; action: string }[];
  recentErrors: SystemErrorEvent[];
}

// =========================================================================
// AGGREGATED WORKSPACE PAYLOAD
// =========================================================================

export interface ErpModulesWorkspacePayload {
  institutionId: string;
  environment: ErpEnvironment;
  letterTemplates: LetterTemplate[];
  certificateRequests: CertificateRequest[];
  examCentres: ExaminationCentre[];
  examRooms: ExaminationRoom[];
  seatAllocations: SeatAllocation[];
  academicYears: AcademicYearRecord[];
  semesterPlans: SemesterPlan[];
  calendarEvents: AcademicCalendarEvent[];
  venueResources: VenueResource[];
  venueBookings: VenueBooking[];
  institutionalEvents: InstitutionalEvent[];
  eventRegistrations: EventRegistration[];
  departmentAnnouncements: DepartmentEventAnnouncement[];
  courseBlueprints: CourseBlueprint[];
  syllabusDocuments: SyllabusDocument[];
  gradingScales: GradingScaleConfig[];
  marksEntries: MarksEntry[];
  revaluationRequests: RevaluationRequest[];
  employerPostings: EmployerPosting[];
  researchProjects: ResearchProjectRecord[];
  campusTwinZones: DigitalTwinZone[];
  examSessions: ExamSessionConfig[];
  campuses: CampusEntity[];
  campusBuildings: CampusBuildingEntity[];
  campusFloors: CampusFloorEntity[];
  campusNodes: CampusLocationNode[];
  campusEdges: CampusNavEdge[];
  campusMediaAssets: CampusMediaAsset[];
  qrNavPoints: QrNavigationPoint[];
}
