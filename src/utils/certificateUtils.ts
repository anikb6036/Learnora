import {
  ClassSchedule,
  Course,
  CourseCertificate,
  MasterCourse,
  ProgressRecord,
  StudentAssignment,
  StudentEvolution,
  UserAccount,
} from '../types';
import { getStudentEnrolledCourse, getStudentPaymentAccess } from './paymentUtils';

export interface EarnedCertificateItem {
  certificate: CourseCertificate;
  isPersistedRecord: boolean;
}

export interface InProgressCourseCertificateStatus {
  courseName: string;
  courseCode?: string;
  batchName?: string;
  durationLabel: string;
  clearedMilestones: number;
  totalMilestones: number;
  completionPercent: number;
  averageScore?: number;
  completedClassesCount: number;
  gradedAssignmentsCount: number;
  totalAssignmentsCount: number;
  isPaymentLocked: boolean;
  awaitingIssuance?: boolean;
}

const normalize = (val?: string) => (val || '').trim().replace(/\.+$/, '').toLowerCase();

export const formatCertificateDate = (isoOrDate?: string): string => {
  if (!isoOrDate) {
    return new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoOrDate.trim());
  const dateObj = isoMatch
    ? new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3]))
    : new Date(isoOrDate);
  if (Number.isNaN(dateObj.getTime())) return isoOrDate;
  return dateObj.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

export const getTodayIsoDate = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const computeGradeLabel = (score?: number): string => {
  if (score === undefined || Number.isNaN(score)) return 'Successfully Completed';
  if (score >= 92) return 'With High Distinction';
  if (score >= 85) return 'With Distinction';
  if (score >= 80) return 'Merit Honours';
  return 'Successfully Completed';
};

export const buildCertificateNumber = (
  student: Pick<UserAccount, 'id' | 'universalId'>,
  courseName: string,
  courseCode?: string
): string => {
  const stuSegment = student.universalId
    ? student.universalId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
    : student.id.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();

  const rawCode = (courseCode || courseName || 'COURSE')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6);

  // Short deterministic 4-char hash so different courses for same student get unique IDs
  const seed = `${student.id}:${normalize(courseName)}:${rawCode}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = (hash >>> 0).toString(36).toUpperCase().padStart(4, '0').slice(0, 4);

  return `LRN-${stuSegment}-${rawCode || 'CRS'}-${suffix}`;
};

export const resolveCourseDurationLabel = (
  course?: Course,
  masterCourse?: MasterCourse
): string => {
  const months = course?.durationMonths || masterCourse?.durationMonths;
  const unit = course?.durationUnit || masterCourse?.durationUnit || 'months';
  if (months && months > 0) {
    return `${months} ${unit === 'weeks' ? (months === 1 ? 'Week' : 'Weeks') : months === 1 ? 'Month' : 'Months'}`;
  }
  if (course?.durationWeeks) {
    return `${course.durationWeeks} Weeks`;
  }
  if (course?.roadmap && course.roadmap.length > 0) {
    const count = course.roadmap.length;
    return `${count} ${unit === 'weeks' ? 'Weeks' : 'Months'}`;
  }
  return '6 Months';
};

export const resolveInstructorForStudentCourse = (
  student: UserAccount,
  course: Course | undefined,
  users: UserAccount[] = []
): string => {
  if (course?.assignedInstructorIds && course.assignedInstructorIds.length > 0) {
    const matched = users.find((u) => u.id === course.assignedInstructorIds![0]);
    if (matched?.name) return matched.name;
  }
  if (course?.createdByInstructorId) {
    const matched = users.find((u) => u.id === course.createdByInstructorId);
    if (matched?.name) return matched.name;
  }
  if (student.assignedInstructorId) {
    const matched = users.find((u) => u.id === student.assignedInstructorId);
    if (matched?.name) return matched.name;
  }
  const fallbackInstructor = users.find((u) => u.role === 'instructor');
  return fallbackInstructor?.name || 'Academic Faculty Lead';
};

export const resolveDirectorName = (users: UserAccount[] = []): string => {
  const adminUser = users.find((u) => u.role === 'admin');
  return adminUser?.name || 'Anik Baidya';
};

export const findMatchingCourseRecord = (
  courseName: string,
  batchName: string | undefined,
  courses: Course[]
): Course | undefined => {
  const target = normalize(courseName);
  const targetBatch = normalize(batchName);
  if (!target) return undefined;

  if (targetBatch) {
    const batchMatch = courses.find(
      (c) =>
        (normalize(c.name) === target || normalize(c.code) === target || normalize(c.id) === target) &&
        (normalize(c.batchNumber) === targetBatch || normalize(c.code) === targetBatch)
    );
    if (batchMatch) return batchMatch;
  }

  return (
    courses.find(
      (c) => normalize(c.name) === target || normalize(c.code) === target || normalize(c.id) === target
    ) ||
    courses.find((c) => {
      const cNorm = normalize(c.name);
      return cNorm && (cNorm.includes(target) || target.includes(cNorm));
    })
  );
};

export const computeStudentCourseScore = ({
  student,
  courseName,
  studentEvolutions,
  progressRecords,
  assignments,
}: {
  student: UserAccount;
  courseName: string;
  studentEvolutions: StudentEvolution[];
  progressRecords: ProgressRecord[];
  assignments: StudentAssignment[];
}): number | undefined => {
  const targetNorm = normalize(courseName);

  const evoScores = studentEvolutions
    .filter(
      (ev) =>
        ev.studentId === student.id &&
        ev.status !== 'draft' &&
        ev.overallScore !== undefined &&
        (!ev.course || normalize(ev.course) === targetNorm || normalize(student.course) === targetNorm)
    )
    .map((ev) => ev.overallScore as number);

  if (evoScores.length > 0) {
    return Math.round(evoScores.reduce((a, b) => a + b, 0) / evoScores.length);
  }

  const gradedSubs: number[] = [];
  assignments.forEach((asg) => {
    if (asg.course && asg.course !== 'All' && normalize(asg.course) !== targetNorm) return;
    const sub = (asg.submissions || []).find(
      (s) =>
        (s.studentId === student.id ||
          (s.studentEmail && student.email && normalize(s.studentEmail) === normalize(student.email))) &&
        s.status === 'graded' &&
        s.score !== undefined
    );
    if (sub && sub.score !== undefined && asg.maxPoints > 0) {
      gradedSubs.push(Math.round((sub.score / asg.maxPoints) * 100));
    }
  });

  if (gradedSubs.length > 0) {
    return Math.round(gradedSubs.reduce((a, b) => a + b, 0) / gradedSubs.length);
  }

  const recScores = progressRecords
    .filter((r) => r.studentId === student.id && typeof r.score === 'number')
    .map((r) => r.score);

  if (recScores.length > 0) {
    return Math.round(recScores.reduce((a, b) => a + b, 0) / recScores.length);
  }

  return undefined;
};

export const evaluateStudentCourseCertificates = ({
  student,
  courses,
  masterCourses = [],
  users = [],
  studentEvolutions = [],
  progressRecords = [],
  assignments = [],
  schedules = [],
  certificates = [],
}: {
  student: UserAccount;
  courses: Course[];
  masterCourses?: MasterCourse[];
  users?: UserAccount[];
  studentEvolutions?: StudentEvolution[];
  progressRecords?: ProgressRecord[];
  assignments?: StudentAssignment[];
  schedules?: ClassSchedule[];
  certificates?: CourseCertificate[];
}): {
  earned: EarnedCertificateItem[];
  eligibleUnissued: EarnedCertificateItem[];
  inProgress: InProgressCourseCertificateStatus | null;
} => {
  const directorName = resolveDirectorName(users);
  const earnedMap = new Map<string, EarnedCertificateItem>();
  const eligibleMap = new Map<string, EarnedCertificateItem>();
  const revokedCourseKeys = new Set<string>();

  // 1. Only explicit persisted, non-revoked certificates issued by faculty/admin count as earned & downloadable
  certificates
    .filter((cert) => cert.studentId === student.id)
    .forEach((cert) => {
      const key = normalize(cert.courseName);
      if (cert.revoked) {
        revokedCourseKeys.add(key);
        return;
      }
      earnedMap.set(key, {
        certificate: cert,
        isPersistedRecord: true,
      });
    });

  const addEligibleUnissued = (
    courseName: string,
    source: 'evolutions' | 'course-status' | 'manual',
    completionDateHint?: string
  ) => {
    const key = normalize(courseName);
    if (!key || earnedMap.has(key) || eligibleMap.has(key) || revokedCourseKeys.has(key)) return;

    const matchedCourse = findMatchingCourseRecord(courseName, student.batch, courses);
    const matchedMaster = masterCourses.find((m) => normalize(m.name) === key);
    const finalScore = computeStudentCourseScore({
      student,
      courseName,
      studentEvolutions,
      progressRecords,
      assignments,
    });

    const cert: CourseCertificate = {
      id: `cert-eligible-${student.id}-${key.replace(/[^a-z0-9]/g, '')}`,
      certificateNumber: buildCertificateNumber(student, courseName, matchedCourse?.code),
      studentId: student.id,
      studentName: student.name,
      studentEmail: student.email,
      studentUniversalId: student.universalId,
      courseName: matchedCourse?.name || courseName,
      courseCode: matchedCourse?.code,
      batchName:
        normalize(student.course) === key ? student.batch || matchedCourse?.batchNumber : matchedCourse?.batchNumber,
      durationLabel: resolveCourseDurationLabel(matchedCourse, matchedMaster),
      instructorName: resolveInstructorForStudentCourse(student, matchedCourse, users),
      directorName,
      completionDate: completionDateHint || getTodayIsoDate(),
      finalScore,
      gradeLabel: computeGradeLabel(finalScore),
      templateStyle: 'classic-ivory',
      completionSource: source,
      issuedAt: new Date().toISOString(),
    };

    eligibleMap.set(key, {
      certificate: cert,
      isPersistedRecord: false,
    });
  };

  // 2. Check explicit completedCourses array on UserAccount (eligible for faculty/admin issuance)
  (student.completedCourses || []).forEach((courseName) => {
    if (courseName?.trim()) {
      addEligibleUnissued(courseName.trim(), 'manual');
    }
  });

  // 3. Check currently enrolled course for evolution completion OR course batch status === 'completed'
  const enrolledCourse = getStudentEnrolledCourse(student, courses);
  const enrolledCourseName = enrolledCourse?.name || student.course || '';
  const paymentAccess = getStudentPaymentAccess(student, courses);

  if (enrolledCourseName) {
    const enrolledNorm = normalize(enrolledCourseName);
    const matchedMaster = masterCourses.find((m) => normalize(m.name) === enrolledNorm);
    const totalMilestones =
      enrolledCourse?.roadmap?.length ||
      enrolledCourse?.durationMonths ||
      matchedMaster?.roadmap?.length ||
      matchedMaster?.durationMonths ||
      6;

    const matchingClearedEvos = studentEvolutions.filter(
      (ev) =>
        ev.studentId === student.id &&
        ev.promoted === true &&
        (!ev.course || normalize(ev.course) === enrolledNorm)
    );

    const uniquePromotedMonths = new Set(matchingClearedEvos.map((ev) => ev.month));
    const clearedMilestones = uniquePromotedMonths.size;

    const allMilestonesCleared = totalMilestones > 0 && clearedMilestones >= totalMilestones;
    const batchCompleted = enrolledCourse?.status === 'completed' && !paymentAccess.isLocked;

    if (allMilestonesCleared) {
      const lastDate = matchingClearedEvos
        .map((ev) => ev.lastUpdated)
        .filter(Boolean)
        .sort()
        .pop();
      addEligibleUnissued(enrolledCourseName, 'evolutions', lastDate ? lastDate.slice(0, 10) : undefined);
    } else if (batchCompleted) {
      addEligibleUnissued(enrolledCourseName, 'course-status');
    }

    // Build in-progress / awaiting-issuance tracker if enrolled course does not yet have an issued certificate
    if (!earnedMap.has(enrolledNorm) && !revokedCourseKeys.has(enrolledNorm)) {
      const courseClasses = schedules.filter((s) => {
        const matchesCourse = !s.course || s.course === 'All' || normalize(s.course) === enrolledNorm;
        const matchesStudent = s.enrolledStudentIds?.includes(student.id);
        return (matchesCourse || matchesStudent) && s.status === 'completed';
      });

      const courseAssignments = assignments.filter(
        (asg) => !asg.course || asg.course === 'All' || normalize(asg.course) === enrolledNorm
      );

      const gradedAssignmentsCount = courseAssignments.filter((asg) =>
        (asg.submissions || []).some(
          (sub) =>
            (sub.studentId === student.id ||
              (sub.studentEmail && student.email && normalize(sub.studentEmail) === normalize(student.email))) &&
            sub.status === 'graded'
        )
      ).length;

      const avgScore = computeStudentCourseScore({
        student,
        courseName: enrolledCourseName,
        studentEvolutions,
        progressRecords,
        assignments,
      });

      const awaitingIssuance = eligibleMap.has(enrolledNorm);
      const completionPercent = awaitingIssuance
        ? 100
        : totalMilestones > 0
        ? Math.min(100, Math.round((clearedMilestones / totalMilestones) * 100))
        : 0;

      return {
        earned: Array.from(earnedMap.values()),
        eligibleUnissued: Array.from(eligibleMap.values()),
        inProgress: {
          courseName: enrolledCourseName,
          courseCode: enrolledCourse?.code,
          batchName: student.batch || enrolledCourse?.batchNumber,
          durationLabel: resolveCourseDurationLabel(enrolledCourse, matchedMaster),
          clearedMilestones,
          totalMilestones,
          completionPercent,
          averageScore: avgScore,
          completedClassesCount: courseClasses.length,
          gradedAssignmentsCount,
          totalAssignmentsCount: courseAssignments.length,
          isPaymentLocked: paymentAccess.isLocked,
          awaitingIssuance,
        },
      };
    }
  }

  return {
    earned: Array.from(earnedMap.values()),
    eligibleUnissued: Array.from(eligibleMap.values()),
    inProgress: null,
  };
};
