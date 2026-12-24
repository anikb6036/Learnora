import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  Lock,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CertificateTemplateStyle,
  CertificateVerifyLogEntry,
  ClassSchedule,
  Course,
  CourseCertificate,
  MasterCourse,
  ProgressRecord,
  StudentAssignment,
  StudentEvolution,
  UserAccount,
} from '../types';
import {
  buildCertificateNumber,
  computeGradeLabel,
  computeStudentCourseScore,
  evaluateStudentCourseCertificates,
  findMatchingCourseRecord,
  formatCertificateDate,
  getTodayIsoDate,
  resolveCourseDurationLabel,
  resolveDirectorName,
  resolveInstructorForStudentCourse,
} from '../utils/certificateUtils';
import {
  buildVerifyUrl,
  CERTIFICATE_PALETTES,
  downloadCertificatePdf,
  downloadCertificatePng,
  isPortraitCertificateStyle,
  printCertificate,
  renderCertificateToCanvas,
} from '../utils/certificateRenderer';
import {
  fetchCertificateVerifyLogs,
  syncPublicCertificateRecord,
} from '../utils/certificateVerifySync';
import { exportToCSV } from '../utils';
import { auth, db } from '../firebase';
import { collection, deleteDoc, doc, getDocs, setDoc } from 'firebase/firestore';
import { MODAL_BACKDROP_MOTION, MODAL_SPRING_MOTION } from '../utils/modalMotion';

interface CertificateGeneratorProps {
  currentUser: UserAccount;
  users: UserAccount[];
  students: UserAccount[];
  courses: Course[];
  masterCourses?: MasterCourse[];
  schedules: ClassSchedule[];
  progressRecords: ProgressRecord[];
  assignments: StudentAssignment[];
  studentEvolutions: StudentEvolution[];
  certificates: CourseCertificate[];
  onSaveCertificates: React.Dispatch<React.SetStateAction<CourseCertificate[]>>;
  onUpdateUsers?: React.Dispatch<React.SetStateAction<UserAccount[]>>;
  onSendEmail?: (to: string, subject: string, body: string, fromOverride?: string) => void;
  initialVerifyCode?: string | null;
  onClearVerifyCode?: () => void;
}

const CertificateCanvasPreview: React.FC<{
  certificate: CourseCertificate;
  templateStyle: CertificateTemplateStyle;
  compactCard?: boolean;
}> = ({ certificate, templateStyle, compactCard = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rendering, setRendering] = useState(true);
  const isPortrait = isPortraitCertificateStyle(templateStyle);

  useEffect(() => {
    let cancelled = false;
    const draw = async () => {
      if (!canvasRef.current) return;
      setRendering(true);
      await renderCertificateToCanvas(canvasRef.current, certificate, templateStyle);
      if (!cancelled) {
        setRendering(false);
      }
    };
    draw();
    return () => {
      cancelled = true;
    };
  }, [certificate, templateStyle]);

  const frameClass = isPortrait
    ? compactCard
      ? 'aspect-[1/1.414] h-[340px] w-auto mx-auto'
      : 'aspect-[1/1.414] max-h-[64vh] w-auto mx-auto'
    : 'aspect-[1.414/1] w-full';

  return (
    <div
      className={`relative ${frameClass} rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-100/50 dark:bg-white/[0.02]`}
    >
      <canvas
        ref={canvasRef}
        className="w-full h-full block object-contain"
        aria-label={`Certificate preview for ${certificate.studentName} - ${certificate.courseName}`}
      />
      {rendering && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/60 dark:bg-black/50 backdrop-blur-[1px] text-xs font-medium text-slate-600 dark:text-zinc-300">
          Rendering certificate...
        </div>
      )}
    </div>
  );
};

export const CertificateGenerator: React.FC<CertificateGeneratorProps> = ({
  currentUser,
  users,
  students,
  courses,
  masterCourses = [],
  schedules,
  progressRecords,
  assignments,
  studentEvolutions,
  certificates,
  onSaveCertificates,
  onUpdateUsers,
  onSendEmail,
  initialVerifyCode,
  onClearVerifyCode,
}) => {
  const isStaff = ['admin', 'sub-admin', 'instructor'].includes(currentUser.role);
  const isAdmin = ['admin', 'sub-admin'].includes(currentUser.role);

  const [previewCert, setPreviewCert] = useState<CourseCertificate | null>(null);
  const [previewStyle, setPreviewStyle] = useState<CertificateTemplateStyle>('classic-ivory');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Verification lookup state
  const [showVerifier, setShowVerifier] = useState<boolean>(Boolean(initialVerifyCode));
  const [verifyQuery, setVerifyQuery] = useState<string>(initialVerifyCode || '');

  // Admin verification history log state
  const [showVerifyLogs, setShowVerifyLogs] = useState<boolean>(false);
  const [verifyLogs, setVerifyLogs] = useState<CertificateVerifyLogEntry[]>([]);
  const [verifyLogsLoading, setVerifyLogsLoading] = useState<boolean>(false);
  const [verifyLogsSearch, setVerifyLogsSearch] = useState<string>('');
  const syncedCertSignaturesRef = useRef<Set<string>>(new Set());

  // Verified Admin staff access allowlist (/staff/{uid})
  const isVerifiedSuperAdmin =
    currentUser.role === 'admin' &&
    auth.currentUser?.email?.toLowerCase() === 'baidyaanik18@gmail.com';
  const [showStaffAllowlist, setShowStaffAllowlist] = useState<boolean>(false);
  const [staffEntries, setStaffEntries] = useState<
    { uid: string; role: 'admin' | 'sub-admin' | 'instructor'; label?: string; email?: string; addedAt: string }[]
  >([]);
  const [staffLoading, setStaffLoading] = useState<boolean>(false);
  const [newStaffUid, setNewStaffUid] = useState<string>('');
  const [newStaffLabel, setNewStaffLabel] = useState<string>('');
  const [newStaffEmail, setNewStaffEmail] = useState<string>('');
  const [newStaffRole, setNewStaffRole] = useState<'instructor' | 'sub-admin'>('instructor');

  // Staff issuance form state
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [issueCourseName, setIssueCourseName] = useState<string>('');
  const [issueBatchName, setIssueBatchName] = useState<string>('');
  const [issueCompletionDate, setIssueCompletionDate] = useState<string>(getTodayIsoDate());
  const [issueScore, setIssueScore] = useState<string>('');
  const [issueInstructorName, setIssueInstructorName] = useState<string>('');
  const [issueTemplateStyle, setIssueTemplateStyle] = useState<CertificateTemplateStyle>('classic-ivory');
  const [registrySearch, setRegistrySearch] = useState<string>('');

  // Edit certificate modal state
  const [editingCert, setEditingCert] = useState<CourseCertificate | null>(null);
  const [editStudentName, setEditStudentName] = useState<string>('');
  const [editCourseName, setEditCourseName] = useState<string>('');
  const [editBatchName, setEditBatchName] = useState<string>('');
  const [editDurationLabel, setEditDurationLabel] = useState<string>('');
  const [editCompletionDate, setEditCompletionDate] = useState<string>('');
  const [editInstructorName, setEditInstructorName] = useState<string>('');
  const [editDirectorName, setEditDirectorName] = useState<string>('');
  const [editFinalScore, setEditFinalScore] = useState<string>('');
  const [editTemplateStyle, setEditTemplateStyle] =
    useState<CertificateTemplateStyle>('classic-ivory');

  useEffect(() => {
    if (initialVerifyCode) {
      setShowVerifier(true);
      setVerifyQuery(initialVerifyCode);
    }
  }, [initialVerifyCode]);

  // Backfill persisted certificates into privacy-safe public verification registry (once per state)
  useEffect(() => {
    if (!isStaff || certificates.length === 0) return;
    certificates.forEach((cert) => {
      const sig = `${cert.certificateNumber}::${cert.revoked ? '1' : '0'}::${cert.templateStyle || 'classic-ivory'}::${cert.issuedAt}::${cert.studentName}::${cert.courseName}::${cert.completionDate}::${cert.batchName || ''}::${cert.durationLabel || ''}::${cert.instructorName}::${cert.directorName || ''}`;
      if (syncedCertSignaturesRef.current.has(sig)) return;
      syncedCertSignaturesRef.current.add(sig);
      syncPublicCertificateRecord(cert).then((ok) => {
        if (!ok) {
          syncedCertSignaturesRef.current.delete(sig);
        }
      });
    });
  }, [isStaff, certificates]);

  const loadVerifyLogs = async () => {
    if (!isAdmin) return;
    setVerifyLogsLoading(true);
    try {
      const entries = await fetchCertificateVerifyLogs(100);
      setVerifyLogs(entries);
    } finally {
      setVerifyLogsLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin && showVerifyLogs) {
      loadVerifyLogs();
    }
  }, [isAdmin, showVerifyLogs]);

  const loadStaffAllowlist = async () => {
    if (!isVerifiedSuperAdmin) return;
    setStaffLoading(true);
    try {
      const snap = await getDocs(collection(db, 'staff'));
      setStaffEntries(
        snap.docs.map(
          (d) =>
            d.data() as {
              uid: string;
              role: 'admin' | 'sub-admin' | 'instructor';
              label?: string;
              email?: string;
              addedAt: string;
            }
        )
      );
    } catch {
      showNotice('error', 'Could not load staff allowlist. Ensure you are signed in with Google as Admin.');
    } finally {
      setStaffLoading(false);
    }
  };

  useEffect(() => {
    if (isVerifiedSuperAdmin && showStaffAllowlist) {
      loadStaffAllowlist();
    }
  }, [isVerifiedSuperAdmin, showStaffAllowlist]);

  const handleAddStaffEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = newStaffUid.trim();
    if (!/^[A-Za-z0-9_-]{1,120}$/.test(uid)) {
      showNotice('error', 'Please enter a valid Firebase Auth UID (letters, numbers, dashes, or underscores).');
      return;
    }
    const payload: {
      uid: string;
      role: 'admin' | 'sub-admin' | 'instructor';
      addedAt: string;
      addedBy: string;
      label?: string;
      email?: string;
    } = {
      uid,
      role: newStaffRole,
      addedAt: new Date().toISOString(),
      addedBy: currentUser.name,
    };
    if (newStaffLabel.trim()) payload.label = newStaffLabel.trim().slice(0, 160);
    if (newStaffEmail.trim()) payload.email = newStaffEmail.trim().slice(0, 200);
    try {
      await setDoc(doc(db, 'staff', uid), payload);
      setNewStaffUid('');
      setNewStaffLabel('');
      setNewStaffEmail('');
      showNotice('success', `Authorized staff UID ${uid} (${newStaffRole}).`);
      loadStaffAllowlist();
    } catch {
      showNotice('error', 'Failed to authorize staff UID. Check your Google Admin sign-in.');
    }
  };

  const handleRemoveStaffEntry = async (uid: string) => {
    try {
      await deleteDoc(doc(db, 'staff', uid));
      showNotice('success', `Removed staff write access for UID ${uid}.`);
      loadStaffAllowlist();
    } catch {
      showNotice('error', 'Failed to remove staff UID.');
    }
  };

  const handleExportCertificatesCsv = () => {
    const issuedOnly = filteredRegistry.filter((r) => r.isPersistedRecord);
    if (issuedOnly.length === 0) {
      showNotice('error', 'No issued certificates to export.');
      return;
    }
    const rows = issuedOnly.map(({ certificate }) => ({
      CertificateNo: certificate.certificateNumber,
      StudentName: certificate.studentName,
      Course: certificate.courseName,
      Batch: certificate.batchName || 'Standard Track',
      CompletionDate: certificate.completionDate,
      IssuedAt: certificate.issuedAt,
      FinalScore: certificate.finalScore ?? '',
      Grade: certificate.gradeLabel || '',
      Instructor: certificate.instructorName,
      IssuedBy: certificate.issuedByName || '',
      Status: certificate.revoked ? 'Revoked' : 'Active',
    }));
    exportToCSV(rows, `learnora-certificates-${getTodayIsoDate()}`);
    showNotice('success', `Exported ${rows.length} issued certificate record(s) to CSV.`);
  };

  const handleExportVerifyLogsCsv = () => {
    const q = verifyLogsSearch.trim().toLowerCase();
    const list = q
      ? verifyLogs.filter(
          (l) =>
            l.certificateNumber.toLowerCase().includes(q) ||
            (l.studentName || '').toLowerCase().includes(q) ||
            (l.courseName || '').toLowerCase().includes(q) ||
            l.status.toLowerCase().includes(q) ||
            l.verifierLabel.toLowerCase().includes(q)
        )
      : verifyLogs;
    if (list.length === 0) {
      showNotice('error', 'No verification log entries to export.');
      return;
    }
    const rows = list.map((l) => ({
      Timestamp: l.verifiedAt,
      CertificateNo: l.certificateNumber,
      Recipient: l.studentName || '',
      Course: l.courseName || '',
      Method: l.method,
      Status: l.status,
      CheckedBy: l.verifierLabel,
    }));
    exportToCSV(rows, `learnora-verification-logs-${getTodayIsoDate()}`);
    showNotice('success', `Exported ${rows.length} verification log entr(ies) to CSV.`);
  };

  const showNotice = (type: 'success' | 'error', text: string) => {
    setStatusNotice({ type, text });
    setTimeout(() => {
      setStatusNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  // Current student evaluation (earned ONLY includes faculty/admin issued records)
  const studentEval = useMemo(() => {
    if (isStaff) return { earned: [], eligibleUnissued: [], inProgress: null };
    return evaluateStudentCourseCertificates({
      student: currentUser,
      courses,
      masterCourses,
      users,
      studentEvolutions,
      progressRecords,
      assignments,
      schedules,
      certificates,
    });
  }, [
    isStaff,
    currentUser,
    courses,
    masterCourses,
    users,
    studentEvolutions,
    progressRecords,
    assignments,
    schedules,
    certificates,
  ]);

  // Staff: aggregate issued certificates + unissued eligible course completions across scoped students
  const allScopedCertificates = useMemo(() => {
    const rows: { certificate: CourseCertificate; isPersistedRecord: boolean; student?: UserAccount }[] = [];
    const seenKeys = new Set<string>();
    const seenCertNumbers = new Set<string>();

    // 1. Persisted certificates officially issued by faculty/admin (deduplicate by certificateNumber)
    certificates.forEach((cert) => {
      const stu = students.find((s) => s.id === cert.studentId);
      if (!stu && currentUser.role === 'instructor') return;
      const certNumKey = (cert.certificateNumber || '').trim().toUpperCase();
      if (certNumKey && seenCertNumbers.has(certNumKey)) return;
      if (certNumKey) seenCertNumbers.add(certNumKey);
      const key = `${cert.studentId}::${cert.courseName.trim().toLowerCase()}`;
      seenKeys.add(key);
      rows.push({
        certificate: cert,
        isPersistedRecord: true,
        student: stu,
      });
    });

    // 2. Completed courses eligible for faculty/admin issuance (not yet issued)
    students.forEach((stu) => {
      const { eligibleUnissued } = evaluateStudentCourseCertificates({
        student: stu,
        courses,
        masterCourses,
        users,
        studentEvolutions,
        progressRecords,
        assignments,
        schedules,
        certificates,
      });
      eligibleUnissued.forEach((item) => {
        const key = `${item.certificate.studentId}::${item.certificate.courseName.trim().toLowerCase()}`;
        const certNumKey = (item.certificate.certificateNumber || '').trim().toUpperCase();
        if (!seenKeys.has(key) && (!certNumKey || !seenCertNumbers.has(certNumKey))) {
          seenKeys.add(key);
          if (certNumKey) seenCertNumbers.add(certNumKey);
          rows.push({
            certificate: item.certificate,
            isPersistedRecord: false,
            student: stu,
          });
        }
      });
    });

    return rows.sort((a, b) => {
      if (a.isPersistedRecord !== b.isPersistedRecord) {
        return a.isPersistedRecord ? 1 : -1;
      }
      return (b.certificate.issuedAt || '').localeCompare(a.certificate.issuedAt || '');
    });
  }, [
    certificates,
    students,
    currentUser.role,
    courses,
    masterCourses,
    users,
    studentEvolutions,
    progressRecords,
    assignments,
    schedules,
  ]);

  // Verification index across officially issued, active certificates only
  const verificationMatch = useMemo(() => {
    const q = verifyQuery.trim().toUpperCase();
    if (!q) return null;

    return (
      certificates.find(
        (c) => !c.revoked && c.certificateNumber.toUpperCase() === q
      ) || null
    );
  }, [verifyQuery, certificates]);

  // Auto-fill staff issuance form when student changes
  useEffect(() => {
    if (!selectedStudentId) return;
    const stu = students.find((s) => s.id === selectedStudentId);
    if (!stu) return;

    const defaultCourseName = stu.course || courses[0]?.name || '';
    const matchedCourse = findMatchingCourseRecord(defaultCourseName, stu.batch, courses);
    const computedScore = computeStudentCourseScore({
      student: stu,
      courseName: defaultCourseName,
      studentEvolutions,
      progressRecords,
      assignments,
    });

    setIssueCourseName(matchedCourse?.name || defaultCourseName);
    setIssueBatchName(stu.batch || matchedCourse?.batchNumber || '');
    setIssueScore(computedScore !== undefined ? String(computedScore) : '');
    setIssueInstructorName(resolveInstructorForStudentCourse(stu, matchedCourse, users));
  }, [selectedStudentId, students, courses, users, studentEvolutions, progressRecords, assignments]);

  const handleOpenPreview = (cert: CourseCertificate) => {
    setPreviewCert(cert);
    setPreviewStyle(cert.templateStyle || 'classic-ivory');
  };

  const handleDownloadPng = async (cert: CourseCertificate, style?: CertificateTemplateStyle) => {
    const key = `png-${cert.certificateNumber}`;
    setBusyAction(key);
    try {
      await downloadCertificatePng(cert, style || cert.templateStyle);
      showNotice('success', `Downloaded PNG certificate for ${cert.studentName}.`);
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to generate PNG certificate.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPdf = async (cert: CourseCertificate, style?: CertificateTemplateStyle) => {
    const key = `pdf-${cert.certificateNumber}`;
    setBusyAction(key);
    try {
      await downloadCertificatePdf(cert, style || cert.templateStyle);
      showNotice('success', `Downloaded PDF certificate for ${cert.studentName}.`);
    } catch (err: any) {
      showNotice('error', err?.message || 'Failed to generate PDF certificate.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrint = async (cert: CourseCertificate, style?: CertificateTemplateStyle) => {
    const key = `print-${cert.certificateNumber}`;
    setBusyAction(key);
    try {
      await printCertificate(cert, style || cert.templateStyle);
    } catch (err: any) {
      showNotice('error', err?.message || 'Unable to open print preview.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopyVerifyLink = async (certNo: string) => {
    const url = buildVerifyUrl(certNo);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(certNo);
      setTimeout(() => setCopiedId((prev) => (prev === certNo ? null : prev)), 2000);
    } catch {
      showNotice('error', 'Could not copy verification link to clipboard.');
    }
  };

  const handleIssueCertificate = (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === selectedStudentId);
    const cleanCourse = issueCourseName.trim();
    if (!stu) {
      showNotice('error', 'Select a student before generating a certificate.');
      return;
    }
    if (!cleanCourse) {
      showNotice('error', 'Specify the completed course name.');
      return;
    }

    const matchedCourse = findMatchingCourseRecord(cleanCourse, issueBatchName.trim() || stu.batch, courses);
    const matchedMaster = masterCourses.find(
      (m) => m.name.trim().toLowerCase() === cleanCourse.toLowerCase()
    );
    const parsedScore = issueScore.trim() !== '' ? Math.max(0, Math.min(100, Number(issueScore))) : undefined;
    const validScore = parsedScore !== undefined && !Number.isNaN(parsedScore) ? parsedScore : undefined;

    const certNo = buildCertificateNumber(stu, matchedCourse?.name || cleanCourse, matchedCourse?.code);
    const newCert: CourseCertificate = {
      id: `cert-${stu.id}-${Date.now()}`,
      certificateNumber: certNo,
      studentId: stu.id,
      studentName: stu.name,
      studentEmail: stu.email,
      studentUniversalId: stu.universalId,
      courseName: matchedCourse?.name || cleanCourse,
      courseCode: matchedCourse?.code,
      batchName: issueBatchName.trim() || stu.batch || matchedCourse?.batchNumber || undefined,
      durationLabel: resolveCourseDurationLabel(matchedCourse, matchedMaster),
      instructorName:
        issueInstructorName.trim() || resolveInstructorForStudentCourse(stu, matchedCourse, users),
      directorName: resolveDirectorName(users),
      completionDate: issueCompletionDate || getTodayIsoDate(),
      finalScore: validScore,
      gradeLabel: computeGradeLabel(validScore),
      templateStyle: issueTemplateStyle,
      completionSource: 'manual',
      revoked: false,
      issuedAt: new Date().toISOString(),
      issuedById: currentUser.id,
      issuedByName: currentUser.name,
    };

    onSaveCertificates((prev) => {
      const filtered = prev.filter(
        (c) =>
          !(
            (c.certificateNumber || '').trim().toUpperCase() === newCert.certificateNumber.trim().toUpperCase() ||
            (c.studentId === stu.id &&
              c.courseName.trim().toLowerCase() === newCert.courseName.trim().toLowerCase())
          )
      );
      return [newCert, ...filtered];
    });

    if (onUpdateUsers) {
      onUpdateUsers((prevUsers) =>
        prevUsers.map((u) => {
          if (u.id !== stu.id) return u;
          const existingCompleted = u.completedCourses || [];
          const alreadyListed = existingCompleted.some(
            (c) => c.trim().toLowerCase() === newCert.courseName.trim().toLowerCase()
          );
          if (alreadyListed) return u;
          return {
            ...u,
            completedCourses: [...existingCompleted, newCert.courseName],
          };
        })
      );
    }

    if (onSendEmail && stu.email) {
      onSendEmail(
        stu.email,
        `Course Completion Certificate Issued: ${newCert.courseName}`,
        `Congratulations ${stu.name},\n\nYour official Course Completion Certificate for "${newCert.courseName}" has been issued.\n\nCredential ID: ${newCert.certificateNumber}\nCompletion Date: ${formatCertificateDate(newCert.completionDate)}${validScore !== undefined ? `\nFinal Score: ${validScore}% (${newCert.gradeLabel})` : ''}\n\nYou can preview and download your certificate (PDF or PNG) anytime from the Certificates section in your Learnora portal.\n\nBest regards,\nLearnora Academic Office`,
        'certificates@learnora.in'
      );
    }

    showNotice('success', `Certificate ${newCert.certificateNumber} issued to ${stu.name}.`);
    syncPublicCertificateRecord(newCert);
    handleOpenPreview(newCert);
  };

  const handleQuickIssueEligible = (draftCert: CourseCertificate) => {
    const issuedRecord: CourseCertificate = {
      ...draftCert,
      id: `cert-${draftCert.studentId}-${Date.now()}`,
      templateStyle: issueTemplateStyle || draftCert.templateStyle || 'classic-ivory',
      revoked: false,
      issuedAt: new Date().toISOString(),
      issuedById: currentUser.id,
      issuedByName: currentUser.name,
    };

    onSaveCertificates((prev) => {
      const filtered = prev.filter(
        (c) =>
          !(
            c.studentId === issuedRecord.studentId &&
            c.courseName.trim().toLowerCase() === issuedRecord.courseName.trim().toLowerCase()
          )
      );
      return [issuedRecord, ...filtered];
    });

    syncPublicCertificateRecord(issuedRecord);

    if (onSendEmail && issuedRecord.studentEmail) {
      onSendEmail(
        issuedRecord.studentEmail,
        `Course Completion Certificate Issued: ${issuedRecord.courseName}`,
        `Congratulations ${issuedRecord.studentName},\n\nYour official Course Completion Certificate for "${issuedRecord.courseName}" has been issued.\n\nCredential ID: ${issuedRecord.certificateNumber}\nCompletion Date: ${formatCertificateDate(issuedRecord.completionDate)}\n\nYou can preview and download your certificate (PDF or PNG) anytime from the Certificates section in your Learnora portal.\n\nBest regards,\nLearnora Academic Office`,
        'certificates@learnora.in'
      );
    }

    showNotice('success', `Issued official certificate ${issuedRecord.certificateNumber} to ${issuedRecord.studentName}.`);
  };

  const handleToggleRevoke = (cert: CourseCertificate) => {
    const nextRevoked = !cert.revoked;
    const updatedCert: CourseCertificate = { ...cert, revoked: nextRevoked };
    onSaveCertificates((prev) => {
      const exists = prev.some((c) => c.id === cert.id || c.certificateNumber === cert.certificateNumber);
      if (exists) {
        return prev.map((c) =>
          c.id === cert.id || c.certificateNumber === cert.certificateNumber
            ? { ...c, revoked: nextRevoked }
            : c
        );
      }
      return [updatedCert, ...prev];
    });
    syncPublicCertificateRecord(updatedCert);
    showNotice(
      'success',
      nextRevoked
        ? `Revoked certificate ${cert.certificateNumber}.`
        : `Restored certificate ${cert.certificateNumber}.`
    );
  };

  const handleOpenEdit = (cert: CourseCertificate) => {
    setEditingCert(cert);
    setEditStudentName(cert.studentName || '');
    setEditCourseName(cert.courseName || '');
    setEditBatchName(cert.batchName || '');
    setEditDurationLabel(cert.durationLabel || '');
    setEditCompletionDate(cert.completionDate || getTodayIsoDate());
    setEditInstructorName(cert.instructorName || '');
    setEditDirectorName(cert.directorName || '');
    setEditFinalScore(cert.finalScore !== undefined ? String(cert.finalScore) : '');
    setEditTemplateStyle(cert.templateStyle || 'classic-ivory');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCert) return;
    const studentName = editStudentName.trim();
    const courseName = editCourseName.trim();
    const completionDate = editCompletionDate.trim();
    const instructorName = editInstructorName.trim();

    if (!studentName || !courseName || !completionDate || !instructorName) {
      showNotice('error', 'Student name, course name, completion date, and instructor name are required.');
      return;
    }

    let validScore: number | undefined = undefined;
    if (editFinalScore.trim() !== '') {
      const parsed = Number(editFinalScore.trim());
      if (Number.isNaN(parsed) || parsed < 0 || parsed > 100) {
        showNotice('error', 'Final score must be a number between 0 and 100.');
        return;
      }
      validScore = Math.round(parsed);
    }

    const updatedCert: CourseCertificate = {
      ...editingCert,
      studentName,
      courseName,
      batchName: editBatchName.trim() || undefined,
      durationLabel: editDurationLabel.trim() || undefined,
      completionDate,
      instructorName,
      directorName: editDirectorName.trim() || undefined,
      finalScore: validScore,
      gradeLabel: validScore !== undefined ? computeGradeLabel(validScore) : undefined,
      templateStyle: editTemplateStyle,
    };

    onSaveCertificates((prev) =>
      prev.map((c) =>
        c.id === editingCert.id || c.certificateNumber === editingCert.certificateNumber
          ? updatedCert
          : c
      )
    );

    if (
      previewCert &&
      (previewCert.id === editingCert.id ||
        previewCert.certificateNumber === editingCert.certificateNumber)
    ) {
      setPreviewCert(updatedCert);
      setPreviewStyle(editTemplateStyle);
    }

    syncPublicCertificateRecord(updatedCert);
    setEditingCert(null);
    showNotice('success', `Updated certificate ${updatedCert.certificateNumber}.`);
  };

  const filteredRegistry = useMemo(() => {
    const q = registrySearch.trim().toLowerCase();
    if (!q) return allScopedCertificates;
    return allScopedCertificates.filter(({ certificate }) => {
      return (
        certificate.studentName.toLowerCase().includes(q) ||
        certificate.courseName.toLowerCase().includes(q) ||
        certificate.certificateNumber.toLowerCase().includes(q) ||
        (certificate.batchName || '').toLowerCase().includes(q)
      );
    });
  }, [allScopedCertificates, registrySearch]);

  const availableCourseNames = useMemo(() => {
    const set = new Set<string>();
    courses.forEach((c) => c.name && set.add(c.name));
    masterCourses.forEach((m) => m.name && set.add(m.name));
    students.forEach((s) => s.course && set.add(s.course));
    return Array.from(set).sort();
  }, [courses, masterCourses, students]);

  return (
    <div className="space-y-6 max-w-6xl mx-auto w-full pt-4 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-white/10 pb-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {isStaff ? 'Certificate Generator & Academic Registry' : 'Course Completion Certificates'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
            {isStaff
              ? 'Generate, issue, and download official PDF or PNG completion certificates for graduating students.'
              : 'Preview and download official completion certificates issued to you by your faculty or administrator.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {isVerifiedSuperAdmin && (
            <button
              type="button"
              onClick={() => setShowStaffAllowlist((prev) => !prev)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-transparent hover:bg-slate-100/60 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              {showStaffAllowlist ? 'Hide Staff Access' : 'Staff Access'}
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowVerifyLogs((prev) => !prev)}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-transparent hover:bg-slate-100/60 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <History className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              {showVerifyLogs ? 'Hide Verify Log' : 'Verification History'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowVerifier((prev) => !prev);
              if (showVerifier && onClearVerifyCode) onClearVerifyCode();
            }}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-transparent hover:bg-slate-100/60 dark:hover:bg-white/5 text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            {showVerifier ? 'Hide Verification Lookup' : 'Verify Credential ID'}
          </button>
        </div>
      </div>

      {/* Status Notice */}
      {statusNotice && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
            statusNotice.type === 'success'
              ? 'border-emerald-500/30 text-emerald-800 dark:text-emerald-300 bg-emerald-500/5'
              : 'border-rose-500/30 text-rose-700 dark:text-rose-300 bg-rose-500/5'
          }`}
        >
          <span>{statusNotice.text}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Credential Verification Lookup */}
      {showVerifier && (
        <div className="p-5 rounded-xl border border-slate-200 dark:border-white/10 bg-transparent space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Credential Verification</h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Enter a Certificate ID (e.g. LRN-100002-JS-XXXX) to verify authenticity.
              </p>
            </div>
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={verifyQuery}
                onChange={(e) => setVerifyQuery(e.target.value)}
                placeholder="Enter Certificate ID..."
                className="w-full pl-9 pr-3 py-2 text-xs font-mono border border-slate-300 dark:border-white/15 rounded-lg bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/40"
              />
            </div>
          </div>

          {verifyQuery.trim() && (
            <div className="pt-3 border-t border-slate-200/70 dark:border-white/10">
              {verificationMatch && !verificationMatch.revoked ? (
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Verified Active Credential</span>
                    </div>
                    <p className="text-sm font-bold text-slate-900 dark:text-white">
                      {verificationMatch.studentName} · {verificationMatch.courseName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 font-mono tabular-nums">
                      {verificationMatch.certificateNumber} · Issued {formatCertificateDate(verificationMatch.completionDate)} · Instructor: {verificationMatch.instructorName}
                    </p>
                  </div>
                  {(isStaff || verificationMatch.studentId === currentUser.id) && (
                    <button
                      type="button"
                      onClick={() => handleOpenPreview(verificationMatch)}
                      className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-800 dark:text-zinc-200 hover:bg-slate-100/60 dark:hover:bg-white/5 inline-flex items-center gap-1.5 cursor-pointer shrink-0 self-start md:self-auto"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Inspect Certificate
                    </button>
                  )}
                </div>
              ) : (
                <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                  No active certificate found matching "{verifyQuery.trim()}".
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* STUDENT VIEW */}
      {!isStaff && (
        <div className="space-y-6">
          {/* Earned Certificates Section */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Earned Certificates ({studentEval.earned.length})
              </h2>
            </div>

            {studentEval.earned.length === 0 ? (
              <div className="p-8 rounded-xl border border-dashed border-slate-300 dark:border-white/15 bg-transparent text-center space-y-2">
                <Award className="w-9 h-9 text-slate-300 dark:text-zinc-600 mx-auto" />
                {studentEval.eligibleUnissued.length > 0 ? (
                  <>
                    <h3 className="text-sm font-bold text-slate-800 dark:text-zinc-200">
                      Course Completed — Awaiting Faculty / Admin Issuance
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                      You have completed{' '}
                      <span className="font-semibold text-slate-700 dark:text-zinc-200">
                        {studentEval.eligibleUnissued.map((item) => item.certificate.courseName).join(', ')}
                      </span>
                      . Your certificate will become available to preview and download here as soon as it is officially issued by your faculty or administrator.
                    </p>
                  </>
                ) : (
                  <>
                    <h3 className="text-sm font-bold text-slate-800 dark:text-zinc-200">
                      No Issued Certificates Yet
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
                      Students can only download certificates officially issued by faculty or an administrator after course completion.
                    </p>
                  </>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {studentEval.earned.map(({ certificate }, idx) => {
                  const isBusyPng = busyAction === `png-${certificate.certificateNumber}`;
                  const isBusyPdf = busyAction === `pdf-${certificate.certificateNumber}`;
                  return (
                    <div
                      key={`${certificate.id || certificate.certificateNumber}-${idx}`}
                      className="p-5 rounded-xl border border-slate-200 dark:border-white/10 bg-transparent flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Completed & Verified</span>
                            </div>
                            <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1 leading-snug">
                              {certificate.courseName}
                            </h3>
                          </div>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                            {certificate.certificateNumber}
                          </span>
                        </div>

                        <div className="text-xs text-slate-500 dark:text-zinc-400 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
                          {certificate.batchName && (
                            <>
                              <span>Cohort {certificate.batchName}</span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          {certificate.durationLabel && (
                            <>
                              <span>{certificate.durationLabel}</span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span>Issued {formatCertificateDate(certificate.completionDate)}</span>
                          {certificate.finalScore !== undefined && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-slate-800 dark:text-zinc-200">
                                {certificate.finalScore}% · {certificate.gradeLabel}
                              </span>
                            </>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenPreview(certificate)}
                          className="w-full text-left cursor-pointer group focus:outline-none"
                          title="Open full interactive preview"
                        >
                          <div className="transition-transform duration-150 group-hover:scale-[1.008]">
                            <CertificateCanvasPreview
                              certificate={certificate}
                              templateStyle={certificate.templateStyle || 'classic-ivory'}
                              compactCard
                            />
                          </div>
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200/70 dark:border-white/10">
                        <button
                          type="button"
                          disabled={isBusyPdf}
                          onClick={() => handleDownloadPdf(certificate)}
                          className="flex-1 min-w-[130px] px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          {isBusyPdf ? 'Building PDF...' : 'Download PDF'}
                        </button>

                        <button
                          type="button"
                          disabled={isBusyPng}
                          onClick={() => handleDownloadPng(certificate)}
                          className="flex-1 min-w-[130px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-white/15 bg-transparent hover:bg-slate-100/60 dark:hover:bg-white/5 text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {isBusyPng ? 'Rendering PNG...' : 'Download PNG'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenPreview(certificate)}
                          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-transparent hover:bg-slate-100/60 dark:hover:bg-white/5 text-slate-700 dark:text-zinc-300 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Preview
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Current Enrolled Course Progress Toward Certificate */}
          {studentEval.inProgress && (
            <div className="p-5 rounded-xl border border-slate-200 dark:border-white/10 bg-transparent space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400">
                    <Lock className="w-3.5 h-3.5" />
                    <span>
                      {studentEval.inProgress.awaitingIssuance
                        ? 'Completed · Awaiting Faculty / Admin Issuance'
                        : 'In Progress Toward Certificate'}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
                    {studentEval.inProgress.courseName}
                  </h3>
                </div>
                <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {studentEval.inProgress.completionPercent}%
                </span>
              </div>

              <div className="h-2 w-full rounded-full bg-slate-200/70 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 dark:bg-emerald-400 transition-all duration-500"
                  style={{ width: `${studentEval.inProgress.completionPercent}%` }}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1 text-xs tabular-nums">
                <div>
                  <span className="text-slate-500 dark:text-zinc-400 block">Milestones Cleared</span>
                  <span className="font-bold text-slate-900 dark:text-white text-sm">
                    {studentEval.inProgress.clearedMilestones} / {studentEval.inProgress.totalMilestones}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-zinc-400 block">Completed Classes</span>
                  <span className="font-bold text-slate-900 dark:text-white text-sm">
                    {studentEval.inProgress.completedClassesCount}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-zinc-400 block">Graded Assignments</span>
                  <span className="font-bold text-slate-900 dark:text-white text-sm">
                    {studentEval.inProgress.gradedAssignmentsCount} / {studentEval.inProgress.totalAssignmentsCount}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-zinc-400 block">Current Average</span>
                  <span className="font-bold text-slate-900 dark:text-white text-sm">
                    {studentEval.inProgress.averageScore !== undefined
                      ? `${studentEval.inProgress.averageScore}%`
                      : 'Pending'}
                  </span>
                </div>
              </div>

              {studentEval.inProgress.isPaymentLocked && (
                <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                  Active fee settlement is required before course completion can be finalized.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* STAFF (ADMIN / SUB-ADMIN / INSTRUCTOR) VIEW */}
      {isStaff && (
        <div className="space-y-6">
          {/* Issue New Certificate Form */}
          <form
            onSubmit={handleIssueCertificate}
            className="p-5 rounded-xl border border-slate-200 dark:border-white/10 bg-transparent space-y-4"
          >
            <div className="border-b border-slate-200/70 dark:border-white/10 pb-3">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Issue Completion Certificate</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Select a student who completed a course to generate, persist, and email their downloadable certificate.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">
                  Student
                </label>
                <select
                  required
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-white/15 rounded-lg bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/40"
                >
                  <option value="">-- Select Student --</option>
                  {students.map((stu) => (
                    <option key={stu.id} value={stu.id}>
                      {stu.name} {stu.course ? `(${stu.course})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">
                  Completed Course
                </label>
                <input
                  type="text"
                  required
                  list="certificate-course-options"
                  placeholder="Select or type course name"
                  value={issueCourseName}
                  onChange={(e) => setIssueCourseName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-white/15 rounded-lg bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/40"
                />
                <datalist id="certificate-course-options">
                  {availableCourseNames.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">
                  Cohort / Batch
                </label>
                <input
                  type="text"
                  placeholder="e.g. stb_001"
                  value={issueBatchName}
                  onChange={(e) => setIssueBatchName(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 dark:border-white/15 rounded-lg bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/40"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">
                  Completion Date
                </label>
                <input
                  type="date"
                  required
                  value={issueCompletionDate}
                  onChange={(e) => setIssueCompletionDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-white/15 rounded-lg bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/40"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">
                  Final Score % (Optional)
                </label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  placeholder="e.g. 92"
                  value={issueScore}
                  onChange={(e) => setIssueScore(e.target.value)}
                  className="w-full px-3 py-2 text-xs tabular-nums border border-slate-300 dark:border-white/15 rounded-lg bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/40"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">
                  Lead Instructor Signatory
                </label>
                <input
                  type="text"
                  placeholder="Instructor Name"
                  value={issueInstructorName}
                  onChange={(e) => setIssueInstructorName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 dark:border-white/15 rounded-lg bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/40"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-200/70 dark:border-white/10">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-slate-600 dark:text-zinc-400 mr-1">
                  Template:
                </span>
                {(Object.keys(CERTIFICATE_PALETTES) as CertificateTemplateStyle[]).map((styleKey) => (
                  <button
                    key={styleKey}
                    type="button"
                    onClick={() => setIssueTemplateStyle(styleKey)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                      issueTemplateStyle === styleKey
                        ? 'border-amber-500 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/40 bg-transparent'
                        : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-400 bg-transparent hover:border-slate-300'
                    }`}
                  >
                    {CERTIFICATE_PALETTES[styleKey].label}
                  </button>
                ))}
              </div>

              <button
                type="submit"
                className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <UserCheck className="w-4 h-4" />
                Issue & Generate Certificate
              </button>
            </div>
          </form>

          {/* Certificates Registry */}
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-transparent overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Issued & Earned Certificates ({filteredRegistry.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Students who cleared all milestones or received completion sign-off appear here automatically.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={registrySearch}
                    onChange={(e) => setRegistrySearch(e.target.value)}
                    placeholder="Search student, course, ID..."
                    className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 dark:border-white/15 rounded-lg bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/40"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleExportCertificatesCsv}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100/60 dark:hover:bg-white/5 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Export CSV
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-500 dark:text-zinc-400">
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Course & Cohort</th>
                    <th className="px-4 py-3">Credential ID</th>
                    <th className="px-4 py-3">Issued Date & Score</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRegistry.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-xs text-slate-500 dark:text-zinc-400">
                        No certificates match the current filter. Issue one above when a student completes their course.
                      </td>
                    </tr>
                  ) : (
                    filteredRegistry.map(({ certificate, isPersistedRecord }, idx) => (
                      <tr
                        key={`${certificate.id || certificate.certificateNumber}-${isPersistedRecord ? 'issued' : 'draft'}-${idx}`}
                        className="border-b border-slate-200/70 dark:border-white/10 text-xs hover:bg-slate-50/30 dark:hover:bg-white/[0.02] transition"
                      >
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {certificate.studentName}
                          </div>
                          {certificate.studentEmail && (
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {certificate.studentEmail}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-slate-800 dark:text-zinc-200">
                            {certificate.courseName}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                            {certificate.batchName ? `Batch ${certificate.batchName}` : 'Standard Track'} · {certificate.instructorName}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[11px] text-slate-700 dark:text-zinc-300 tabular-nums">
                          {certificate.certificateNumber}
                        </td>
                        <td className="px-4 py-3.5 tabular-nums">
                          <div className="text-slate-800 dark:text-zinc-200">
                            {formatCertificateDate(certificate.completionDate)}
                          </div>
                          {certificate.finalScore !== undefined && (
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {certificate.finalScore}% · {certificate.gradeLabel}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5">
                          {!isPersistedRecord ? (
                            <span className="text-amber-700 dark:text-amber-400 font-semibold">
                              Pending Faculty / Admin Issue
                            </span>
                          ) : certificate.revoked ? (
                            <span className="text-rose-600 dark:text-rose-400 font-semibold">Revoked</span>
                          ) : (
                            <div>
                              <span className="text-emerald-700 dark:text-emerald-400 font-semibold block">
                                Issued · Active
                              </span>
                              {certificate.issuedByName && (
                                <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                                  by {certificate.issuedByName}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center gap-3">
                            {!isPersistedRecord ? (
                              <button
                                type="button"
                                onClick={() => handleQuickIssueEligible(certificate)}
                                className="px-2.5 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                title="Officially issue certificate so student can download"
                              >
                                <UserCheck className="w-3.5 h-3.5" />
                                Issue Certificate
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenPreview(certificate)}
                                  className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white hover:underline cursor-pointer whitespace-nowrap bg-transparent border-0 p-0"
                                  title="Preview Certificate"
                                >
                                  View
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(certificate)}
                                  className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white hover:underline cursor-pointer whitespace-nowrap bg-transparent border-0 p-0"
                                  title="Edit Certificate Details"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(certificate.revoked)}
                                  onClick={() => handleDownloadPdf(certificate)}
                                  className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white hover:underline cursor-pointer disabled:opacity-40 whitespace-nowrap bg-transparent border-0 p-0"
                                  title="Download PDF"
                                >
                                  PDF
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(certificate.revoked)}
                                  onClick={() => handleDownloadPng(certificate)}
                                  className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white hover:underline cursor-pointer disabled:opacity-40 whitespace-nowrap bg-transparent border-0 p-0"
                                  title="Download PNG"
                                >
                                  PNG
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleRevoke(certificate)}
                                  className={`text-[11px] font-semibold hover:underline cursor-pointer whitespace-nowrap bg-transparent border-0 p-0 ${
                                    certificate.revoked
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-rose-600 dark:text-rose-400'
                                  }`}
                                  title={certificate.revoked ? 'Restore Certificate' : 'Revoke Certificate'}
                                >
                                  {certificate.revoked ? 'Restore' : 'Revoke'}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Verified Admin-only Staff Write Access Allowlist (/staff/{uid}) */}
          {isVerifiedSuperAdmin && showStaffAllowlist && (
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-transparent p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>Authorized Staff Access Allowlist ({staffEntries.length})</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Only listed faculty and sub-admin Google Sign-In UIDs can issue certificates or edit courses under the tightened database rules.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={staffLoading}
                  onClick={loadStaffAllowlist}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100/60 dark:hover:bg-white/5 inline-flex items-center gap-1.5 cursor-pointer self-start"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${staffLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </div>

              <form onSubmit={handleAddStaffEntry} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input
                  type="text"
                  required
                  value={newStaffUid}
                  onChange={(e) => setNewStaffUid(e.target.value)}
                  placeholder="Firebase Auth UID"
                  className="px-3 py-2 text-xs font-mono border border-slate-300 dark:border-white/15 rounded-lg bg-transparent text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={newStaffLabel}
                  onChange={(e) => setNewStaffLabel(e.target.value)}
                  placeholder="Name (optional)"
                  className="px-3 py-2 text-xs border border-slate-300 dark:border-white/15 rounded-lg bg-transparent text-slate-900 dark:text-white"
                />
                <select
                  value={newStaffRole}
                  onChange={(e) => setNewStaffRole(e.target.value as 'instructor' | 'sub-admin')}
                  className="px-3 py-2 text-xs border border-slate-300 dark:border-white/15 rounded-lg bg-white dark:bg-zinc-900 text-slate-900 dark:text-white"
                >
                  <option value="instructor">Instructor</option>
                  <option value="sub-admin">Sub-Admin</option>
                </select>
                <button
                  type="submit"
                  className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-black dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Authorize Staff
                </button>
              </form>

              {staffEntries.length > 0 && (
                <div className="divide-y divide-slate-200/70 dark:divide-white/10 border-t border-slate-200/70 dark:border-white/10">
                  {staffEntries.map((entry) => (
                    <div key={entry.uid} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {entry.label || entry.email || 'Authorized Staff'}
                        </span>
                        <span className="ml-2 uppercase text-[10px] font-bold text-amber-700 dark:text-amber-400">
                          {entry.role}
                        </span>
                        <span className="block font-mono text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                          {entry.uid}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveStaffEntry(entry.uid)}
                        className="p-1.5 rounded-md border border-slate-200 dark:border-white/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer shrink-0"
                        title="Revoke write access"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Admin-only Certificate Verification History Log */}
          {isAdmin && showVerifyLogs && (
            <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-transparent overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <History className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    <span>Verification History Log ({verifyLogs.length})</span>
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Audit trail of recent public and staff certificate verification lookups.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative w-full sm:w-56">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={verifyLogsSearch}
                      onChange={(e) => setVerifyLogsSearch(e.target.value)}
                      placeholder="Filter cert NO. or status..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 dark:border-white/15 rounded-lg bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-sky-500/40"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleExportVerifyLogsCsv}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100/60 dark:hover:bg-white/5 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    disabled={verifyLogsLoading}
                    onClick={loadVerifyLogs}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100/60 dark:hover:bg-white/5 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${verifyLogsLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[700px]">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-500 dark:text-zinc-400">
                      <th className="px-4 py-3">Timestamp</th>
                      <th className="px-4 py-3">Certificate NO.</th>
                      <th className="px-4 py-3">Recipient & Course</th>
                      <th className="px-4 py-3">Method</th>
                      <th className="px-4 py-3">Result</th>
                      <th className="px-4 py-3">Checked By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {verifyLogsLoading ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-xs text-slate-500 dark:text-zinc-400">
                          Loading verification history...
                        </td>
                      </tr>
                    ) : (() => {
                      const q = verifyLogsSearch.trim().toLowerCase();
                      const filtered = q
                        ? verifyLogs.filter(
                            (l) =>
                              l.certificateNumber.toLowerCase().includes(q) ||
                              (l.studentName || '').toLowerCase().includes(q) ||
                              (l.courseName || '').toLowerCase().includes(q) ||
                              l.status.toLowerCase().includes(q) ||
                              l.verifierLabel.toLowerCase().includes(q)
                          )
                        : verifyLogs;
                      if (filtered.length === 0) {
                        return (
                          <tr>
                            <td colSpan={6} className="py-10 text-center text-xs text-slate-500 dark:text-zinc-400">
                              No verification checks recorded yet. Lookups on the public Verify page appear here automatically.
                            </td>
                          </tr>
                        );
                      }
                      return filtered.map((entry) => (
                        <tr
                          key={entry.id}
                          className="border-b border-slate-200/70 dark:border-white/10 text-xs"
                        >
                          <td className="px-4 py-3 text-slate-600 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                            {new Date(entry.verifiedAt).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 font-mono text-[11px] text-slate-800 dark:text-zinc-200">
                            {entry.certificateNumber}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-slate-800 dark:text-zinc-200">
                              {entry.studentName || '—'}
                            </div>
                            {entry.courseName && (
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                {entry.courseName}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 uppercase text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                            {entry.method === 'qr'
                              ? 'QR Scan'
                              : entry.method === 'link'
                              ? 'Direct Link'
                              : 'Manual'}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`font-semibold ${
                                entry.status === 'verified'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {entry.status === 'verified'
                                ? 'Verified'
                                : entry.status === 'revoked'
                                ? 'Revoked'
                                : 'Not Found'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-600 dark:text-zinc-400">
                            {entry.verifierLabel}
                          </td>
                        </tr>
                      ));
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Interactive Certificate Preview & Export Modal */}
      <AnimatePresence>
        {previewCert && (
          <motion.div
            key="certificate-generator-preview-modal"
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm overflow-y-auto"
          >
            <motion.div
              {...MODAL_SPRING_MOTION}
              className="bg-white dark:bg-[#0B0C10] rounded-2xl border border-slate-200 dark:border-white/10 shadow-2xl w-full max-w-4xl p-5 sm:p-7 space-y-5 relative max-h-[94vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    {previewCert.courseName}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                    {previewCert.studentName} · {previewCert.certificateNumber} · {formatCertificateDate(previewCert.completionDate)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewCert(null)}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                  aria-label="Close Preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Template Style Selector (Staff only) & Copy Verify Link */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                {isStaff ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400">
                      Style:
                    </span>
                    {(Object.keys(CERTIFICATE_PALETTES) as CertificateTemplateStyle[]).map((styleKey) => (
                      <button
                        key={styleKey}
                        type="button"
                        onClick={() => setPreviewStyle(styleKey)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                          previewStyle === styleKey
                            ? 'border-amber-500 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/40 bg-transparent'
                            : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-400 bg-transparent hover:border-slate-300'
                        }`}
                      >
                        {CERTIFICATE_PALETTES[styleKey].label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-zinc-400 font-medium">
                    Issued Format: {CERTIFICATE_PALETTES[previewStyle]?.label || 'Official Credential'}
                    {previewCert.issuedByName ? ` · Issued by ${previewCert.issuedByName}` : ''}
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => handleCopyVerifyLink(previewCert.certificateNumber)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-300 hover:bg-slate-100/60 dark:hover:bg-white/5 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {copiedId === previewCert.certificateNumber ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      Copied Verify Link
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Verify Link
                    </>
                  )}
                </button>
              </div>

              {/* Live Canvas Preview */}
              <CertificateCanvasPreview
                certificate={previewCert}
                templateStyle={previewStyle}
              />

              {/* Download & Print Controls */}
              <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-slate-200/70 dark:border-white/10">
                <button
                  type="button"
                  disabled={busyAction !== null || Boolean(previewCert.revoked)}
                  onClick={() => handleDownloadPdf(previewCert, previewStyle)}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <FileText className="w-4 h-4" />
                  {busyAction === `pdf-${previewCert.certificateNumber}`
                    ? 'Generating A4 PDF...'
                    : isPortraitCertificateStyle(previewStyle)
                    ? 'Download PDF (A4 Portrait)'
                    : 'Download PDF (A4 Landscape)'}
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null || Boolean(previewCert.revoked)}
                  onClick={() => handleDownloadPng(previewCert, previewStyle)}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 dark:border-white/15 bg-transparent hover:bg-slate-100/60 dark:hover:bg-white/5 text-slate-800 dark:text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  {busyAction === `png-${previewCert.certificateNumber}`
                    ? 'Rendering High-Res PNG...'
                    : isPortraitCertificateStyle(previewStyle)
                    ? 'Download PNG (1697×2400)'
                    : 'Download PNG (2400×1697)'}
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null || Boolean(previewCert.revoked)}
                  onClick={() => handlePrint(previewCert, previewStyle)}
                  className="py-2.5 px-4 rounded-xl border border-slate-200 dark:border-white/15 bg-transparent hover:bg-slate-100/60 dark:hover:bg-white/5 text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50 whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  Print
                </button>

                <button
                  type="button"
                  onClick={() => setPreviewCert(null)}
                  className="py-2.5 px-4 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-300 text-xs font-semibold hover:bg-slate-100/60 dark:hover:bg-white/5 transition cursor-pointer whitespace-nowrap"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Certificate Modal */}
      <AnimatePresence>
        {editingCert && (
          <motion.div
            key="certificate-generator-edit-modal"
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm overflow-y-auto"
          >
            <motion.form
              onSubmit={handleSaveEdit}
              {...MODAL_SPRING_MOTION}
              className="bg-white dark:bg-[#0B0C10] rounded-2xl border border-slate-200 dark:border-white/10 shadow-2xl w-full max-w-2xl p-5 sm:p-7 space-y-5 relative max-h-[94vh] overflow-y-auto"
            >
              <div className="flex items-start justify-between gap-4 border-b border-slate-200/70 dark:border-white/10 pb-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                    Edit Certificate
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                    Credential ID: {editingCert.certificateNumber}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingCert(null)}
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                  aria-label="Close Edit Dialog"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-zinc-200 block">
                    Student Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editStudentName}
                    onChange={(e) => setEditStudentName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#121215] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900/20 dark:focus:ring-white/20"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-zinc-200 block">
                    Course Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editCourseName}
                    onChange={(e) => setEditCourseName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#121215] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900/20 dark:focus:ring-white/20"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-zinc-200 block">
                    Cohort / Batch
                  </label>
                  <input
                    type="text"
                    value={editBatchName}
                    onChange={(e) => setEditBatchName(e.target.value)}
                    placeholder="e.g. Batch A"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#121215] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900/20 dark:focus:ring-white/20"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-zinc-200 block">
                    Duration Label
                  </label>
                  <input
                    type="text"
                    value={editDurationLabel}
                    onChange={(e) => setEditDurationLabel(e.target.value)}
                    placeholder="e.g. 6 Months"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#121215] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900/20 dark:focus:ring-white/20"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-zinc-200 block">
                    Completion Date
                  </label>
                  <input
                    type="date"
                    required
                    value={editCompletionDate}
                    onChange={(e) => setEditCompletionDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#121215] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900/20 dark:focus:ring-white/20"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-zinc-200 block">
                    Final Score (%) — Optional
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={editFinalScore}
                    onChange={(e) => setEditFinalScore(e.target.value)}
                    placeholder="0 - 100"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#121215] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900/20 dark:focus:ring-white/20"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-zinc-200 block">
                    Instructor Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editInstructorName}
                    onChange={(e) => setEditInstructorName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#121215] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900/20 dark:focus:ring-white/20"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-zinc-200 block">
                    Director Name
                  </label>
                  <input
                    type="text"
                    value={editDirectorName}
                    onChange={(e) => setEditDirectorName(e.target.value)}
                    placeholder="e.g. Anik Baidya"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#121215] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900/20 dark:focus:ring-white/20"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="font-semibold text-slate-700 dark:text-zinc-200 block">
                    Certificate Template Style
                  </label>
                  <select
                    value={editTemplateStyle}
                    onChange={(e) => setEditTemplateStyle(e.target.value as CertificateTemplateStyle)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#121215] text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-slate-900/20 dark:focus:ring-white/20"
                  >
                    {(Object.keys(CERTIFICATE_PALETTES) as CertificateTemplateStyle[]).map((styleKey) => (
                      <option key={styleKey} value={styleKey}>
                        {CERTIFICATE_PALETTES[styleKey].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200/70 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingCert(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-100/60 dark:hover:bg-white/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CertificateGenerator;
