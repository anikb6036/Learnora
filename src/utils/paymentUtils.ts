import { Course, PaymentMode, UserAccount } from '../types';

export interface CourseTrialInfo {
  hasTrial: boolean;
  isTrialActive: boolean;
  daysLeft: number;
  startDate: Date | null;
  endDate: Date | null;
}

export interface StudentPaymentAccess {
  course: Course | undefined;
  paymentMode: PaymentMode;
  payableAmount: number;
  baseCourseFee: number;
  admissionFeeEnabled: boolean;
  admissionFee: number;
  admissionFeeDue: boolean;
  trial: CourseTrialInfo;
  isLocked: boolean;
  isPaidForCurrentCycle: boolean;
  lockReason: 'unpaid' | 'admission-fee-due' | 'trial-expired' | 'monthly-due' | 'unlocked';
  currentBillingCycle: number;
  currentBlock: number;
  totalBlocks: number;
  elapsedCourseBlock: number;
  allBlocksCompleted: boolean;
  courseStartDate?: string;
  hasCourseStarted: boolean;
  daysUntilCourseStart: number;
  blockStartDate?: string;
  blockEndDate?: string;
  nextPaymentDueDate?: string;
  daysUntilDue?: number;
}

export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateToLocalYMD(dateStr?: string): string | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return getLocalDateString(parsed);
}

export function diffDaysYMD(fromYMD: string, toYMD: string): number {
  const fromDate = new Date(`${fromYMD}T00:00:00`);
  const toDate = new Date(`${toYMD}T00:00:00`);
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) return 0;
  return Math.ceil((toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24));
}

export function getCourseStartDateYMD(
  course?: Pick<Course, 'publishDate' | 'createdDate'>,
  fallbackDate?: string
): string {
  return (
    parseDateToLocalYMD(course?.publishDate) ||
    parseDateToLocalYMD(course?.createdDate) ||
    parseDateToLocalYMD(fallbackDate) ||
    getLocalDateString()
  );
}

export function getCourseTotalBlocks(
  course?: Pick<Course, 'durationMonths' | 'durationUnit'>
): number {
  const raw = Number(course?.durationMonths);
  if (!Number.isFinite(raw) || raw <= 0) return 6;
  if (course?.durationUnit === 'weeks') {
    return Math.max(1, Math.ceil(raw / 4));
  }
  return Math.max(1, Math.round(raw));
}

export function addBlockDuration(
  dateStr: string,
  blocks: number,
  unit?: 'months' | 'weeks'
): string {
  const normalized = parseDateToLocalYMD(dateStr);
  const match = normalized ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(normalized) : null;
  const base = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();

  if (blocks <= 0) {
    return getLocalDateString(base);
  }

  if (unit === 'weeks') {
    const next = new Date(base);
    next.setDate(next.getDate() + blocks * 28);
    return getLocalDateString(next);
  }

  const origDay = base.getDate();
  const targetMonthIndex = base.getMonth() + blocks;
  const targetYear = base.getFullYear() + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;

  // Clamp day to last day of target month (e.g., Jan 31 -> Feb 28/29)
  const lastDayOfTargetMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const clampedDay = Math.min(origDay, lastDayOfTargetMonth);

  return getLocalDateString(new Date(targetYear, normalizedMonth, clampedDay));
}

export function getCourseBlockWindow(
  courseStartDate: string,
  blockNumber: number,
  unit?: 'months' | 'weeks'
): { start: string; end: string } {
  const clampedBlock = Math.max(1, Math.round(blockNumber));
  return {
    start: addBlockDuration(courseStartDate, clampedBlock - 1, unit),
    end: addBlockDuration(courseStartDate, clampedBlock, unit)
  };
}

export function formatShortBlockDate(ymd?: string): string {
  const normalized = parseDateToLocalYMD(ymd);
  if (!normalized) return '—';
  const dt = new Date(`${normalized}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return normalized;
  return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function addOneMonth(dateStr: string): string {
  return addBlockDuration(dateStr, 1, 'months');
}

export function getCourseAdmissionFeeInfo(course?: Pick<Course, 'admissionFeeEnabled' | 'admissionFee'>): {
  enabled: boolean;
  amount: number;
} {
  if (!course) return { enabled: false, amount: 0 };
  const raw = Number(course.admissionFee);
  const amount = Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0;
  const enabled = Boolean(course.admissionFeeEnabled && amount > 0);
  return { enabled, amount: enabled ? amount : 0 };
}

export function getStudentEnrolledCourse(
  user: UserAccount | null,
  courses: Course[]
): Course | undefined {
  if (!user || !user.course || !courses || courses.length === 0) return undefined;
  const userCourseClean = user.course.trim().replace(/\.+$/, '').toLowerCase();
  const userBatchClean = user.batch?.trim().toLowerCase() || '';

  if (userBatchClean) {
    const batchMatched = courses.find(c => {
      const cId = c.id?.trim().toLowerCase() || '';
      const cName = c.name.trim().replace(/\.+$/, '').toLowerCase();
      const cCode = c.code?.trim().toLowerCase() || '';
      const cBatch = c.batchNumber?.trim().toLowerCase() || '';
      const isCourseMatch =
        cId === userCourseClean || cName === userCourseClean || cCode === userCourseClean;
      const isBatchMatch = cBatch === userBatchClean || cCode === userBatchClean;
      return isCourseMatch && isBatchMatch;
    });
    if (batchMatched) return batchMatched;
  }

  let matched = courses.find(c => {
    const cId = c.id?.trim().toLowerCase() || '';
    const cName = c.name.trim().replace(/\.+$/, '').toLowerCase();
    const cCode = c.code?.trim().toLowerCase() || '';
    return cId === userCourseClean || cName === userCourseClean || cCode === userCourseClean;
  });
  if (matched) return matched;

  matched = courses.find(c => {
    const cName = c.name.trim().replace(/\.+$/, '').toLowerCase();
    return cName.includes(userCourseClean) || userCourseClean.includes(cName);
  });

  return matched;
}

export function getCourseTrialInfo(
  user: UserAccount | null,
  courses: Course[],
  matchedCourse?: Course
): CourseTrialInfo {
  const course = matchedCourse ?? getStudentEnrolledCourse(user, courses);
  if (!course || !course.trialDays) {
    return {
      hasTrial: false,
      isTrialActive: false,
      daysLeft: 0,
      startDate: null,
      endDate: null
    };
  }

  const startDateStr = course.publishDate || course.createdDate || '';
  if (!startDateStr) {
    return {
      hasTrial: true,
      isTrialActive: false,
      daysLeft: 0,
      startDate: null,
      endDate: null
    };
  }

  const startDate = new Date(startDateStr);
  startDate.setHours(0, 0, 0, 0);

  const now = new Date();
  const endDate = new Date(startDate);
  endDate.setDate(endDate.getDate() + course.trialDays);
  endDate.setHours(23, 59, 59, 999);

  const diffTime = endDate.getTime() - now.getTime();
  const daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  const isTrialActive = now.getTime() <= endDate.getTime();

  return {
    hasTrial: true,
    isTrialActive,
    daysLeft: daysLeft > 0 ? daysLeft : 0,
    startDate,
    endDate
  };
}

export function getStudentPaymentAccess(
  user: UserAccount | null,
  courses: Course[]
): StudentPaymentAccess {
  const course = getStudentEnrolledCourse(user, courses);
  const paymentMode: PaymentMode = course?.paymentMode || 'one-shot';
  const baseCourseFee = course?.fee ?? 9999;
  const admInfo = getCourseAdmissionFeeInfo(course);
  const trial = getCourseTrialInfo(user, courses, course);
  const totalBlocks = getCourseTotalBlocks(course);
  const todayStr = getLocalDateString();
  const courseStartDate = getCourseStartDateYMD(course, user?.joinedDate);
  const hasCourseStarted = todayStr >= courseStartDate;
  const daysUntilCourseStart = hasCourseStarted ? 0 : Math.max(0, diffDaysYMD(todayStr, courseStartDate));
  const block1Window = getCourseBlockWindow(courseStartDate, 1, course?.durationUnit);

  // Determine which block the course calendar is currently inside (1..totalBlocks)
  let elapsedCourseBlock = 1;
  if (hasCourseStarted) {
    while (
      elapsedCourseBlock <= totalBlocks &&
      todayStr >= addBlockDuration(courseStartDate, elapsedCourseBlock, course?.durationUnit)
    ) {
      elapsedCourseBlock++;
    }
    if (elapsedCourseBlock > totalBlocks) {
      elapsedCourseBlock = totalBlocks;
    }
  }

  const admissionFeeDue = Boolean(
    user &&
      user.role === 'student' &&
      admInfo.enabled &&
      !user.admissionFeePaid &&
      user.paymentStatus !== 'paid' &&
      !(user.monthlyPaymentHistory && user.monthlyPaymentHistory.length > 0)
  );

  if (!user || user.role !== 'student') {
    return {
      course,
      paymentMode,
      payableAmount: baseCourseFee,
      baseCourseFee,
      admissionFeeEnabled: admInfo.enabled,
      admissionFee: admInfo.amount,
      admissionFeeDue: false,
      trial,
      isLocked: false,
      isPaidForCurrentCycle: true,
      lockReason: 'unlocked',
      currentBillingCycle: 1,
      currentBlock: 1,
      totalBlocks,
      elapsedCourseBlock,
      allBlocksCompleted: false,
      courseStartDate,
      hasCourseStarted,
      daysUntilCourseStart,
      blockStartDate: block1Window.start,
      blockEndDate: block1Window.end
    };
  }

  // Step 1: Separate one-time Admission Fee (when configured as Paid and not yet settled)
  if (admissionFeeDue) {
    if (trial.isTrialActive) {
      return {
        course,
        paymentMode,
        payableAmount: admInfo.amount,
        baseCourseFee,
        admissionFeeEnabled: admInfo.enabled,
        admissionFee: admInfo.amount,
        admissionFeeDue: true,
        trial,
        isLocked: false,
        isPaidForCurrentCycle: false,
        lockReason: 'unlocked',
        currentBillingCycle: 1,
        currentBlock: 1,
        totalBlocks,
        elapsedCourseBlock,
        allBlocksCompleted: false,
        courseStartDate,
        hasCourseStarted,
        daysUntilCourseStart,
        blockStartDate: block1Window.start,
        blockEndDate: block1Window.end
      };
    }

    return {
      course,
      paymentMode,
      payableAmount: admInfo.amount,
      baseCourseFee,
      admissionFeeEnabled: admInfo.enabled,
      admissionFee: admInfo.amount,
      admissionFeeDue: true,
      trial,
      isLocked: true,
      isPaidForCurrentCycle: false,
      lockReason: 'admission-fee-due',
      currentBillingCycle: 1,
      currentBlock: 1,
      totalBlocks,
      elapsedCourseBlock,
      allBlocksCompleted: false,
      courseStartDate,
      hasCourseStarted,
      daysUntilCourseStart,
      blockStartDate: block1Window.start,
      blockEndDate: block1Window.end
    };
  }

  if (paymentMode === 'one-shot') {
    if (user.paymentStatus === 'paid') {
      return {
        course,
        paymentMode,
        payableAmount: baseCourseFee,
        baseCourseFee,
        admissionFeeEnabled: admInfo.enabled,
        admissionFee: admInfo.amount,
        admissionFeeDue: false,
        trial,
        isLocked: false,
        isPaidForCurrentCycle: true,
        lockReason: 'unlocked',
        currentBillingCycle: 1,
        currentBlock: 1,
        totalBlocks: 1,
        elapsedCourseBlock: 1,
        allBlocksCompleted: true,
        courseStartDate,
        hasCourseStarted,
        daysUntilCourseStart,
        blockStartDate: courseStartDate,
        blockEndDate: addBlockDuration(courseStartDate, totalBlocks, course?.durationUnit)
      };
    }

    if (trial.isTrialActive) {
      return {
        course,
        paymentMode,
        payableAmount: baseCourseFee,
        baseCourseFee,
        admissionFeeEnabled: admInfo.enabled,
        admissionFee: admInfo.amount,
        admissionFeeDue: false,
        trial,
        isLocked: false,
        isPaidForCurrentCycle: false,
        lockReason: 'unlocked',
        currentBillingCycle: 1,
        currentBlock: 1,
        totalBlocks: 1,
        elapsedCourseBlock: 1,
        allBlocksCompleted: false,
        courseStartDate,
        hasCourseStarted,
        daysUntilCourseStart,
        blockStartDate: courseStartDate,
        blockEndDate: addBlockDuration(courseStartDate, totalBlocks, course?.durationUnit)
      };
    }

    return {
      course,
      paymentMode,
      payableAmount: baseCourseFee,
      baseCourseFee,
      admissionFeeEnabled: admInfo.enabled,
      admissionFee: admInfo.amount,
      admissionFeeDue: false,
      trial,
      isLocked: true,
      isPaidForCurrentCycle: false,
      lockReason: trial.hasTrial ? 'trial-expired' : 'unpaid',
      currentBillingCycle: 1,
      currentBlock: 1,
      totalBlocks: 1,
      elapsedCourseBlock: 1,
      allBlocksCompleted: false,
      courseStartDate,
      hasCourseStarted,
      daysUntilCourseStart,
      blockStartDate: courseStartDate,
      blockEndDate: addBlockDuration(courseStartDate, totalBlocks, course?.durationUnit)
    };
  }

  // Monthly block billing model anchored strictly to the course starting day:
  // Block 1 = [courseStartDate, courseStartDate + 1 block]
  // Block 2 = [courseStartDate + 1 block, courseStartDate + 2 blocks]
  // ...
  // Block N = [courseStartDate + (N-1) blocks, courseStartDate + N blocks]
  // Block 1 is active upon admission (when admission is Free or after one-time admission fee is paid).
  const recordedMonths = [
    ...(user.paidMonths || []),
    ...((user.monthlyPaymentHistory || []).map(item => item.monthNumber || 0))
  ].filter(n => Number.isFinite(n) && n > 0);
  const maxPaidBlock = recordedMonths.length > 0 ? Math.max(1, ...recordedMonths) : 1;

  const paidBlockWindow = getCourseBlockWindow(courseStartDate, Math.min(totalBlocks, maxPaidBlock), course?.durationUnit);
  const explicitDueDate = parseDateToLocalYMD(user.nextPaymentDueDate);
  const isManuallyLocked =
    user.paymentStatus === 'pending' && Boolean(explicitDueDate && todayStr >= explicitDueDate);

  // Final block already paid -> fully unlocked
  if (maxPaidBlock >= totalBlocks) {
    return {
      course,
      paymentMode,
      payableAmount: baseCourseFee,
      baseCourseFee,
      admissionFeeEnabled: admInfo.enabled,
      admissionFee: admInfo.amount,
      admissionFeeDue: false,
      trial,
      isLocked: false,
      isPaidForCurrentCycle: true,
      lockReason: 'unlocked',
      currentBillingCycle: totalBlocks,
      currentBlock: totalBlocks,
      totalBlocks,
      elapsedCourseBlock,
      allBlocksCompleted: true,
      courseStartDate,
      hasCourseStarted,
      daysUntilCourseStart,
      blockStartDate: paidBlockWindow.start,
      blockEndDate: paidBlockWindow.end,
      nextPaymentDueDate: paidBlockWindow.end,
      daysUntilDue: Math.max(0, diffDaysYMD(todayStr, paidBlockWindow.end))
    };
  }

  // Course block calendar decides when the active paid block ends!
  const isBlockEndedOnCourseCalendar = hasCourseStarted && todayStr >= paidBlockWindow.end;

  if (isManuallyLocked || isBlockEndedOnCourseCalendar) {
    const nextDueBlock = Math.min(totalBlocks, maxPaidBlock + 1);
    const nextWindow = getCourseBlockWindow(courseStartDate, nextDueBlock, course?.durationUnit);
    return {
      course,
      paymentMode,
      payableAmount: baseCourseFee,
      baseCourseFee,
      admissionFeeEnabled: admInfo.enabled,
      admissionFee: admInfo.amount,
      admissionFeeDue: false,
      trial,
      isLocked: true,
      isPaidForCurrentCycle: false,
      lockReason: 'monthly-due',
      currentBillingCycle: nextDueBlock,
      currentBlock: nextDueBlock,
      totalBlocks,
      elapsedCourseBlock,
      allBlocksCompleted: false,
      courseStartDate,
      hasCourseStarted,
      daysUntilCourseStart,
      blockStartDate: nextWindow.start,
      blockEndDate: nextWindow.end,
      nextPaymentDueDate: paidBlockWindow.end,
      daysUntilDue: 0
    };
  }

  // Active & unlocked: clock counts strictly against the course's active block end date
  const daysUntilDue = Math.max(0, diffDaysYMD(todayStr, paidBlockWindow.end));

  return {
    course,
    paymentMode,
    payableAmount: baseCourseFee,
    baseCourseFee,
    admissionFeeEnabled: admInfo.enabled,
    admissionFee: admInfo.amount,
    admissionFeeDue: false,
    trial,
    isLocked: false,
    isPaidForCurrentCycle: true,
    lockReason: 'unlocked',
    currentBillingCycle: maxPaidBlock,
    currentBlock: maxPaidBlock,
    totalBlocks,
    elapsedCourseBlock,
    allBlocksCompleted: maxPaidBlock >= totalBlocks,
    courseStartDate,
    hasCourseStarted,
    daysUntilCourseStart,
    blockStartDate: paidBlockWindow.start,
    blockEndDate: paidBlockWindow.end,
    nextPaymentDueDate: paidBlockWindow.end,
    daysUntilDue
  };
}

export function buildPaidUserUpdate(
  user: UserAccount,
  courses: Course[],
  amount: number,
  paymentId: string
): UserAccount {
  const access = getStudentPaymentAccess(user, courses);
  const todayStr = getLocalDateString();
  const courseStart = getCourseStartDateYMD(access.course, user.joinedDate);

  // Paying the separate one-time Admission Fee first
  if (access.admissionFeeDue) {
    if (access.paymentMode === 'monthly') {
      // Admitted via admission fee -> unlocks Block 1 (anchored to course start date)
      const block1End = addBlockDuration(courseStart, 1, access.course?.durationUnit);
      return {
        ...user,
        admissionFeePaid: true,
        admissionFeePaidAmount: amount,
        admissionFeePaidDate: todayStr,
        admissionFeePaymentId: paymentId,
        paymentStatus: 'paid',
        paymentId,
        paymentDate: todayStr,
        paidAmount: amount,
        nextPaymentDueDate: block1End,
        paidMonths: user.paidMonths && user.paidMonths.length > 0 ? user.paidMonths : [1]
      };
    }

    // One-time course with separate admission fee: mark admission paid; unlock immediately if remaining course fee is 0
    const remainingFee = access.baseCourseFee;
    return {
      ...user,
      admissionFeePaid: true,
      admissionFeePaidAmount: amount,
      admissionFeePaidDate: todayStr,
      admissionFeePaymentId: paymentId,
      paymentStatus: remainingFee > 0 ? 'pending' : 'paid',
      paymentId: remainingFee > 0 ? user.paymentId : paymentId,
      paymentDate: todayStr,
      paidAmount: amount
    };
  }

  if (access.paymentMode === 'monthly') {
    const cycleNumber = access.isPaidForCurrentCycle
      ? Math.min(access.totalBlocks, access.currentBlock + 1)
      : access.currentBlock;
    // Anchor next due date strictly to the course calendar end of `cycleNumber`
    const nextDueDate = addBlockDuration(courseStart, cycleNumber, access.course?.durationUnit);
    const existingHistory = user.monthlyPaymentHistory || [];
    const newEntry = {
      id: `m-pay-${Date.now()}`,
      monthNumber: cycleNumber,
      amount,
      date: todayStr,
      paymentId,
      nextDueDate
    };
    const existingMonths = user.paidMonths && user.paidMonths.length > 0 ? user.paidMonths : [1];
    const nextPaidMonths = existingMonths.includes(cycleNumber)
      ? existingMonths
      : [...existingMonths, cycleNumber];

    return {
      ...user,
      paymentStatus: 'paid',
      paymentId,
      paymentDate: todayStr,
      paidAmount: amount,
      nextPaymentDueDate: nextDueDate,
      paidMonths: nextPaidMonths,
      monthlyPaymentHistory: [...existingHistory, newEntry]
    };
  }

  return {
    ...user,
    paymentStatus: 'paid',
    paymentId,
    paymentDate: todayStr,
    paidAmount: amount
  };
}

export function buildLockedMonthlyUserUpdate(user: UserAccount): UserAccount {
  const existingMonths = user.paidMonths && user.paidMonths.length > 0 ? user.paidMonths : [1];
  return {
    ...user,
    paymentStatus: 'pending',
    nextPaymentDueDate: getLocalDateString(),
    paidMonths: existingMonths,
    paymentId: undefined
  };
}
