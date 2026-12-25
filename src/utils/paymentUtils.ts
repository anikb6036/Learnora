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
  nextPaymentDueDate?: string;
  daysUntilDue?: number;
}

export function getLocalDateString(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addOneMonth(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((dateStr || '').trim());
  const base = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();

  const origDay = base.getDate();
  const targetMonthIndex = base.getMonth() + 1;
  const targetYear = base.getFullYear() + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = targetMonthIndex % 12;

  // Clamp day to last day of target month (e.g., Jan 31 -> Feb 28/29)
  const lastDayOfTargetMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const clampedDay = Math.min(origDay, lastDayOfTargetMonth);

  return getLocalDateString(new Date(targetYear, normalizedMonth, clampedDay));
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
      currentBillingCycle: 1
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
        currentBillingCycle: 1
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
      currentBillingCycle: 1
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
        currentBillingCycle: 1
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
        currentBillingCycle: 1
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
      currentBillingCycle: 1
    };
  }

  // Monthly payout (subscription) logic after admission fee (if any) is settled or free
  const todayStr = getLocalDateString();
  const historyCount = user.monthlyPaymentHistory?.length || 0;
  const hadAdmissionPaidCycle = Boolean(user.admissionFeePaid && admInfo.enabled);

  if (user.paymentStatus !== 'paid') {
    const nextCycle = historyCount > 0 ? historyCount + 1 : hadAdmissionPaidCycle ? 2 : 1;
    if (trial.isTrialActive && historyCount === 0 && !hadAdmissionPaidCycle) {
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
        currentBillingCycle: nextCycle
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
      lockReason:
        historyCount > 0 || hadAdmissionPaidCycle
          ? 'monthly-due'
          : trial.hasTrial
            ? 'trial-expired'
            : 'unpaid',
      currentBillingCycle: nextCycle,
      nextPaymentDueDate: user.nextPaymentDueDate
    };
  }

  // User has paymentStatus === 'paid'; verify whether the monthly cycle is still active
  const dueDateStr =
    user.nextPaymentDueDate ||
    addOneMonth(user.paymentDate || user.admissionFeePaidDate || user.joinedDate || todayStr);

  const isCycleExpired = todayStr >= dueDateStr;
  const activePaidCycles = historyCount > 0 ? historyCount : 1;

  if (isCycleExpired) {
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
      currentBillingCycle: activePaidCycles + 1,
      nextPaymentDueDate: dueDateStr,
      daysUntilDue: 0
    };
  }

  const todayMidnight = new Date(`${todayStr}T00:00:00`);
  const dueMidnight = new Date(`${dueDateStr}T00:00:00`);
  const daysUntilDue = Math.max(
    0,
    Math.ceil((dueMidnight.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24))
  );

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
    currentBillingCycle: activePaidCycles,
    nextPaymentDueDate: dueDateStr,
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

  // Paying the separate one-time Admission Fee first
  if (access.admissionFeeDue) {
    if (access.paymentMode === 'monthly') {
      // Admitted via admission fee -> unlocks Month 1, next month switches to separate monthly fee
      const nextDueDate = addOneMonth(todayStr);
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
        nextPaymentDueDate: nextDueDate,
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
      ? access.currentBillingCycle + 1
      : access.currentBillingCycle;
    const nextDueDate = addOneMonth(todayStr);
    const existingHistory = user.monthlyPaymentHistory || [];
    const newEntry = {
      id: `m-pay-${Date.now()}`,
      monthNumber: cycleNumber,
      amount,
      date: todayStr,
      paymentId,
      nextDueDate
    };
    const existingMonths = user.paidMonths || [];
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
  return {
    ...user,
    paymentStatus: 'pending',
    nextPaymentDueDate: getLocalDateString(),
    paymentId: undefined
  };
}
