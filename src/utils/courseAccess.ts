import { Course, MasterCourse, UserAccount } from '../types';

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
