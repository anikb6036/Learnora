import {
  ClassSchedule,
  Course,
  MasterCourse,
  ProgressRecord,
  StudentAssignment,
  StudentEvolution,
  UserAccount
} from '../types';
import { getStudentEnrolledCourse } from './paymentUtils';

export function normalizeBatchToken(val?: string | null): string {
  const clean = (val || '').trim().toLowerCase();
  if (!clean) return '';
  if (clean === 'batch a' || clean === 'batch-1' || clean === 'batch_a') return 'stb_001';
  if (clean === 'batch b' || clean === 'batch-2' || clean === 'batch_b') return 'stb_002';
  if (clean === 'batch c' || clean === 'batch-3' || clean === 'batch_c') return 'stb_003';
  if (clean === 'batch d' || clean === 'batch-4' || clean === 'batch_d') return 'stb_004';
  return clean;
}

export function isScheduleDateOnOrAfterJoinedDate(
  scheduleDate: string,
  joinedDateStr?: string
): boolean {
  if (!joinedDateStr || !scheduleDate) return true;
  try {
    const sDate = new Date(`${scheduleDate}T00:00:00`);
    let jDate: Date;
    const trimmedJoined = joinedDateStr.trim();

    if (trimmedJoined.includes('-') && !trimmedJoined.includes('T')) {
      const parts = trimmedJoined.split('-');
      if (parts[0].length === 4) {
        jDate = new Date(
          parseInt(parts[0], 10),
          parseInt(parts[1], 10) - 1,
          parseInt(parts[2], 10),
          0,
          0,
          0,
          0
        );
      } else {
        jDate = new Date(trimmedJoined);
      }
    } else if (trimmedJoined.includes('/')) {
      const parts = trimmedJoined.split('/');
      if (parts[2]?.length === 4) {
        const first = parseInt(parts[0], 10);
        const second = parseInt(parts[1], 10);
        const year = parseInt(parts[2], 10);
        const monthIndex = first > 12 ? second - 1 : first - 1;
        const day = first > 12 ? first : second;
        jDate = new Date(year, monthIndex, day, 0, 0, 0, 0);
      } else if (parts[0]?.length === 4) {
        jDate = new Date(
          parseInt(parts[0], 10),
          parseInt(parts[1], 10) - 1,
          parseInt(parts[2], 10),
          0,
          0,
          0,
          0
        );
      } else {
        jDate = new Date(trimmedJoined);
      }
    } else {
      jDate = new Date(trimmedJoined);
    }

    sDate.setHours(0, 0, 0, 0);
    jDate.setHours(0, 0, 0, 0);

    if (isNaN(sDate.getTime()) || isNaN(jDate.getTime())) return true;
    return sDate.getTime() >= jDate.getTime();
  } catch {
    return true;
  }
}

export function isCourseAssignedToInstructor(
  course: { assignedInstructorIds?: string[]; createdByInstructorId?: string } | null | undefined,
  instructorId?: string | null
): boolean {
  if (!course || !instructorId) return false;
  if (Array.isArray(course.assignedInstructorIds)) {
    return course.assignedInstructorIds.includes(instructorId);
  }
  return course.createdByInstructorId === instructorId;
}

export function filterCoursesForUser(courses: Course[], currentUser?: UserAccount | null): Course[] {
  if (!currentUser) return courses;
  if (currentUser.role === 'instructor') {
    return courses.filter(course => isCourseAssignedToInstructor(course, currentUser.id));
  }
  return courses;
}

export function filterMasterCoursesForUser(
  masterCourses: MasterCourse[],
  currentUser?: UserAccount | null
): MasterCourse[] {
  if (!currentUser) return masterCourses;
  if (currentUser.role === 'instructor') {
    return masterCourses.filter(master => isCourseAssignedToInstructor(master, currentUser.id));
  }
  return masterCourses;
}

function isCourseNameMatch(courseRef: string, course: Course): boolean {
  const refClean = courseRef.trim().replace(/\.+$/, '').toLowerCase();
  if (!refClean) return false;
  const cId = course.id?.trim().toLowerCase() || '';
  const cName = course.name?.trim().replace(/\.+$/, '').toLowerCase() || '';
  const cCode = course.code?.trim().toLowerCase() || '';
  return refClean === cName || refClean === cId || (Boolean(cCode) && refClean === cCode);
}

function isBatchMatch(batchRef: string | undefined, course: Course): boolean {
  const refClean = normalizeBatchToken(batchRef);
  if (!refClean || refClean === 'all') return true;
  const cBatch = normalizeBatchToken(course.batchNumber);
  if (!cBatch) return true;
  const cCode = course.code?.trim().toLowerCase() || '';
  const cId = course.id?.trim().toLowerCase() || '';
  return refClean === cBatch || (Boolean(cCode) && refClean === cCode) || refClean === cId;
}

export function isStudentEnrolledInCourse(student: UserAccount, course: Course): boolean {
  if (!student || student.role !== 'student' || !student.course || !course) return false;
  if (!isCourseNameMatch(student.course, course)) return false;
  return isBatchMatch(student.batch, course);
}

export function isStudentEnrolledInInstructorCourses(
  student: UserAccount,
  allCourses: Course[],
  instructorId?: string | null
): boolean {
  if (!student || student.role !== 'student' || !instructorId || !student.course) return false;

  const exactMatches = allCourses.filter(c => isStudentEnrolledInCourse(student, c));
  if (exactMatches.length > 0) {
    return exactMatches.some(c => isCourseAssignedToInstructor(c, instructorId));
  }

  // Only fall back to loose matching if student did not specify a batch (avoid leaking across batches)
  const studentBatchClean = normalizeBatchToken(student.batch);
  if (!studentBatchClean || studentBatchClean === 'all') {
    const fallbackCourse = getStudentEnrolledCourse(student, allCourses);
    if (fallbackCourse) {
      return isCourseAssignedToInstructor(fallbackCourse, instructorId);
    }
  }

  return false;
}

export function filterStudentsForUser(
  students: UserAccount[],
  allCourses: Course[],
  currentUser?: UserAccount | null
): UserAccount[] {
  if (!currentUser || currentUser.role !== 'instructor') return students;
  return students.filter(student =>
    isStudentEnrolledInInstructorCourses(student, allCourses, currentUser.id)
  );
}

export function filterUsersForUser(
  users: UserAccount[],
  allCourses: Course[],
  currentUser?: UserAccount | null
): UserAccount[] {
  if (!currentUser || currentUser.role !== 'instructor') return users;
  return users.filter(user => {
    if (user.role !== 'student') return true;
    return isStudentEnrolledInInstructorCourses(user, allCourses, currentUser.id);
  });
}

function doesRecordMatchCourseAndBatch(
  courseRef: string | undefined,
  batchRef: string | undefined,
  course: Course
): boolean {
  if (!courseRef || courseRef === 'All') return false;
  if (!isCourseNameMatch(courseRef, course)) return false;
  return isBatchMatch(batchRef, course);
}

export function isScheduleVisibleToInstructor(
  cl: ClassSchedule,
  instructor?: UserAccount | null
): boolean {
  if (!instructor || instructor.role !== 'instructor') return true;
  const isAssignedToMe =
    cl.instructorId === instructor.id ||
    (!cl.instructorId && cl.createdById === instructor.id);
  if (!isAssignedToMe) return false;

  const actionDate = (cl.assignedAt || cl.createdAt || '').split('T')[0];
  return (
    isScheduleDateOnOrAfterJoinedDate(cl.date, instructor.joinedDate) ||
    (Boolean(actionDate) && isScheduleDateOnOrAfterJoinedDate(actionDate, instructor.joinedDate))
  );
}

export function filterSchedulesForUser(
  schedules: ClassSchedule[],
  _allCourses: Course[],
  currentUser?: UserAccount | null
): ClassSchedule[] {
  if (!currentUser || currentUser.role !== 'instructor') return schedules;
  return schedules.filter(cl => isScheduleVisibleToInstructor(cl, currentUser));
}

export function filterProgressRecordsForUser(
  progressRecords: ProgressRecord[],
  scopedStudents: UserAccount[],
  currentUser?: UserAccount | null
): ProgressRecord[] {
  if (!currentUser || currentUser.role !== 'instructor') return progressRecords;
  const allowedStudentIds = new Set(scopedStudents.map(s => s.id));
  return progressRecords.filter(rec => allowedStudentIds.has(rec.studentId));
}

export function filterAssignmentsForUser(
  assignments: StudentAssignment[],
  allCourses: Course[],
  currentUser?: UserAccount | null
): StudentAssignment[] {
  if (!currentUser || currentUser.role !== 'instructor') return assignments;
  return assignments.filter(asg => {
    if (!asg.course || asg.course === 'All') {
      return asg.instructorId === currentUser.id;
    }
    const exactCourseMatches = allCourses.filter(c =>
      doesRecordMatchCourseAndBatch(asg.course, asg.batch, c)
    );
    if (exactCourseMatches.length > 0) {
      return exactCourseMatches.some(c => isCourseAssignedToInstructor(c, currentUser.id));
    }
    return false;
  });
}

export function filterEvolutionsForUser(
  evolutions: StudentEvolution[],
  scopedStudents: UserAccount[],
  allCourses: Course[],
  currentUser?: UserAccount | null
): StudentEvolution[] {
  if (!currentUser || currentUser.role !== 'instructor') return evolutions;
  const allowedStudentIds = new Set(scopedStudents.map(s => s.id));
  return evolutions.filter(ev => {
    if (!allowedStudentIds.has(ev.studentId)) return false;
    if (!ev.course || ev.course === 'All') return true;
    const exactCourseMatches = allCourses.filter(c =>
      doesRecordMatchCourseAndBatch(ev.course, ev.batch, c)
    );
    if (exactCourseMatches.length > 0) {
      return exactCourseMatches.some(c => isCourseAssignedToInstructor(c, currentUser.id));
    }
    return false;
  });
}
