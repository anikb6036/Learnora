/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type UserRole = 'admin' | 'sub-admin' | 'instructor' | 'student';
export type PaymentMode = 'one-shot' | 'monthly';
export type CourseLevel = 'beginner' | 'intermediate' | 'advanced';

export interface VoiceNote {
  id: string;
  title: string;
  transcript: string;
  timestamp: string;
  tag?: 'General' | 'Review' | 'Exam Prep' | 'Questions';
}

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string;
  phone?: string;
  joinedDate: string;
  universalId?: string; // 6-digit universal student ID
  specialization?: string; // For instructors
  assignedInstructorId?: string; // For students
  username?: string; // Optional username for credentials login
  password?: string; // Optional password for credentials login
  fatherName?: string;
  fatherPhone?: string;
  address?: string;
  lastQualification?: string;
  gender?: string;
  dob?: string;
  batch?: string; // Added student batch
  course?: string; // Added student course
  currentMonth?: number; // Added current active study month
  paymentStatus?: 'pending' | 'paid'; // Razorpay payment state
  paymentId?: string; // Razorpay transaction ref ID
  paymentDate?: string; // Razorpay payment date
  paidAmount?: number; // Razorpay paid amount in INR
  admissionFeePaid?: boolean; // Whether one-time admission fee has been settled
  admissionFeePaidAmount?: number; // Amount paid for admission fee in INR
  admissionFeePaidDate?: string; // YYYY-MM-DD when admission fee was paid
  admissionFeePaymentId?: string; // Transaction ref for admission fee
  nextPaymentDueDate?: string; // YYYY-MM-DD when next monthly payout is due
  paidMonths?: number[]; // Paid cycle numbers for monthly subscription courses
  monthlyPaymentHistory?: {
    id: string;
    monthNumber: number;
    amount: number;
    date: string;
    paymentId: string;
    nextDueDate?: string;
  }[];
  voiceNotes?: VoiceNote[]; // Voice notes transcribed by Web Speech API
  canPublishCourses?: boolean; // Permission for instructors to publish/push courses & exams
  completedCourses?: string[]; // Completed prerequisite/previous courses
  prerequisiteVerified?: boolean; // Whether course prerequisites were verified
}

export interface RegistrationRequest {
  id: string;
  name: string;
  email: string;
  phone?: string;
  assignedInstructorId?: string;
  status: 'pending' | 'approved' | 'rejected';
  submittedDate: string;
  username: string; // Auto-generated username
  password: string; // Auto-generated password
  fatherName?: string;
  fatherPhone?: string;
  address?: string;
  lastQualification?: string;
  gender?: string;
  dob?: string;
  avatarUrl?: string;
  batch?: string; // Added student batch
  course?: string; // Added student course
  interviewDate?: string;
  interviewTime?: string;
  interviewStatus?: 'not_scheduled' | 'scheduled' | 'completed' | 'cancelled';
  interviewNotes?: string;
  examScore?: number;
  examPassed?: boolean;
  requiresAdmissionExam?: boolean;
  completedCourses?: string[];
  prerequisiteVerified?: boolean;
}

export interface SimulatedEmail {
  id: string;
  to: string;
  from: string;
  subject: string;
  body: string;
  timestamp: string;
}


export interface ClassNoteAttachment {
  id: string;
  title: string;
  url?: string;
  fileDataUrl?: string;
  fileName?: string;
  fileMimeType?: string;
  fileSize?: number;
}

export interface ClassSchedule {
  id: string;
  title: string;
  subject: string;
  instructorId: string;
  instructorName: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  duration: number; // in minutes
  maxStudents: number;
  enrolledStudentIds: string[];
  location: string; // e.g. "Room 101", "Online - Zoom"
  status: 'scheduled' | 'completed' | 'cancelled';
  batch?: string; // Optional target batch (e.g. Batch A, Batch B, or All)
  course?: string; // Optional target course (e.g. Web Development, or All)
  meetingType?: 'own_classroom' | 'google_meet' | 'external_link';
  meetingLink?: string;
  meetSpaceName?: string;
  meetCode?: string;
  classNotes?: string;
  classNotesUpdatedAt?: string;
  classNotesUpdatedBy?: string;
  classNotesAttachments?: ClassNoteAttachment[];
  createdById?: string;
  createdAt?: string;
  assignedAt?: string;
}

export interface ProgressRecord {
  id: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  instructorId: string;
  instructorName: string;
  evaluationDate: string; // YYYY-MM-DD
  subject: string;
  score: number; // Percentage e.g. 85
  attendanceStatus: 'present' | 'absent' | 'excused';
  feedback: string;
  academicPerformance: 'excellent' | 'good' | 'average' | 'needs-improvement';
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  timestamp: string; // ISO String
  read: boolean;
  type: 'general' | 'reminder' | 'grade' | 'enrollment';
  channel: 'push' | 'email' | 'system';
}

export interface BackupHistory {
  id: string;
  timestamp: string;
  fileName: string;
  fileSize: string;
  recordCount: {
    students: number;
    instructors: number;
    classes: number;
    progress: number;
  };
  status: 'success' | 'failed';
}

export interface StudentBatch {
  id: string;
  name: string;
  description?: string;
  createdDate: string;
  status?: 'ongoing' | 'completed' | 'upcoming';
}

export interface AdmissionExamQuestion {
  id: string;
  question: string;
  options: [string, string, string, string];
  correctOptionIndex: number; // 0 = A, 1 = B, 2 = C, 3 = D
}

export interface AdmissionExamConfig {
  examTitle?: string;
  passingScore?: number; // Default 25 (%)
  durationMinutes?: number; // Default 20
  readingPassage?: string; // Optional passage displayed above questions
  includeSpeakingSection?: boolean; // Optional spoken reading assessment
  speakingPrompt?: string;
  questions: AdmissionExamQuestion[];
}

export interface Course {
  id: string;
  name: string;
  code: string;
  batchNumber?: string;
  description?: string;
  durationWeeks?: string;
  createdDate: string;
  status?: 'completed' | 'ongoing' | 'upcoming';
  publishDate?: string;
  admissionLastDate?: string;
  durationMonths?: number;
  durationUnit?: 'months' | 'weeks';
  fee?: number; // Course enrollment fee in INR (or monthly fee when paymentMode === 'monthly')
  admissionFeeEnabled?: boolean; // true = paid separate admission fee, false/undefined = free admission
  admissionFee?: number; // One-time admission fee charged at enrollment when admissionFeeEnabled is true
  paymentMode?: PaymentMode; // 'one-shot' single-time payment or 'monthly' recurring subscription
  imageUrl?: string; // Optional cover image URL or Base64 string
  roadmap?: {
    month: number;
    title: string;
    description: string;
  }[];
  trialDays?: number; // Optional course trial period in days
  requiresAdmissionExam?: boolean; // true = requires exam (default), false = no admission exam needed
  admissionExam?: AdmissionExamConfig; // Course-specific admission exam questions & settings
  assignedInstructorIds?: string[]; // Instructors assigned to teach/manage this course batch
  createdByInstructorId?: string; // Instructor who originally created/published this course batch
  level?: CourseLevel; // Beginner, Intermediate, or Advanced
  prerequisiteCourses?: string[]; // Required prerequisite course names/codes for enrollment
  prerequisiteQualification?: string; // Minimum academic qualification required
  prerequisiteNotes?: string; // Additional prerequisite guidance for applicants
}

export interface MasterCourse {
  id: string;
  name: string;
  fee?: number;
  admissionFeeEnabled?: boolean; // Default admission fee toggle (free vs paid) for batches from this blueprint
  admissionFee?: number; // Default one-time admission fee in INR
  paymentMode?: PaymentMode; // Default payment mode for batches published from this blueprint
  durationMonths?: number;
  durationUnit?: 'months' | 'weeks';
  description?: string;
  imageUrl?: string; // Optional template cover image
  roadmap?: {
    month: number;
    title: string;
    description: string;
  }[];
  createdDate: string;
  trialDays?: number; // Optional course trial period in days
  requiresAdmissionExam?: boolean; // Default admission exam requirement for this curriculum
  admissionExam?: AdmissionExamConfig; // Default admission exam template for this curriculum
  assignedInstructorIds?: string[]; // Instructors assigned to use/manage this curriculum template
  createdByInstructorId?: string; // Instructor who originally created this curriculum template
  level?: CourseLevel; // Default difficulty level for batches created from this curriculum
  prerequisiteCourses?: string[]; // Default prerequisite courses
  prerequisiteQualification?: string; // Default minimum academic qualification
  prerequisiteNotes?: string; // Default prerequisite guidance
}

export interface StudentSubmission {
  id: string;
  studentId: string;
  studentName: string;
  studentEmail?: string;
  studentUsername?: string;
  studentUniversalId?: string;
  submittedDate: string;
  answerText?: string;
  fileUrn?: string; // Optional file name or shared link (e.g. Google Drive / GitHub)
  fileDataUrl?: string; // Optional base64 Data URL for directly uploaded files
  fileMimeType?: string;
  fileSize?: number;
  score?: number; // Graded score
  feedback?: string; // Instructor feedback
  status: 'pending' | 'graded';
  
  // Proctoring logs for this submission
  proctoringLogs?: {
    id: string;
    timestamp: string;
    type: 'tab-switch' | 'face-missing' | 'multiple-faces' | 'gaze-away' | 'voice-detected';
    message: string;
    snapshotUrl?: string;
  }[];
  recordedVideoUrl?: string;
}

export interface StudentAssignment {
  id: string;
  title: string;
  description: string;
  classId?: string; // Links to the class schedule
  className?: string; // Associated class title
  course: string; // Associated course name
  batch: string; // Associated batch name
  instructorId: string;
  instructorName: string;
  dueDate: string; // YYYY-MM-DD
  maxPoints: number;
  status: 'published' | 'closed';
  createdDate: string;
  submissions: StudentSubmission[];
  month?: string; // Associated month, e.g. "Month 1"
  syllabus?: string; // Syllabus / Topic
  week?: string; // Target Week
  day?: string;  // Target Day
  
  // Custom type configurations
  questionType?: 'dsa' | 'instruction';
  dsaQuestion?: string;
  dsaConstraints?: string;
  dsaTestCases?: string;
  dsaTemplateCode?: string;

  // Proctoring Settings
  requireCamera?: boolean;
  requireMic?: boolean;
  requireScreenShare?: boolean;
  requireRecording?: boolean;
  isProctored?: boolean;
  proctoringLogs?: {
    id: string;
    timestamp: string;
    type: 'tab-switch' | 'face-missing' | 'multiple-faces' | 'gaze-away' | 'voice-detected';
    message: string;
    snapshotUrl?: string;
  }[];
  recordedVideoUrl?: string;
}

export interface AssignmentBankItem {
  id: string;
  title: string;
  description: string;
  course: string;
  batch: string;
  month: string; // Course Month
  syllabus: string; // Syllabus Topic
  maxPoints: number;
  createdDate: string;
  week?: string; // Target Week
  day?: string;  // Target Day

  // Custom type configurations
  questionType?: 'dsa' | 'instruction';
  dsaQuestion?: string;
  dsaConstraints?: string;
  dsaTestCases?: string;
  dsaTemplateCode?: string;

  // Proctoring Settings
  requireCamera?: boolean;
  requireMic?: boolean;
  requireScreenShare?: boolean;
  requireRecording?: boolean;
  isProctored?: boolean;
}

export interface StudentEvolution {
  id: string;
  studentId: string;
  studentName: string;
  course: string;
  month: number; // Month 1, Month 2, etc. (corresponds to active month)
  evolution1?: number; // Score for Evolution 1
  evolution2?: number; // Score for Evolution 2
  evolution3?: number; // Score for Evolution 3
  evolution4?: number; // Score for Evolution 4
  feedback1?: string;  // Feedback for Evolution 1
  feedback2?: string;  // Feedback for Evolution 2
  feedback3?: string;  // Feedback for Evolution 3
  feedback4?: string;  // Feedback for Evolution 4
  overallScore?: number; // Calculated percentage (passing mark >= 80%)
  promoted: boolean; // Automatic promotion trigger state
  promotedDate?: string;
  lastUpdated: string;
  status?: 'active' | 'draft';
  
  // Continuous Evolution Exam Metadata
  examDate?: string;
  examTime?: string;
  examDuration?: string;
  
  // Custom deployed week metadata
  title1?: string;
  desc1?: string;
  title2?: string;
  desc2?: string;
  title3?: string;
  desc3?: string;
  title4?: string;
  desc4?: string;
  batch?: string; // Target batch deployed to

  // Week-by-week type metadata
  week1Type?: 'dsa' | 'instruction';
  week1Question?: string;
  week1Constraints?: string;
  week1TestCases?: string;
  week1TemplateCode?: string;

  week2Type?: 'dsa' | 'instruction';
  week2Question?: string;
  week2Constraints?: string;
  week2TestCases?: string;
  week2TemplateCode?: string;

  week3Type?: 'dsa' | 'instruction';
  week3Question?: string;
  week3Constraints?: string;
  week3TestCases?: string;
  week3TemplateCode?: string;

  week4Type?: 'dsa' | 'instruction';
  week4Question?: string;
  week4Constraints?: string;
  week4TestCases?: string;
  week4TemplateCode?: string;

  // Student submissions for evaluations
  week1Submission?: string;
  week1SubmissionDate?: string;
  week2Submission?: string;
  week2SubmissionDate?: string;
  week3Submission?: string;
  week3SubmissionDate?: string;
  week4Submission?: string;
  week4SubmissionDate?: string;

  // Proctoring Settings
  requireCamera?: boolean;
  requireMic?: boolean;
  requireScreenShare?: boolean;
  requireRecording?: boolean;
  isProctored?: boolean;
  proctoringLogs?: {
    id: string;
    timestamp: string;
    type: 'tab-switch' | 'face-missing' | 'multiple-faces' | 'gaze-away' | 'voice-detected';
    message: string;
    snapshotUrl?: string;
  }[];
  recordedVideoUrl?: string;
}

export interface EvolutionBankItem {
  id: string;
  course: string;
  month: number;
  title: string;
  description: string;
  week1Title: string;
  week1Desc: string;
  week2Title: string;
  week2Desc: string;
  week3Title: string;
  week3Desc: string;
  week4Title: string;
  week4Desc: string;
  createdDate: string;

  // Blueprints type metadata
  week1Type?: 'dsa' | 'instruction';
  week1Question?: string;
  week1Constraints?: string;
  week1TestCases?: string;
  week1TemplateCode?: string;

  week2Type?: 'dsa' | 'instruction';
  week2Question?: string;
  week2Constraints?: string;
  week2TestCases?: string;
  week2TemplateCode?: string;

  week3Type?: 'dsa' | 'instruction';
  week3Question?: string;
  week3Constraints?: string;
  week3TestCases?: string;
  week3TemplateCode?: string;

  week4Type?: 'dsa' | 'instruction';
  week4Question?: string;
  week4Constraints?: string;
  week4TestCases?: string;
  week4TemplateCode?: string;

  // Proctoring Settings
  requireCamera?: boolean;
  requireMic?: boolean;
  requireScreenShare?: boolean;
  requireRecording?: boolean;
  isProctored?: boolean;
}

export type CertificateTemplateStyle =
  | 'classic-ivory'
  | 'academic-navy'
  | 'obsidian-gold'
  | 'royal-ribbon';

export interface CourseCertificate {
  id: string;
  certificateNumber: string;
  studentId: string;
  studentName: string;
  studentEmail?: string;
  studentUniversalId?: string;
  courseName: string;
  courseCode?: string;
  batchName?: string;
  durationLabel?: string;
  instructorName: string;
  directorName?: string;
  completionDate: string; // YYYY-MM-DD
  finalScore?: number;
  gradeLabel?: string;
  templateStyle?: CertificateTemplateStyle;
  completionSource: 'evolutions' | 'course-status' | 'manual';
  revoked?: boolean;
  issuedAt: string;
  issuedById?: string;
  issuedByName?: string;
}

export interface PublicCertificateRecord {
  certificateNumber: string;
  studentName: string;
  courseName: string;
  courseCode?: string;
  batchName?: string;
  durationLabel?: string;
  instructorName: string;
  directorName?: string;
  completionDate: string; // YYYY-MM-DD
  templateStyle?: CertificateTemplateStyle;
  revoked: boolean;
  issuedAt: string;
  issuedByName?: string;
}

export type CertificateVerifyStatus = 'verified' | 'revoked' | 'not_found';
export type CertificateVerifyMethod = 'manual' | 'qr' | 'link';

export interface CertificateVerifyLogEntry {
  id: string;
  certificateNumber: string;
  studentName?: string;
  courseName?: string;
  status: CertificateVerifyStatus;
  method: CertificateVerifyMethod;
  verifiedAt: string;
  verifierLabel: string;
}

export interface WhatsAppReminderConfig {
  enabled: boolean;
  leadMinutes: number;
  includeMeetingLink: boolean;
  defaultCountryCode: string;
  messageTemplate: string;
  updatedAt?: string;
}

export interface WhatsAppDeliveryLog {
  id: string;
  classId: string;
  classTitle: string;
  studentId?: string;
  studentName: string;
  phone: string;
  status: 'sent' | 'failed' | 'skipped';
  mode: 'manual' | 'automated' | 'test';
  twilioSid?: string;
  error?: string;
  sentAt: string;
}

