import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { UserAccount, Course, StudentBatch, StudentAssignment, StudentSubmission } from '../types';
import { ClipboardList, CheckCircle2, AlertCircle, Clock, Mail, MessageSquare, Award, AlertTriangle, ExternalLink, Download, Copy, FileText, ChevronDown, ChevronUp, Eye, X, Image as ImageIcon } from 'lucide-react';
import { MODAL_BACKDROP_MOTION, MODAL_SPRING_MOTION, TOAST_SPRING_MOTION } from '../utils/modalMotion';

interface PreviewAttachment {
  title: string;
  studentName: string;
  kind: 'image' | 'pdf' | 'unavailable';
  src: string;
  isGoogleDrive?: boolean;
  externalUrl?: string | null;
  downloadUrl?: string | null;
  fileSize?: number;
  unavailableReason?: string;
}

interface AssignmentTrackerProps {
  currentUser: UserAccount;
  users: UserAccount[];
  courses: Course[];
  batches: StudentBatch[];
  assignments: StudentAssignment[];
  setAssignments: React.Dispatch<React.SetStateAction<StudentAssignment[]>>;
}

export default function AssignmentTracker({
  currentUser,
  users,
  courses,
  batches,
  assignments,
  setAssignments,
}: AssignmentTrackerProps) {
  // Permission Guard
  if (!['admin', 'sub-admin', 'instructor'].includes(currentUser.role)) {
    return (
      <div className="p-8 text-center bg-white dark:bg-[#070708] rounded-md border border-slate-200 dark:border-white/10 max-w-lg mx-auto my-12" id="tracker-access-error">
        <AlertTriangle className="w-12 h-12 text-rose-500 mx-auto mb-3" />
        <h2 className="text-base font-bold text-slate-900 dark:text-white mb-2">Access Denied</h2>
        <p className="text-sm text-slate-500 dark:text-gray-400">
          Only administrators, sub-admins, and course instructors are authorized to access the Assignment Status Tracker.
        </p>
      </div>
    );
  }

  // Selection states
  const [selectedCourse, setSelectedCourse] = useState<string>('');
  const [selectedBatch, setSelectedBatch] = useState<string>('');
  const [selectedAsgId, setSelectedAsgId] = useState<string>('');
  const [filterOption, setFilterOption] = useState<'all' | 'submitted' | 'not-submitted'>('all');
  const [reviewStatusFilter, setReviewStatusFilter] = useState<'all' | 'pending' | 'graded'>('all');

  // Inline grading & UI state
  const [gradingSubId, setGradingSubId] = useState<string | null>(null);
  const [playingVideoSubId, setPlayingVideoSubId] = useState<string | null>(null);
  const [expandedAnswerIds, setExpandedAnswerIds] = useState<Record<string, boolean>>({});
  const [inlineScore, setInlineScore] = useState<number>(100);
  const [inlineFeedback, setInlineFeedback] = useState<string>('');
  const [sendingReminderId, setSendingReminderId] = useState<string | null>(null);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'info' } | null>(null);
  const [previewFile, setPreviewFile] = useState<PreviewAttachment | null>(null);
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [previewImageError, setPreviewImageError] = useState<boolean>(false);

  useEffect(() => {
    setPreviewImageError(false);
    if (!previewFile || previewFile.kind !== 'pdf' || !previewFile.src.startsWith('data:')) {
      setPreviewBlobUrl(null);
      return;
    }
    let revoked = false;
    let objectUrl: string | null = null;
    try {
      const commaIdx = previewFile.src.indexOf(',');
      if (commaIdx !== -1) {
        const meta = previewFile.src.slice(0, commaIdx);
        const payload = previewFile.src.slice(commaIdx + 1);
        const mimeMatch = /^data:([^;]+)/i.exec(meta);
        const mime = mimeMatch ? mimeMatch[1] : 'application/pdf';
        if (/;base64/i.test(meta)) {
          const binaryStr = atob(payload);
          const bytes = new Uint8Array(binaryStr.length);
          for (let i = 0; i < binaryStr.length; i++) {
            bytes[i] = binaryStr.charCodeAt(i);
          }
          const blob = new Blob([bytes], { type: mime });
          objectUrl = URL.createObjectURL(blob);
        } else {
          const blob = new Blob([decodeURIComponent(payload)], { type: mime });
          objectUrl = URL.createObjectURL(blob);
        }
        if (!revoked) {
          setPreviewBlobUrl(objectUrl);
        }
      }
    } catch {
      setPreviewBlobUrl(null);
    }
    return () => {
      revoked = true;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [previewFile]);

  useEffect(() => {
    if (!previewFile) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewFile(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewFile]);

  const getSafeExternalUrl = (raw?: string): string | null => {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    try {
      const candidate = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : /^(drive\.google\.com|docs\.google\.com|github\.com|gitlab\.com|dropbox\.com|onedrive\.live\.com)/i.test(trimmed)
        ? `https://${trimmed}`
        : '';
      if (!candidate) return null;
      const parsed = new URL(candidate);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
    } catch {
      return null;
    }
  };

  const getSafeDataUrl = (raw?: string): string | null => {
    if (!raw || typeof raw !== 'string') return null;
    const lower = raw.trim().toLowerCase();
    if (!lower.startsWith('data:')) return null;
    if (lower.startsWith('data:text/html') || lower.startsWith('data:image/svg+xml')) return null;
    return raw.trim();
  };

  const getUrlOrFilenameExtension = (value?: string | null): string => {
    if (!value) return '';
    const clean = value.split('#')[0].split('?')[0].trim().toLowerCase();
    const match = /\.([a-z0-9]+)$/i.exec(clean);
    return match ? match[1] : '';
  };

  const getGoogleDrivePreviewUrl = (url: string): string | null => {
    try {
      const parsed = new URL(url);
      if (!parsed.hostname.toLowerCase().includes('drive.google.com')) return null;
      const fileIdMatch = /\/file\/d\/([a-zA-Z0-9_-]{10,})/i.exec(parsed.pathname);
      const queryId = parsed.searchParams.get('id');
      const fileId = fileIdMatch?.[1] || (queryId && /^[a-zA-Z0-9_-]{10,}$/.test(queryId) ? queryId : null);
      return fileId ? `https://drive.google.com/file/d/${fileId}/preview` : null;
    } catch {
      return null;
    }
  };

  const resolvePreviewAttachment = (
    submission: StudentSubmission,
    studentName: string,
    safeLinkUrl: string | null,
    safeDataUrl: string | null
  ): PreviewAttachment | null => {
    const ext = getUrlOrFilenameExtension(submission.fileUrn) || getUrlOrFilenameExtension(safeLinkUrl);
    const mime = (submission.fileMimeType || '').trim().toLowerCase();
    const imageExts = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif']);
    const isImageMime = mime.startsWith('image/') && mime !== 'image/svg+xml';
    const isPdfMime = mime === 'application/pdf';

    if (safeDataUrl) {
      const lowerData = safeDataUrl.toLowerCase();
      if (lowerData.startsWith('data:image/') || isImageMime || imageExts.has(ext)) {
        return {
          title: submission.fileUrn || 'Uploaded Image',
          studentName,
          kind: 'image',
          src: safeDataUrl,
          externalUrl: safeLinkUrl,
          downloadUrl: safeDataUrl,
          fileSize: submission.fileSize,
        };
      }
      if (lowerData.startsWith('data:application/pdf') || isPdfMime || ext === 'pdf') {
        return {
          title: submission.fileUrn || 'Uploaded PDF Document',
          studentName,
          kind: 'pdf',
          src: safeDataUrl,
          externalUrl: safeLinkUrl,
          downloadUrl: safeDataUrl,
          fileSize: submission.fileSize,
        };
      }
    }

    if (safeLinkUrl) {
      const drivePreviewUrl = getGoogleDrivePreviewUrl(safeLinkUrl);
      if (drivePreviewUrl) {
        return {
          title: submission.fileUrn || 'Google Drive Document',
          studentName,
          kind: 'pdf',
          src: drivePreviewUrl,
          isGoogleDrive: true,
          externalUrl: safeLinkUrl,
        };
      }
      if (imageExts.has(ext)) {
        return {
          title: submission.fileUrn || 'Image Attachment',
          studentName,
          kind: 'image',
          src: safeLinkUrl,
          externalUrl: safeLinkUrl,
        };
      }
      if (ext === 'pdf') {
        return {
          title: submission.fileUrn || 'PDF Document',
          studentName,
          kind: 'pdf',
          src: safeLinkUrl,
          externalUrl: safeLinkUrl,
        };
      }
    }

    if (submission.fileUrn && (ext === 'pdf' || imageExts.has(ext))) {
      return {
        title: submission.fileUrn,
        studentName,
        kind: 'unavailable',
        src: '',
        fileSize: submission.fileSize,
        unavailableReason:
          'Only the filename reference was recorded for this submission—no uploaded file data or external URL is attached.',
      };
    }

    return null;
  };

  const renderTextWithLinks = (text: string) => {
    const urlRegex = /(https?:\/\/[^\s<>"']+)/gi;
    const parts = text.split(urlRegex);
    return parts.map((part, idx) => {
      const safeHref = /^https?:\/\//i.test(part) ? getSafeExternalUrl(part) : null;
      if (safeHref) {
        return (
          <a
            key={idx}
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="text-indigo-600 dark:text-indigo-400 underline hover:text-indigo-500 break-all inline-flex items-center gap-1"
          >
            {part}
            <ExternalLink className="w-3 h-3 inline shrink-0" />
          </a>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  // Filter students (students only)
  const allStudents = users.filter((u) => u.role === 'student');

  // Find unique course/batch options actually represented in courses/batches lists, or among students (admin/sub-admin fallback only)
  const activeCourses = courses.length > 0
    ? courses
    : currentUser.role === 'instructor'
      ? []
      : (Array.from(new Set(allStudents.map((s) => s.course).filter(Boolean))) as unknown as Course[]);
  
  const getBatchDisplayLabel = (nameOrId: string): string => {
    if (!nameOrId) return '';
    const valLower = nameOrId.toLowerCase().trim();
    if (valLower === 'stb_001' || valLower === 'batch a' || valLower === 'batch-1' || valLower === 'batch_a') return 'stb_001';
    if (valLower === 'stb_002' || valLower === 'batch b' || valLower === 'batch-2' || valLower === 'batch_b') return 'stb_002';
    if (valLower === 'stb_003' || valLower === 'batch c' || valLower === 'batch-3' || valLower === 'batch_c') return 'stb_003';
    if (valLower === 'stb_004' || valLower === 'batch d' || valLower === 'batch-4' || valLower === 'batch_d') return 'stb_004';
    return nameOrId;
  };

  const areBatchesEquivalent = (batchA: string | undefined, batchB: string | undefined): boolean => {
    if (!batchA || !batchB) return false;
    const a = batchA.toLowerCase().trim();
    const b = batchB.toLowerCase().trim();
    if (a === b) return true;
    
    const map: Record<string, string[]> = {
      'stb_001': ['stb_001', 'batch a', 'batch-1', 'batch_a'],
      'stb_002': ['stb_002', 'batch b', 'batch-2', 'batch_b'],
      'stb_003': ['stb_003', 'batch c', 'batch-3', 'batch_c'],
      'stb_004': ['stb_004', 'batch d', 'batch-4', 'batch_d'],
      'batch a': ['stb_001', 'batch a', 'batch-1', 'batch_a'],
      'batch b': ['stb_002', 'batch b', 'batch-2', 'batch_b'],
      'batch c': ['stb_003', 'batch c', 'batch-3', 'batch_c'],
      'batch d': ['stb_004', 'batch d', 'batch-4', 'batch_d'],
    };
    
    return !!(map[a] && map[a].includes(b));
  };

  const activeBatches = React.useMemo(() => {
    // 1. Collect all raw batches. Some can be objects, some strings (if from fallback)
    const rawList: StudentBatch[] = batches.length > 0 
      ? batches 
      : Array.from(new Set(allStudents.map((s) => s.batch).filter(Boolean))).map(
          name => ({ id: name, name, createdDate: '', status: 'ongoing' as const } as StudentBatch)
        );

    // 2. Normalize and filter strictly to only show ongoing batches (status is 'ongoing' or not explicitly completed/upcoming)
    const ongoingBatches = rawList.filter((b) => {
      if (!b) return false;
      
      // If b is an object and has a status, check it
      if (b.status) {
        return b.status === 'ongoing';
      }
      
      // If it has no status, check if it's in the batches list with a non-ongoing status
      const dbMatch = batches.find(db => db.name === b.name || db.id === b.id);
      if (dbMatch && dbMatch.status) {
        return dbMatch.status === 'ongoing';
      }
      
      // Default to true if not explicitly set to completed or upcoming
      return true;
    });

    // 3. Filter these ongoing batches based on the selected course
    if (!selectedCourse) {
      return ongoingBatches.map(b => ({
        ...b,
        name: getBatchDisplayLabel(b.name)
      }));
    }

    const courseObj = courses.find((c) => c.name.toLowerCase() === selectedCourse.toLowerCase());
    const courseBatchNumberVal = courseObj?.batchNumber?.toLowerCase();

    // Collect any batch keys associated with this course from students, assignments, or configurations
    const courseRelatedBatches: string[] = [];
    if (courseBatchNumberVal) {
      courseRelatedBatches.push(courseBatchNumberVal);
    }
    
    allStudents.forEach(s => {
      if (s.course?.toLowerCase() === selectedCourse.toLowerCase() && s.batch) {
        courseRelatedBatches.push(s.batch.toLowerCase());
      }
    });

    assignments.forEach(asg => {
      if (asg.course?.toLowerCase() === selectedCourse.toLowerCase() && asg.batch) {
        courseRelatedBatches.push(asg.batch.toLowerCase());
      }
    });

    const uniqueCourseRelated = Array.from(new Set(courseRelatedBatches));

    // Filter ongoing batches to show ONLY the ones matching any of these keys or equivalents
    const filteredOngoing = ongoingBatches.filter((b) => {
      const bNameLower = b.name.toLowerCase();
      const bIdLower = b.id.toLowerCase();

      return uniqueCourseRelated.some(key => 
        key === bNameLower || 
        key === bIdLower || 
        areBatchesEquivalent(key, bNameLower) || 
        areBatchesEquivalent(key, bIdLower)
      );
    });

    // Fallback: If filteredOngoing is empty, we must show some option rather than empty dropdown so the teacher can assign/view!
    if (filteredOngoing.length === 0) {
      // If the course explicitly has a 'batchNumber' or 'id', construct a clean synthetic option for it
      const targetBatchKey = courseObj?.batchNumber || courseObj?.id || 'stb_001';
      const cleanName = getBatchDisplayLabel(targetBatchKey);
      
      return [{
        id: targetBatchKey,
        name: cleanName,
        createdDate: '',
        status: 'ongoing'
      }];
    }

    return filteredOngoing.map(b => ({
      ...b,
      name: getBatchDisplayLabel(b.name)
    }));
  }, [batches, allStudents, selectedCourse, courses, assignments]);

  // Automatically select first course & batch if not set, or adjust selection if invalid
  React.useEffect(() => {
    if (!selectedCourse && activeCourses.length > 0) {
      setSelectedCourse(activeCourses[0].name);
    }
  }, [activeCourses, selectedCourse]);

  React.useEffect(() => {
    if (activeBatches.length > 0) {
      const isValid = activeBatches.some((b) => b.name === selectedBatch || areBatchesEquivalent(b.name, selectedBatch));
      if (!isValid) {
        setSelectedBatch(activeBatches[0].name);
      }
    } else {
      setSelectedBatch('');
    }
  }, [activeBatches, selectedBatch]);

  const normalizeText = (val?: string | null): string =>
    String(val || '').trim().replace(/\s+/g, ' ').toLowerCase();

  const normalizeKey = (val?: string | null): string =>
    String(val || '').trim().toLowerCase();

  const normalizePhone = (val?: string | null): string =>
    String(val || '').replace(/\D/g, '');

  // Filter students based on selected Course & Batch (and deduplicate duplicate records sharing email/id)
  const filteredStudents = React.useMemo(() => {
    const selectedCourseNorm = (selectedCourse || '').replace(/\.+$/, '').trim().toLowerCase();
    const seenKeys = new Set<string>();
    const list: UserAccount[] = [];
    for (const s of allStudents) {
      const sCourseNorm = (s.course || '').replace(/\.+$/, '').trim().toLowerCase();
      const matchesCourse = sCourseNorm === selectedCourseNorm;
      const matchesBatch = s.batch === selectedBatch || areBatchesEquivalent(s.batch, selectedBatch);
      if (!matchesCourse || !matchesBatch) continue;

      const dedupeKey = normalizeKey(s.email) || normalizeKey(s.id);
      if (dedupeKey && seenKeys.has(dedupeKey)) continue;
      if (dedupeKey) seenKeys.add(dedupeKey);
      list.push(s);
    }
    return list;
  }, [allStudents, selectedCourse, selectedBatch]);

  // Filter assignments based on selected Course & Batch (including 'All' wildcard assignments)
  const matchedAssignments = React.useMemo(
    () =>
      assignments.filter((asg) => {
        const matchesCourse =
          !selectedCourse ||
          !asg.course ||
          asg.course === 'All' ||
          asg.course?.toLowerCase() === selectedCourse?.toLowerCase();
        const matchesBatch =
          !selectedBatch ||
          !asg.batch ||
          asg.batch === 'All' ||
          asg.batch === selectedBatch ||
          areBatchesEquivalent(asg.batch, selectedBatch);
        return matchesCourse && matchesBatch;
      }),
    [assignments, selectedCourse, selectedBatch]
  );

  // Automatically select the first matched assignment if current selection is invalid
  React.useEffect(() => {
    if (matchedAssignments.length > 0) {
      const exists = matchedAssignments.some((a) => a.id === selectedAsgId);
      if (!exists) {
        setSelectedAsgId(matchedAssignments[0].id);
      }
    } else if (selectedAsgId !== '') {
      setSelectedAsgId('');
    }
  }, [matchedAssignments, selectedAsgId]);

  // Retrieve current selected assignment details
  const activeAsg = assignments.find((asg) => asg.id === selectedAsgId);

  const getSubmissionReviewMeta = (submission: StudentSubmission) => {
    const isGraded = submission.status === 'graded';
    const submittedMs = Date.parse(submission.submittedDate);
    const nowMs = Date.now();
    const hoursWaiting = !Number.isNaN(submittedMs) ? Math.max(0, (nowMs - submittedMs) / (1000 * 60 * 60)) : 0;
    const dueMs = activeAsg?.dueDate ? Date.parse(`${activeAsg.dueDate}T23:59:59`) : NaN;
    const isPastDue = !Number.isNaN(dueMs) && nowMs > dueMs;
    const isUrgent = !isGraded && (hoursWaiting >= 48 || isPastDue);

    let waitLabel = 'Just submitted';
    if (hoursWaiting >= 24) {
      const days = Math.floor(hoursWaiting / 24);
      waitLabel = `Waiting ${days}d`;
    } else if (hoursWaiting >= 1) {
      waitLabel = `Waiting ${Math.floor(hoursWaiting)}h`;
    }

    return { isGraded, isUrgent, hoursWaiting, waitLabel };
  };

  const formatSubmittedAt = (rawDate?: string): string => {
    if (!rawDate) return 'Timestamp unavailable';
    const parsed = new Date(rawDate);
    if (Number.isNaN(parsed.getTime())) return 'Timestamp unavailable';
    return parsed.toLocaleString([], {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const findMatchingUserForSubmission = (pool: UserAccount[], sub: StudentSubmission): UserAccount | undefined => {
    const subId = normalizeKey(sub.studentId);
    const subEmail = normalizeKey(sub.studentEmail);
    const subUsername = normalizeKey(sub.studentUsername);
    const subUid = normalizeKey(sub.studentUniversalId);
    const subName = normalizeText(sub.studentName);

    return (
      pool.find((u) => subId && normalizeKey(u.id) === subId) ||
      pool.find((u) => {
        const uEmail = normalizeKey(u.email);
        return Boolean(uEmail) && (uEmail === subEmail || uEmail === subId || uEmail === subName);
      }) ||
      pool.find((u) => {
        const uUid = normalizeKey(u.universalId);
        return Boolean(uUid) && (uUid === subUid || uUid === subId);
      }) ||
      pool.find((u) => {
        const uUsername = normalizeKey(u.username);
        return Boolean(uUsername) && (uUsername === subUsername || uUsername === subId || uUsername === subName);
      }) ||
      pool.find((u) => Boolean(subName) && normalizeText(u.name) === subName)
    );
  };

  // Calculate who has submitted and who has not:
  // ALWAYS render every submission recorded on activeAsg (never drop submissions due to cohort/id drift).
  const submittedSubmissions = activeAsg && Array.isArray(activeAsg.submissions) ? activeAsg.submissions : [];
  const submissionEntriesWithMeta = submittedSubmissions
    .map((submission) => {
      const matchedAnyUser = findMatchingUserForSubmission(users, submission);
      let matchedStudent = findMatchingUserForSubmission(allStudents, submission);
      if (!matchedStudent && matchedAnyUser) {
        const linkedEmail = normalizeKey(matchedAnyUser.email);
        const linkedUid = normalizeKey(matchedAnyUser.universalId);
        const linkedUsername = normalizeKey(matchedAnyUser.username);
        const linkedPhone = normalizePhone(matchedAnyUser.phone);
        const linkedName = normalizeText(matchedAnyUser.name);
        matchedStudent = allStudents.find(
          (s) =>
            (linkedEmail && normalizeKey(s.email) === linkedEmail) ||
            (linkedUid && normalizeKey(s.universalId) === linkedUid) ||
            (linkedUsername && normalizeKey(s.username) === linkedUsername) ||
            (linkedPhone.length >= 7 && normalizePhone(s.phone) === linkedPhone) ||
            (linkedName && normalizeText(s.name) === linkedName)
        );
      }

      const displayStudent: UserAccount = matchedStudent || matchedAnyUser || {
        id: submission.studentId,
        name: submission.studentName || 'Student',
        email: submission.studentEmail || submission.studentId,
        role: 'student',
        course: activeAsg?.course,
        batch: activeAsg?.batch,
        joinedDate: submission.submittedDate || '',
      };
      return {
        student: displayStudent,
        matchedAnyUser,
        submission,
        meta: getSubmissionReviewMeta(submission),
      };
    })
    .sort((a, b) => {
      // Pending urgent feedback first, then regular pending (oldest first), then graded (newest first)
      if (a.meta.isGraded !== b.meta.isGraded) return a.meta.isGraded ? 1 : -1;
      if (a.meta.isUrgent !== b.meta.isUrgent) return a.meta.isUrgent ? -1 : 1;
      if (!a.meta.isGraded) return b.meta.hoursWaiting - a.meta.hoursWaiting;
      return Date.parse(b.submission.submittedDate || '') - Date.parse(a.submission.submittedDate || '');
    });

  const submissionEntries = submissionEntriesWithMeta.map(({ student, submission, meta }) => ({
    student,
    submission,
    meta,
  }));

  const pendingReviewCount = submissionEntries.filter((e) => !e.meta.isGraded).length;
  const urgentFeedbackCount = submissionEntries.filter((e) => e.meta.isUrgent).length;
  const gradedCount = submissionEntries.filter((e) => e.meta.isGraded).length;
  const visibleSubmissionEntries = submissionEntries.filter((e) => {
    if (filterOption === 'all') return true;
    if (reviewStatusFilter === 'pending') return !e.meta.isGraded;
    if (reviewStatusFilter === 'graded') return e.meta.isGraded;
    return true;
  });

  const submittedStudentIds = new Set<string>();
  const submittedStudentEmails = new Set<string>();
  const submittedStudentUsernames = new Set<string>();
  const submittedStudentUniversalIds = new Set<string>();
  const submittedStudentPhones = new Set<string>();
  const submittedStudentNames = new Set<string>();

  for (const { student, matchedAnyUser, submission } of submissionEntriesWithMeta) {
    const addId = (v?: string | null) => {
      const k = normalizeKey(v);
      if (k) submittedStudentIds.add(k);
    };
    const addEmail = (v?: string | null) => {
      const k = normalizeKey(v);
      if (k) submittedStudentEmails.add(k);
    };
    const addUsername = (v?: string | null) => {
      const k = normalizeKey(v);
      if (k) submittedStudentUsernames.add(k);
    };
    const addUid = (v?: string | null) => {
      const k = normalizeKey(v);
      if (k) submittedStudentUniversalIds.add(k);
    };
    const addPhone = (v?: string | null) => {
      const p = normalizePhone(v);
      if (p.length >= 7) submittedStudentPhones.add(p);
    };
    const addName = (v?: string | null) => {
      const n = normalizeText(v);
      if (n) submittedStudentNames.add(n);
    };

    addId(submission.studentId);
    if ((submission.studentId || '').includes('@')) addEmail(submission.studentId);
    addEmail(submission.studentEmail);
    addUsername(submission.studentUsername);
    addUid(submission.studentUniversalId);
    addName(submission.studentName);

    addId(student.id);
    addEmail(student.email);
    addUsername(student.username);
    addUid(student.universalId);
    addPhone(student.phone);
    addName(student.name);

    if (matchedAnyUser) {
      addId(matchedAnyUser.id);
      addEmail(matchedAnyUser.email);
      addUsername(matchedAnyUser.username);
      addUid(matchedAnyUser.universalId);
      addPhone(matchedAnyUser.phone);
      addName(matchedAnyUser.name);
    }
  }

  // Students who haven't submitted
  const notSubmittedStudents = filteredStudents.filter((s) => {
    const sId = normalizeKey(s.id);
    const sEmail = normalizeKey(s.email);
    const sUsername = normalizeKey(s.username);
    const sUid = normalizeKey(s.universalId);
    const sPhone = normalizePhone(s.phone);
    const sName = normalizeText(s.name);

    if (sId && submittedStudentIds.has(sId)) return false;
    if (sEmail && submittedStudentEmails.has(sEmail)) return false;
    if (sUsername && submittedStudentUsernames.has(sUsername)) return false;
    if (sUid && submittedStudentUniversalIds.has(sUid)) return false;
    if (sPhone.length >= 7 && submittedStudentPhones.has(sPhone)) return false;
    if (sName && submittedStudentNames.has(sName)) return false;
    return true;
  });
  const totalCohortCount = submissionEntries.length + notSubmittedStudents.length;

  // Handle grade submission
  const handleGradeSubmission = (submissionId: string) => {
    if (!activeAsg) return;

    setAssignments((prev) =>
      prev.map((asg) => {
        if (asg.id === activeAsg.id) {
          const updatedSubmissions = asg.submissions.map((sub) => {
            if (sub.id === submissionId) {
              return {
                ...sub,
                score: inlineScore,
                feedback: inlineFeedback,
                status: 'graded' as const,
              };
            }
            return sub;
          });
          return {
            ...asg,
            submissions: updatedSubmissions,
          };
        }
        return asg;
      })
    );

    showNotification('Grade and feedback saved successfully!', 'success');
    setGradingSubId(null);
  };

  // Trigger inline grading mode
  const startGrading = (sub: StudentSubmission, maxPoints: number) => {
    setGradingSubId(sub.id);
    setInlineScore(sub.score ?? maxPoints);
    setInlineFeedback(sub.feedback ?? '');
  };

  const notificationTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (notificationTimerRef.current !== null) {
        window.clearTimeout(notificationTimerRef.current);
      }
    };
  }, []);

  // Helper notice
  const showNotification = (message: string, type: 'success' | 'info') => {
    if (notificationTimerRef.current !== null) {
      window.clearTimeout(notificationTimerRef.current);
    }
    setNotification({ message, type });
    notificationTimerRef.current = window.setTimeout(() => {
      setNotification(null);
      notificationTimerRef.current = null;
    }, 4000);
  };

  // Simulated Reminder Dispatch
  const sendReminderEmail = (student: UserAccount) => {
    if (!activeAsg) return;
    setSendingReminderId(student.id);

    // Simulate async email delivery API
    setTimeout(() => {
      setSendingReminderId(null);
      showNotification(`Reminder alert check successfully dispatched to ${student.name}'s mailbox!`, 'success');
    }, 1200);
  };

  return (
    <div className="space-y-6" id="assignment-submission-tracker">
      {/* Toast Announcement */}
      <AnimatePresence mode="popLayout">
        {notification && (
          <motion.div
            key={`${notification.type}-${notification.message}`}
            {...TOAST_SPRING_MOTION}
            className={`fixed top-4 right-4 z-[150] flex items-center gap-2.5 px-4 py-3 rounded-xl border text-xs font-medium shadow-lg backdrop-blur-md ${
              notification.type === 'success' 
                ? 'bg-emerald-50/95 text-emerald-800 border-emerald-200 dark:bg-emerald-950/90 dark:text-emerald-300 dark:border-emerald-800' 
                : 'bg-indigo-50/95 text-indigo-800 border-indigo-200 dark:bg-[#0F0F11]/95 dark:text-indigo-300 dark:border-white/10'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
            <span>{notification.message}</span>
            <button
              type="button"
              onClick={() => setNotification(null)}
              className="ml-1 p-0.5 rounded-md opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Banner */}
      <div className="bg-white dark:bg-[#070708] rounded-lg border border-slate-200 dark:border-white/10 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 font-sans">
        <div>
          <span className="text-xs bg-amber-500/10 text-amber-700 px-2.5 py-0.5 rounded font-bold uppercase select-none tracking-wider">
            Curriculum Management
          </span>
          <h1 className="text-xl md:text-2xl font-bold text-slate-850 dark:text-white mt-2 mb-1 tracking-tight">
            Assignment Submission Tracker
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
            Select course and student batch parameters below to verify who has turned in their homework assignments, grade submitted files, or coordinate overdue warnings.
          </p>
        </div>
      </div>

      {/* Control Selection Panel */}
      <div className="bg-white dark:bg-[#070708] rounded-lg border border-slate-200 dark:border-white/10 p-5 font-sans">
        <h2 className="text-sm font-bold text-slate-800 dark:text-zinc-200 mb-3 border-b border-slate-150 dark:border-white/5 pb-2">Filter Parameters</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          
          {/* Select Course */}
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-slate-705 dark:text-slate-300 block">Course Track</label>
            <select
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F0F11] rounded-md border border-slate-300 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-amber-500 text-slate-800 dark:text-gray-200"
            >
              {activeCourses.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Select Batch */}
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-slate-705 dark:text-slate-300 block">Class Cohort / Batch</label>
            <select
              value={selectedBatch}
              onChange={(e) => setSelectedBatch(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F0F11] rounded-md border border-slate-300 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-amber-500 text-slate-800 dark:text-gray-200"
            >
              <option value="">-- Choose Cohort --</option>
              {activeBatches.map((b) => (
                <option key={b.id} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          {/* Select Assignment */}
          <div className="space-y-1.5">
            <label className="text-sm font-semibold text-slate-750 dark:text-slate-300 block">Target Homework Assignment</label>
            {matchedAssignments.length === 0 ? (
              <div className="text-sm text-rose-500 bg-rose-500/5 border border-rose-200 dark:border-rose-900/30 px-3 py-2 rounded-md font-medium">
                No active assignments for this selection.
              </div>
            ) : (
              <select
                value={selectedAsgId}
                onChange={(e) => setSelectedAsgId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0F0F11] rounded-md border border-slate-300 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-amber-500 text-slate-800 dark:text-gray-200"
              >
                <option value="">-- Choose Assignment --</option>
                {matchedAssignments.map((asg) => (
                  <option key={asg.id} value={asg.id}>
                    {asg.title} (Due: {asg.dueDate})
                  </option>
                ))}
              </select>
            )}
          </div>

        </div>
      </div>

      {/* Main Analysis Content */}
      {!activeAsg ? (
        <div className="bg-white dark:bg-[#070708] rounded-lg border border-dashed border-slate-300 dark:border-white/10 p-12 text-center text-slate-400 font-sans">
          <ClipboardList className="w-12 h-12 text-slate-300 dark:text-slate-750 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-700 dark:text-white mb-1">No Active Assignment Selected</h3>
          <p className="text-sm text-slate-500 max-w-sm mx-auto">
            Please publish an assignment under the "Assignment Pipeline" or change the Course / Batch selections above to render active student submissions.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 font-sans">
          
          {/* Info Card on Assignment */}
          <div className="lg:col-span-1 space-y-6">
            <div className="bg-white dark:bg-[#070708] rounded-lg border border-slate-200 dark:border-white/10 shadow-xs p-5 space-y-4">
              <div>
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Assignment Info</h3>
                <h2 className="text-base font-bold text-slate-850 dark:text-white leading-tight">{activeAsg.title}</h2>
              </div>

              <div className="text-sm text-slate-600 dark:text-slate-300 space-y-3 pt-2">
                {activeAsg.questionType === 'dsa' ? (
                  <div className="space-y-3">
                    <div className="bg-amber-500/5 dark:bg-amber-500/[0.02] border border-amber-500/20 rounded-xl p-4 space-y-3">
                      <div className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400 font-bold uppercase tracking-wider">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                        DSA Coding Problem
                      </div>
                      <div className="text-xs text-slate-700 dark:text-zinc-200 leading-relaxed font-sans whitespace-pre-wrap break-words">
                        {activeAsg.dsaQuestion || activeAsg.description}
                      </div>
                      {activeAsg.dsaConstraints && (
                        <div className="pt-2 border-t border-slate-200/50 dark:border-white/5">
                          <span className="text-[10px] font-bold text-slate-400 dark:text-gray-500 uppercase block tracking-widest mb-1">Constraints:</span>
                          <span className="font-mono text-[11px] text-slate-600 dark:text-zinc-400 block whitespace-pre-line bg-slate-50 dark:bg-black/20 p-2 rounded">
                            {activeAsg.dsaConstraints}
                          </span>
                        </div>
                      )}
                      {activeAsg.dsaTestCases && (
                        <div className="pt-2 border-t border-slate-200/50 dark:border-white/5">
                          <span className="text-[10px] font-bold text-slate-400 dark:text-gray-500 uppercase block tracking-widest mb-1">Sample Test Cases:</span>
                          <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 block whitespace-pre-line bg-slate-50 dark:bg-black/20 p-2 rounded">
                            {activeAsg.dsaTestCases}
                          </span>
                        </div>
                      )}
                      {activeAsg.dsaTemplateCode && (
                        <div className="pt-2 border-t border-slate-200/50 dark:border-white/5">
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-[10px] font-bold text-slate-400 dark:text-gray-500 uppercase tracking-widest">Starter Template:</span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(activeAsg.dsaTemplateCode || '');
                                showNotification('Starter code copied to clipboard!', 'success');
                              }}
                              className="text-[10px] bg-slate-100 hover:bg-slate-200 dark:bg-white/5 dark:hover:bg-white/10 text-slate-600 dark:text-zinc-300 font-bold px-2 py-0.5 rounded transition cursor-pointer"
                            >
                              Copy Code
                            </button>
                          </div>
                          <pre className="font-mono text-[10px] text-slate-500 dark:text-zinc-300 block bg-slate-50 dark:bg-black/20 p-2.5 rounded overflow-x-auto border border-slate-200/40 dark:border-white/5 max-h-40">
                            <code>{activeAsg.dsaTemplateCode}</code>
                          </pre>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="leading-relaxed bg-slate-50 dark:bg-[#0f0f11] p-3 rounded border border-slate-200 dark:border-white/5 whitespace-pre-wrap break-words text-slate-700 dark:text-slate-200 font-sans">
                    {activeAsg.description}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="bg-slate-50 dark:bg-[#0f0f11]/50 p-2.5 rounded border border-slate-200 dark:border-white/5">
                    <span className="text-xs text-slate-405 dark:text-gray-500 uppercase block font-semibold">Max Score</span>
                    <span className="text-sm font-bold text-slate-800 dark:text-gray-200">{activeAsg.maxPoints} Points</span>
                  </div>
                  <div className="bg-slate-50 dark:bg-[#0f0f11]/50 p-2.5 rounded border border-slate-200 dark:border-white/5">
                    <span className="text-xs text-slate-405 dark:text-gray-500 uppercase block font-semibold">Due Date</span>
                    <span className="text-sm font-bold text-slate-800 dark:text-gray-200 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-amber-500" />
                      {activeAsg.dueDate}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-2 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Class Cohort:</span>
                    <span className="font-semibold text-slate-800 dark:text-gray-200">{activeAsg.batch}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Curriculum Course:</span>
                    <span className="font-semibold text-slate-800 dark:text-gray-200 truncate max-w-[150px]" title={activeAsg.course}>{activeAsg.course}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500">Assigned By:</span>
                    <span className="font-semibold text-slate-800 dark:text-gray-200">{activeAsg.instructorName}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* General metrics summary */}
            <div className="bg-white dark:bg-[#070708] rounded-lg border border-slate-200 dark:border-white/10 shadow-xs p-5">
              <h3 className="text-xs font-bold text-slate-450 uppercase tracking-widest mb-3">Participation Rates</h3>
              
              <div className="flex items-center gap-4">
                <div className="relative w-16 h-16 flex-shrink-0">
                  <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                    <path
                      className="text-slate-100 dark:text-white/5"
                      strokeWidth="3"
                      stroke="currentColor"
                      fill="none"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    />
                    <path
                      className="text-amber-550"
                      strokeWidth="3.5"
                      strokeDasharray={`${totalCohortCount > 0 ? (submissionEntries.length / totalCohortCount) * 100 : 0}, 100`}
                      strokeLinecap="square"
                      stroke="currentColor"
                      fill="none"
                      d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center text-sm font-bold text-slate-800 dark:text-gray-200">
                    {totalCohortCount > 0
                      ? Math.round((submissionEntries.length / totalCohortCount) * 100)
                      : 0}%
                  </div>
                </div>

                <div className="text-sm text-slate-500 space-y-1 flex-1">
                  <div className="flex justify-between">
                    <span>Enrolled:</span>
                    <strong className="text-slate-850 dark:text-white">{totalCohortCount}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Submitted:</span>
                    <strong className="text-emerald-600">{submissionEntries.length}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Needs Feedback:</span>
                    <strong className={urgentFeedbackCount > 0 ? 'text-rose-600' : 'text-amber-600'}>{pendingReviewCount}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Graded:</span>
                    <strong className="text-emerald-600">{gradedCount}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Not Submitted:</span>
                    <strong className="text-rose-500">{notSubmittedStudents.length}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Submission and Non-submission list toggle option */}
          <div className="lg:col-span-2 space-y-4">
            
            {/* Folder Toggle Buttons */}
            <div className="flex bg-slate-50 dark:bg-[#070708] p-1 rounded-md border border-slate-200 dark:border-white/10 gap-2">
              <button
                type="button"
                onClick={() => {
                  setFilterOption('submitted');
                  setReviewStatusFilter('all');
                }}
                className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded transition cursor-pointer ${
                  filterOption === 'submitted'
                    ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-white/10'
                    : 'text-slate-505 dark:text-gray-400 hover:text-slate-800 dark:hover:text-gray-200'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-550" />
                Submitted ({submissionEntries.length})
              </button>

              <button
                type="button"
                onClick={() => {
                  setFilterOption('not-submitted');
                  setReviewStatusFilter('all');
                }}
                className={`flex-1 flex items-center justify-center gap-2 py-2 text-sm font-medium rounded transition cursor-pointer ${
                  filterOption === 'not-submitted'
                    ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs border border-slate-200 dark:border-white/10'
                    : 'text-slate-505 dark:text-gray-400 hover:text-slate-800 dark:hover:text-gray-200'
                }`}
              >
                <AlertCircle className="w-4 h-4 text-rose-500" />
                Who Haven't Submitted ({notSubmittedStudents.length})
              </button>
            </div>

            {/* Unified Filter Bar: Submission Status & Grading Queue */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-[#070708] px-3 py-2 rounded-md border border-slate-200 dark:border-white/10">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setFilterOption('all');
                    setReviewStatusFilter('all');
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition cursor-pointer ${
                    filterOption === 'all'
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-zinc-400 hover:bg-slate-200/60 dark:hover:bg-white/5'
                  }`}
                >
                  All ({totalCohortCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilterOption('submitted');
                    setReviewStatusFilter('all');
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                    filterOption === 'submitted' && reviewStatusFilter === 'all'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-500/20'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-indigo-500" />
                  Submitted ({submissionEntries.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilterOption('not-submitted');
                    setReviewStatusFilter('all');
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                    filterOption === 'not-submitted'
                      ? 'bg-rose-600 text-white'
                      : 'bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-rose-500" />
                  Not Submitted ({notSubmittedStudents.length})
                </button>

                <span className="h-4 w-px bg-slate-200 dark:bg-white/10 mx-0.5 hidden sm:inline-block" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() => {
                    setFilterOption('submitted');
                    setReviewStatusFilter('pending');
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                    filterOption === 'submitted' && reviewStatusFilter === 'pending'
                      ? 'bg-amber-600 text-white'
                      : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${urgentFeedbackCount > 0 ? 'bg-rose-500 animate-pulse' : 'bg-amber-500'}`} />
                  Needs Feedback ({pendingReviewCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilterOption('submitted');
                    setReviewStatusFilter('graded');
                  }}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                    filterOption === 'submitted' && reviewStatusFilter === 'graded'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Graded ({gradedCount})
                </button>
              </div>

              {urgentFeedbackCount > 0 && (
                <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {urgentFeedbackCount} urgent {urgentFeedbackCount === 1 ? 'review' : 'reviews'} (&ge;48h or past due)
                </span>
              )}
            </div>

            {/* Rendering matching lists */}
            {filterOption !== 'not-submitted' && (
              <div className="space-y-3">
                {filterOption === 'all' && visibleSubmissionEntries.length > 0 && notSubmittedStudents.length > 0 && (
                  <div className="flex items-center justify-between pt-1">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                      Submitted ({visibleSubmissionEntries.length})
                    </h4>
                  </div>
                )}

                {filterOption === 'submitted' && visibleSubmissionEntries.length === 0 ? (
                  <div className="bg-white dark:bg-[#070708] rounded-lg border border-slate-200/80 dark:border-white/10 p-10 text-center text-slate-400">
                    <CheckCircle2 className="w-10 h-10 text-slate-350 dark:text-slate-700 mx-auto mb-2.5" />
                    <p className="text-sm font-medium">
                      {submissionEntries.length === 0
                        ? 'No students in this cohort have submitted this assignment yet.'
                        : reviewStatusFilter === 'pending'
                        ? 'All submitted assignments have already been graded!'
                        : 'No graded submissions match this filter yet.'}
                    </p>
                  </div>
                ) : (
                  visibleSubmissionEntries.map(({ student, submission, meta }) => {
                    const isGradingNow = gradingSubId === submission.id;
                    const isAnswerExpanded = Boolean(expandedAnswerIds[submission.id]);
                    const safeLinkUrl = getSafeExternalUrl(submission.fileUrn);
                    const safeDataUrl = getSafeDataUrl(submission.fileDataUrl);
                    const previewAttachment = resolvePreviewAttachment(
                      submission,
                      student.name,
                      safeLinkUrl,
                      safeDataUrl
                    );

                    const cardBorderTone = meta.isGraded
                      ? 'border-slate-200 dark:border-white/10 border-l-4 border-l-emerald-500'
                      : meta.isUrgent
                      ? 'border-rose-200 dark:border-rose-500/30 border-l-4 border-l-rose-500 bg-rose-500/[0.015]'
                      : 'border-amber-200 dark:border-amber-500/30 border-l-4 border-l-amber-500 bg-amber-500/[0.015]';

                    const avatarTone = meta.isGraded
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : meta.isUrgent
                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300';

                    return (
                      <div
                        key={submission.id || student.id}
                        className={`bg-white dark:bg-[#070708] p-5 rounded-lg border shadow-xs space-y-4 transition-colors ${cardBorderTone}`}
                      >
                        {/* Student avatar and layout */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-white/10">
                          <div className="flex items-center gap-3">
                            <div className={`w-9 h-9 rounded font-bold text-sm flex items-center justify-center shrink-0 ${avatarTone}`}>
                              {student.name.charAt(0)}
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="text-sm font-bold text-slate-900 dark:text-white">{student.name}</h4>
                                {meta.isUrgent && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-rose-600 text-white">
                                    <AlertTriangle className="w-3 h-3" /> Urgent Feedback
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-400">
                                {student.email}
                                {student.batch ? ` • Batch: ${student.batch}` : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              title={submission.submittedDate ? new Date(submission.submittedDate).toLocaleString() : undefined}
                              className="text-xs text-slate-600 dark:text-zinc-300 flex items-center gap-1.5 bg-slate-50 dark:bg-white/5 py-1 px-2.5 rounded border border-slate-200 dark:border-white/10"
                            >
                              <Clock className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                              <span className="font-semibold text-slate-500 dark:text-zinc-400">Submitted At:</span>
                              <span className="font-medium text-slate-800 dark:text-zinc-100">
                                {formatSubmittedAt(submission.submittedDate)}
                              </span>
                            </span>

                            {meta.isGraded ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300 py-1 px-2.5 rounded border border-emerald-300/70 dark:border-emerald-500/30">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                Graded • {submission.score}/{activeAsg.maxPoints} pts
                              </span>
                            ) : meta.isUrgent ? (
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-rose-100 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300 py-1 px-2.5 rounded border border-rose-300 dark:border-rose-500/30">
                                <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
                                Pending Review • {meta.waitLabel}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 py-1 px-2.5 rounded border border-amber-300 dark:border-amber-500/30">
                                <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                Pending Review • {meta.waitLabel}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Submission Deliverables Answer contents */}
                        <div className="space-y-3">
                          <div className="text-sm text-slate-650 dark:text-slate-400">
                            <div className="flex items-center justify-between gap-2 mb-1.5">
                              <p className="text-xs uppercase font-bold text-slate-500 tracking-wider">Student Written Answer / Code:</p>
                              {submission.answerText && (
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard.writeText(submission.answerText || '');
                                      showNotification('Student answer copied to clipboard.', 'info');
                                    }}
                                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                                  >
                                    <Copy className="w-3 h-3" /> Copy
                                  </button>
                                  {submission.answerText.length > 260 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedAnswerIds((prev) => ({ ...prev, [submission.id]: !isAnswerExpanded }))
                                      }
                                      className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-0.5 cursor-pointer"
                                    >
                                      {isAnswerExpanded ? (
                                        <>
                                          Collapse <ChevronUp className="w-3 h-3" />
                                        </>
                                      ) : (
                                        <>
                                          View Full Answer <ChevronDown className="w-3 h-3" />
                                        </>
                                      )}
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                            {submission.answerText ? (
                              <div
                                className={`p-3.5 bg-slate-50 dark:bg-[#0F0F11] rounded border border-slate-200 dark:border-white/5 text-slate-800 dark:text-gray-200 whitespace-pre-wrap break-words leading-relaxed font-mono text-xs ${
                                  isAnswerExpanded ? '' : 'max-h-60 overflow-y-auto'
                                }`}
                              >
                                {renderTextWithLinks(submission.answerText)}
                              </div>
                            ) : (
                              <p className="italic text-slate-400 text-xs">No written text answer provided.</p>
                            )}
                          </div>

                          {(submission.fileUrn || safeDataUrl) && (
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 bg-blue-500/5 rounded-lg border border-blue-200/70 dark:border-blue-500/20">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="text-[10px] text-blue-700 dark:text-blue-300 font-bold bg-blue-100 dark:bg-blue-500/20 px-2 py-0.5 rounded uppercase shrink-0">
                                  {previewAttachment?.kind === 'image'
                                    ? 'Image'
                                    : previewAttachment?.kind === 'pdf'
                                    ? 'PDF'
                                    : safeLinkUrl
                                    ? 'Link'
                                    : 'File'}
                                </span>
                                {previewAttachment?.kind === 'image' ? (
                                  <ImageIcon className="w-4 h-4 text-blue-500 shrink-0" />
                                ) : (
                                  <FileText className="w-4 h-4 text-blue-500 shrink-0" />
                                )}
                                {previewAttachment ? (
                                  safeLinkUrl ? (
                                    <a
                                      href={safeLinkUrl}
                                      onClick={(e) => {
                                        e.preventDefault();
                                        setPreviewFile(previewAttachment);
                                      }}
                                      title="Click to preview inside dashboard"
                                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline break-all text-left cursor-pointer"
                                    >
                                      {submission.fileUrn}
                                    </a>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setPreviewFile(previewAttachment)}
                                      title="Click to preview inside dashboard"
                                      className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline break-all text-left cursor-pointer"
                                    >
                                      {submission.fileUrn || 'Uploaded attachment'}
                                      {submission.fileSize ? ` (${Math.max(1, Math.round(submission.fileSize / 1024))} KB)` : ''}
                                    </button>
                                  )
                                ) : safeLinkUrl ? (
                                  <a
                                    href={safeLinkUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline break-all"
                                  >
                                    {submission.fileUrn}
                                  </a>
                                ) : (
                                  <span className="text-xs font-medium text-slate-700 dark:text-gray-200 break-all">
                                    {submission.fileUrn || 'Uploaded attachment'}
                                    {submission.fileSize ? ` (${Math.max(1, Math.round(submission.fileSize / 1024))} KB)` : ''}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                {previewAttachment && (
                                  <button
                                    type="button"
                                    onClick={() => setPreviewFile(previewAttachment)}
                                    className="px-2.5 py-1 text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white rounded flex items-center gap-1 transition cursor-pointer"
                                  >
                                    <Eye className="w-3 h-3" /> Preview
                                  </button>
                                )}
                                {safeLinkUrl && (
                                  <a
                                    href={safeLinkUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2.5 py-1 text-[11px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded flex items-center gap-1 transition"
                                  >
                                    <ExternalLink className="w-3 h-3" /> Open Link
                                  </a>
                                )}
                                {safeDataUrl && (
                                  <a
                                    href={safeDataUrl}
                                    download={submission.fileUrn || 'student_submission'}
                                    className="px-2.5 py-1 text-[11px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded flex items-center gap-1 transition"
                                  >
                                    <Download className="w-3 h-3" /> Download File
                                  </a>
                                )}
                                {submission.fileUrn && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard.writeText(submission.fileUrn || '');
                                      showNotification('File reference/link copied to clipboard.', 'info');
                                    }}
                                    className="px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-zinc-300 bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded hover:bg-slate-50 cursor-pointer flex items-center gap-1"
                                  >
                                    <Copy className="w-3 h-3" /> Copy
                                  </button>
                                )}
                              </div>
                            </div>
                          )}

                          {submission.recordedVideoUrl && (
                            <div className="flex items-center gap-2 p-2 bg-rose-500/5 rounded border border-rose-100 dark:border-rose-500/10 max-w-sm">
                              <span className="text-xs text-rose-600 font-bold bg-rose-100 dark:bg-rose-500/20 px-1.5 py-0.5 rounded">VIDEO</span>
                              <a href={submission.recordedVideoUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-rose-600 dark:text-rose-400 hover:underline truncate">View Session Recording</a>
                            </div>
                          )}

                          {/* Render Feedback if graded and not actively grading */}
                          {submission.status === 'graded' && !isGradingNow && (
                            <div className="p-3 bg-indigo-50/50 dark:bg-indigo-500/5 border border-indigo-150 dark:border-indigo-500/10 rounded space-y-1 mt-2">
                              <p className="text-xs font-semibold text-slate-700 dark:text-indigo-300 flex items-center gap-1">
                                <MessageSquare className="w-3.5 h-3.5" /> Instructor Evaluation Feedback:
                              </p>
                              <p className="text-xs text-slate-600 dark:text-gray-300 leading-relaxed italic">
                                "{submission.feedback || 'No comments logged.'}"
                              </p>
                            </div>
                          )}

                          {/* Proctoring Logs Section */}
                          {submission.proctoringLogs && submission.proctoringLogs.length > 0 && (
                            <div className="p-4 bg-rose-500/5 border border-rose-500/10 rounded-xl space-y-3 mt-3">
                              <div className="flex items-center justify-between">
                                <h5 className="text-xs font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
                                  <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                                  🛡️ Anti-Cheat Proctoring Logs
                                </h5>
                                <span className="text-[10px] font-mono text-rose-500 bg-rose-500/10 px-2 py-0.5 rounded-full font-bold">
                                  {submission.proctoringLogs.length} incident(s) flagged
                                </span>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {/* Video playback preview */}
                                <div className="space-y-1.5">
                                  <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Recorded Session Video Feed</p>
                                  <div className="relative aspect-video rounded-lg overflow-hidden border border-rose-500/15 bg-zinc-950 flex flex-col items-center justify-center text-center group">
                                    {playingVideoSubId === submission.id ? (
                                      <div className="absolute inset-0 w-full h-full bg-black">
                                        <video
                                          src={
                                            (submission.recordedVideoUrl && (submission.recordedVideoUrl.startsWith('blob:') || submission.recordedVideoUrl.startsWith('data:')))
                                              ? submission.recordedVideoUrl
                                              : 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4'
                                          }
                                          controls
                                          autoPlay
                                          loop
                                          playsInline
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => setPlayingVideoSubId(null)}
                                          className="absolute top-2 right-2 bg-black/75 hover:bg-black/95 text-white px-2 py-1 rounded font-mono text-[9px] font-bold z-10 transition cursor-pointer"
                                        >
                                          ✕ Close
                                        </button>
                                      </div>
                                    ) : (
                                      <>
                                        <div 
                                          className="absolute inset-0 bg-gradient-to-br from-rose-950/20 to-zinc-900/90 flex items-center justify-center cursor-pointer z-5"
                                          onClick={() => setPlayingVideoSubId(submission.id)}
                                        >
                                          <div className="w-10 h-10 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-lg transition transform group-hover:scale-105">
                                            {/* Play icon */}
                                            <svg className="w-5 h-5 fill-current pl-0.5" viewBox="0 0 24 24">
                                              <path d="M8 5v14l11-7z"/>
                                            </svg>
                                          </div>
                                        </div>
                                        
                                        {/* Flashing badge */}
                                        <div className="absolute top-2 left-2 flex items-center gap-1 bg-black/60 px-2 py-0.5 rounded font-mono text-[9px] font-bold text-rose-500 z-5">
                                          <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-pulse" />
                                          RECORDING PLAYBACK
                                        </div>

                                        <div className="absolute bottom-2 inset-x-2 text-center pointer-events-none z-5">
                                          <p className="text-[10px] font-bold text-rose-300">
                                            {submission.recordedVideoUrl && (submission.recordedVideoUrl.startsWith('blob:') || submission.recordedVideoUrl.startsWith('data:')) ? 'recorded_session.webm' : 'proctor_rec_stream.mp4'}
                                          </p>
                                          <p className="text-[9px] text-zinc-400 mt-0.5">Click to verify candidate's identity & movement</p>
                                        </div>
                                      </>
                                    )}
                                  </div>
                                </div>

                                {/* Incident logs list */}
                                <div className="space-y-1.5">
                                  <p className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Incident Log Stream</p>
                                  <div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar font-mono text-[10px]">
                                    {submission.proctoringLogs.map((log: any) => (
                                      <div key={log.id} className="p-2 rounded bg-white dark:bg-[#121215] border border-rose-500/10 space-y-1">
                                        <div className="flex justify-between text-zinc-500">
                                          <span className="font-bold text-rose-600 dark:text-rose-400">{log.type.toUpperCase()}</span>
                                          <span>{log.timestamp}</span>
                                        </div>
                                        <p className="text-slate-700 dark:text-zinc-300 leading-normal">{log.message}</p>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Inline Grading Form toggling */}
                        {isGradingNow ? (
                          <div className="p-4 bg-slate-50 dark:bg-[#0f0f11] rounded border border-slate-200 dark:border-white/10 space-y-3 mt-3 animate-fadeIn">
                            <h5 className="text-sm font-bold text-slate-700 dark:text-white uppercase tracking-wider">Evaluate Submission</h5>
                            
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              {/* Score selector */}
                              <div className="sm:col-span-1 space-y-1">
                                <label className="text-xs font-semibold text-slate-500 block">Marks/Points Given</label>
                                <input
                                  type="number"
                                  min="0"
                                  max={activeAsg.maxPoints}
                                  value={inlineScore}
                                  onChange={(e) => setInlineScore(Math.min(activeAsg.maxPoints, Math.max(0, Number(e.target.value))))}
                                  className="w-full px-2.5 py-1.5 text-sm bg-white dark:bg-[#070708] border border-slate-300 dark:border-white/10 rounded text-slate-800 dark:text-slate-100 focus:outline-none"
                                />
                                <span className="text-xs text-slate-400 font-medium">Max Allowed: {activeAsg.maxPoints}</span>
                              </div>
                              
                              {/* Feedback text */}
                              <div className="sm:col-span-2 space-y-1">
                                <label className="text-xs font-semibold text-slate-500 block">Feedback / Comments</label>
                                <input
                                  type="text"
                                  placeholder="Great job! Excellent layout structure..."
                                  value={inlineFeedback}
                                  onChange={(e) => setInlineFeedback(e.target.value)}
                                  className="w-full px-2.5 py-1.5 text-sm bg-white dark:bg-[#070708] border border-slate-300 dark:border-white/10 rounded text-slate-800 dark:text-slate-100 focus:outline-none"
                                />
                              </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setGradingSubId(null)}
                                className="px-3 py-1.5 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5 rounded transition cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => handleGradeSubmission(submission.id)}
                                className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded transition shadow-xs cursor-pointer"
                              >
                                Save Review
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex justify-end pt-2">
                            <button
                              type="button"
                              onClick={() => startGrading(submission, activeAsg.maxPoints)}
                              className={`px-3.5 py-1.5 text-xs font-bold rounded border transition flex items-center gap-1.5 cursor-pointer ${
                                meta.isGraded
                                  ? 'text-emerald-700 dark:text-emerald-300 border-emerald-500/20 hover:bg-emerald-600 hover:text-white'
                                  : meta.isUrgent
                                  ? 'bg-rose-600 hover:bg-rose-700 text-white border-rose-600 shadow-xs'
                                  : 'bg-amber-500 hover:bg-amber-600 text-white border-amber-500 shadow-xs'
                              }`}
                            >
                              <Award className="w-3.5 h-3.5" />
                              {meta.isGraded
                                ? 'Modify Grade / Feedback'
                                : meta.isUrgent
                                ? 'Give Urgent Feedback'
                                : 'Grade & Give Feedback'}
                            </button>
                          </div>
                        )}

                      </div>
                    );
                  })
                )}
              </div>
            )}

            {(filterOption === 'not-submitted' || (filterOption === 'all' && notSubmittedStudents.length > 0)) && (
              <div className="space-y-3">
                {filterOption === 'all' && visibleSubmissionEntries.length > 0 && (
                  <div className="flex items-center justify-between pt-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
                      Haven't Submitted Yet ({notSubmittedStudents.length})
                    </h4>
                  </div>
                )}

                {notSubmittedStudents.length === 0 ? (
                  <div className="bg-white dark:bg-[#070708] rounded-lg border border-slate-200/80 dark:border-white/10 p-10 text-center text-slate-400">
                    <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2.5" />
                    <p className="text-sm font-bold text-slate-800 dark:text-white">Flawless 100% Submission rate!</p>
                    <p className="text-xs text-slate-500 mt-0.5">All students in this class section have successfully turned in this homework.</p>
                  </div>
                ) : (
                  notSubmittedStudents.map((student) => {
                    const isDueTodayOrOver = new Date(activeAsg.dueDate).getTime() < new Date().getTime();
                    
                    return (
                      <div
                        key={student.id}
                        className="bg-white dark:bg-[#070708] p-4 rounded-lg border border-slate-200 dark:border-white/10 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded bg-rose-500/10 text-rose-600 font-bold text-sm flex items-center justify-center">
                            {student.name.charAt(0)}
                          </div>
                          <div>
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                              {student.name}
                              <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                isDueTodayOrOver 
                                  ? 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400 border border-rose-100'
                                  : 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 border border-amber-100'
                              }`}>
                                {isDueTodayOrOver ? 'Overdue' : 'Awaiting Submission'}
                              </span>
                            </h4>
                            <p className="text-xs text-slate-400">{student.email}</p>
                          </div>
                        </div>

                        <div>
                          <button
                            type="button"
                            disabled={sendingReminderId === student.id}
                            onClick={() => sendReminderEmail(student)}
                            className="w-full sm:w-auto px-3 py-1.5 text-xs font-semibold text-rose-600 hover:text-white hover:bg-rose-600 bg-rose-500/5 dark:bg-rose-500/10 rounded transition flex items-center justify-center gap-1.5 border border-rose-500/15 cursor-pointer disabled:opacity-50"
                          >
                            {sendingReminderId === student.id ? (
                              <span className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin"></span>
                            ) : (
                              <Mail className="w-3.5 h-3.5" />
                            )}
                            Send Alert Reminder
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {filterOption === 'all' && totalCohortCount === 0 && (
              <div className="bg-white dark:bg-[#070708] rounded-lg border border-slate-200/80 dark:border-white/10 p-10 text-center text-slate-400">
                <CheckCircle2 className="w-10 h-10 text-slate-350 dark:text-slate-700 mx-auto mb-2.5" />
                <p className="text-sm font-medium">No students enrolled or submitted in this cohort yet.</p>
              </div>
            )}

          </div>

        </div>
      )}

      {/* In-Dashboard Image & PDF Preview Modal */}
      <AnimatePresence>
        {previewFile && (
          <motion.div
            key="assignment-preview-modal"
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Preview of ${previewFile.title}`}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setPreviewFile(null);
              }
            }}
          >
            <motion.div
              {...MODAL_SPRING_MOTION}
              className="w-full max-w-4xl bg-white dark:bg-[#0D0D10] rounded-xl border border-slate-200 dark:border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  {previewFile.kind === 'image' ? (
                    <ImageIcon className="w-5 h-5" />
                  ) : (
                    <FileText className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-md">
                      {previewFile.title}
                    </h3>
                    <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                      {previewFile.kind === 'image'
                        ? 'Image Preview'
                        : previewFile.isGoogleDrive
                        ? 'Google Drive Preview'
                        : previewFile.kind === 'pdf'
                        ? 'PDF Document'
                        : 'Attachment'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Submitted by {previewFile.studentName}
                    {previewFile.fileSize ? ` • ${Math.max(1, Math.round(previewFile.fileSize / 1024))} KB` : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {previewFile.externalUrl && (
                  <a
                    href={previewFile.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white rounded-md flex items-center gap-1.5 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Open in New Tab
                  </a>
                )}
                {previewFile.downloadUrl && (
                  <a
                    href={previewFile.downloadUrl}
                    download={previewFile.title || 'student_submission'}
                    className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-md flex items-center gap-1.5 transition"
                  >
                    <Download className="w-3.5 h-3.5" /> Download
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewFile(null)}
                  aria-label="Close preview"
                  className="p-1.5 text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white rounded-md hover:bg-slate-200/70 dark:hover:bg-white/10 transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 overflow-auto bg-slate-100/80 dark:bg-[#070709] flex-1 flex flex-col items-center justify-center min-h-[340px]">
              {previewFile.kind === 'image' && !previewImageError ? (
                <img
                  src={previewFile.src}
                  alt={previewFile.title}
                  onError={() => setPreviewImageError(true)}
                  className="max-w-full max-h-[70vh] object-contain rounded-lg border border-slate-200 dark:border-white/10 shadow-md bg-white dark:bg-zinc-900"
                />
              ) : previewFile.kind === 'image' && previewImageError ? (
                <div className="text-center max-w-md space-y-3 p-6 bg-white dark:bg-[#0D0D10] rounded-lg border border-slate-200 dark:border-white/10">
                  <AlertTriangle className="w-9 h-9 text-amber-500 mx-auto" />
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Unable to load image preview inline
                  </p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    The remote host may restrict hotlinking or require sign-in.
                  </p>
                  {previewFile.externalUrl && (
                    <a
                      href={previewFile.externalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white rounded-md"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Open Image Link
                    </a>
                  )}
                </div>
              ) : previewFile.kind === 'pdf' ? (
                <div className="w-full space-y-2.5">
                  {(previewBlobUrl || !previewFile.src.startsWith('data:')) ? (
                    <iframe
                      src={previewBlobUrl || previewFile.src}
                      title={previewFile.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-[68vh] rounded-lg border border-slate-200 dark:border-white/10 bg-white shadow-sm"
                    />
                  ) : (
                    <div className="h-[40vh] flex flex-col items-center justify-center text-slate-500 text-xs gap-2">
                      <span className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
                      Preparing PDF preview...
                    </div>
                  )}
                  {previewFile.externalUrl && (
                    <p className="text-[11px] text-center text-slate-500 dark:text-zinc-400">
                      If the remote provider restricts embedded previews or requires permissions, use <span className="font-semibold">Open in New Tab</span> above.
                    </p>
                  )}
                </div>
              ) : (
                <div className="text-center max-w-md space-y-2.5 p-6 bg-white dark:bg-[#0D0D10] rounded-lg border border-slate-200 dark:border-white/10">
                  <FileText className="w-10 h-10 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Preview Unavailable</p>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                    {previewFile.unavailableReason || 'No previewable content is attached to this submission.'}
                  </p>
                </div>
              )}
            </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
