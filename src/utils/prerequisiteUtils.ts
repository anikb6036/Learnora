import { Course, CourseLevel, MasterCourse, RegistrationRequest, UserAccount } from '../types';

export const QUALIFICATION_OPTIONS: { value: string; label: string; rank: number }[] = [
  { value: '', label: 'No Minimum Qualification', rank: 0 },
  { value: '10th / High School', label: '10th / High School', rank: 1 },
  { value: '12th / Higher Secondary', label: '12th / Higher Secondary', rank: 2 },
  { value: 'Diploma / Pursuing Degree', label: 'Diploma / Pursuing Undergraduate Degree', rank: 3 },
  { value: "Graduate / Bachelor's Degree", label: "Graduate / Bachelor's Degree (B.Tech, B.Sc, BCA, BA)", rank: 4 },
  { value: 'Postgraduate / Working Professional', label: 'Postgraduate / Working Professional', rank: 5 },
];

export const getQualificationRank = (qualification?: string): number => {
  if (!qualification) return 0;
  const q = qualification.trim().toLowerCase();
  if (!q || q.includes('not specified')) return 0;

  if (
    q.includes('postgraduate') ||
    q.includes('master') ||
    q.includes('m.tech') ||
    q.includes('mtech') ||
    q.includes('msc') ||
    q.includes('m.sc') ||
    q.includes('mca') ||
    q.includes('mba') ||
    q.includes('phd') ||
    q.includes('working professional')
  ) {
    return 5;
  }

  if (
    q.includes('graduate') ||
    q.includes('bachelor') ||
    q.includes('b.tech') ||
    q.includes('btech') ||
    q.includes('b.e') ||
    q.includes('b.sc') ||
    q.includes('bsc') ||
    q.includes('bca') ||
    q.includes('bba') ||
    q.includes('bcom') ||
    q.includes('b.com') ||
    q.includes('b.a') ||
    q.includes('college (degree:')
  ) {
    return 4;
  }

  if (q.includes('diploma') || q.includes('pursuing') || q.includes('undergraduate')) {
    return 3;
  }

  if (
    q.includes('12th') ||
    q.includes('higher secondary') ||
    q.includes('class: 11') ||
    q.includes('class: 12') ||
    q.includes('intermediate')
  ) {
    return 2;
  }

  if (q.includes('10th') || q.includes('high school') || q.includes('school')) {
    return 1;
  }

  // Fallback for custom non-empty academic degree strings
  return 4;
};

export interface CoursePrerequisiteMeta {
  matchedCourse?: Course;
  matchedMaster?: MasterCourse;
  level: CourseLevel;
  isAdvanced: boolean;
  hasPrerequisites: boolean;
  prerequisiteCourses: string[];
  prerequisiteQualification: string;
  prerequisiteNotes: string;
}

export const getCoursePrerequisiteMeta = (
  courseName?: string,
  batchName?: string,
  courses: Course[] = [],
  masterCourses: MasterCourse[] = []
): CoursePrerequisiteMeta => {
  const normCourse = (courseName || '').trim().toLowerCase();
  const normBatch = (batchName || '').trim().toLowerCase();

  const matchedCourse = normCourse
    ? courses.find(
        (c) =>
          c.name.trim().toLowerCase() === normCourse &&
          (!normBatch || (c.batchNumber || '').trim().toLowerCase() === normBatch)
      ) || courses.find((c) => c.name.trim().toLowerCase() === normCourse)
    : undefined;

  const matchedMaster = normCourse
    ? masterCourses.find((m) => m.name.trim().toLowerCase() === normCourse)
    : undefined;

  const rawLevel = matchedCourse?.level || matchedMaster?.level;
  const inferredAdvanced = !rawLevel && /\badvanced\b/i.test(courseName || '');
  const level: CourseLevel = rawLevel || (inferredAdvanced ? 'advanced' : 'beginner');

  const prerequisiteCourses = Array.from(
    new Set(
      (matchedCourse?.prerequisiteCourses?.length
        ? matchedCourse.prerequisiteCourses
        : matchedMaster?.prerequisiteCourses || []
      )
        .map((c) => c.trim())
        .filter(Boolean)
    )
  );

  const prerequisiteQualification = (
    matchedCourse?.prerequisiteQualification ||
    matchedMaster?.prerequisiteQualification ||
    ''
  ).trim();

  const prerequisiteNotes = (
    matchedCourse?.prerequisiteNotes ||
    matchedMaster?.prerequisiteNotes ||
    ''
  ).trim();

  const isAdvanced = level === 'advanced';
  const hasPrerequisites =
    isAdvanced || prerequisiteCourses.length > 0 || Boolean(prerequisiteQualification);

  return {
    matchedCourse,
    matchedMaster,
    level,
    isAdvanced,
    hasPrerequisites,
    prerequisiteCourses,
    prerequisiteQualification,
    prerequisiteNotes,
  };
};

export const getKnownStudentCompletedCourses = (
  email: string,
  users: UserAccount[] = [],
  registrationRequests: RegistrationRequest[] = [],
  courses: Course[] = []
): string[] => {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) return [];

  const found = new Set<string>();
  const matchedUsers = users.filter((u) => u.email.trim().toLowerCase() === cleanEmail);
  matchedUsers.forEach((u) => {
    (u.completedCourses || []).forEach((c) => c.trim() && found.add(c.trim()));
    if (u.course?.trim()) {
      const courseRecord = courses.find(
        (c) => c.name.trim().toLowerCase() === u.course!.trim().toLowerCase()
      );
      if (!courseRecord || courseRecord.status === 'completed') {
        found.add(u.course.trim());
      }
    }
  });

  registrationRequests
    .filter((r) => r.email.trim().toLowerCase() === cleanEmail && r.status === 'approved')
    .forEach((r) => {
      (r.completedCourses || []).forEach((c) => c.trim() && found.add(c.trim()));
    });

  return Array.from(found);
};

export interface PrerequisiteValidationResult {
  valid: boolean;
  missingCourses: string[];
  qualificationMet: boolean;
  backgroundDeclared: boolean;
  needsConfirmation: boolean;
  errors: string[];
}

export const validateStudentPrerequisites = ({
  meta,
  declaredCompletedCourses = [],
  knownCompletedCourses = [],
  lastQualification = '',
  prerequisiteConfirmed = false,
}: {
  meta: CoursePrerequisiteMeta;
  declaredCompletedCourses?: string[];
  knownCompletedCourses?: string[];
  lastQualification?: string;
  prerequisiteConfirmed?: boolean;
}): PrerequisiteValidationResult => {
  if (!meta.hasPrerequisites) {
    return {
      valid: true,
      missingCourses: [],
      qualificationMet: true,
      backgroundDeclared: true,
      needsConfirmation: false,
      errors: [],
    };
  }

  const normalizedOwned = new Set(
    [...declaredCompletedCourses, ...knownCompletedCourses]
      .map((c) => c.trim().toLowerCase())
      .filter(Boolean)
  );

  const missingCourses = meta.prerequisiteCourses.filter(
    (reqCourse) => !normalizedOwned.has(reqCourse.trim().toLowerCase())
  );

  const reqRank = getQualificationRank(meta.prerequisiteQualification);
  const studentRank = getQualificationRank(lastQualification);
  const qualificationMet = reqRank === 0 || studentRank >= reqRank;

  const hasAnyBackground =
    normalizedOwned.size > 0 || studentRank > 0;
  const backgroundDeclared =
    meta.prerequisiteCourses.length > 0 || reqRank > 0 ? true : hasAnyBackground;

  const needsConfirmation = !prerequisiteConfirmed;

  const errors: string[] = [];
  if (missingCourses.length > 0) {
    errors.push(
      `Prerequisite course${missingCourses.length > 1 ? 's' : ''} required: ${missingCourses.join(', ')}.`
    );
  }
  if (!qualificationMet) {
    errors.push(
      `Minimum academic qualification required: ${meta.prerequisiteQualification}.`
    );
  }
  if (!backgroundDeclared) {
    errors.push(
      'This advanced course requires declaring at least one prior foundational course or your academic qualification.'
    );
  }
  if (needsConfirmation) {
    errors.push(
      'Please confirm that you meet the prerequisite requirements for this advanced course.'
    );
  }

  return {
    valid: errors.length === 0,
    missingCourses,
    qualificationMet,
    backgroundDeclared,
    needsConfirmation,
    errors,
  };
};
