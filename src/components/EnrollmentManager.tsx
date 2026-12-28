/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { UserAccount, UserRole, ClassSchedule, RegistrationRequest, StudentBatch, Course, MasterCourse, ProgressRecord } from '../types';
import { UserPlus, Search, User, Filter, Trash2, Mail, Phone, Calendar, ArrowRight, ArrowLeftRight, BookOpen, Check, X, ShieldAlert, ShieldCheck, MapPin, GraduationCap, Camera, Upload, Pencil, Clock, Video, CheckCircle2, AlertTriangle, Users, UserCheck, UserX } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MODAL_BACKDROP_MOTION, MODAL_SPRING_MOTION } from '../utils/modalMotion';
import { COUNTRY_PHONE_CONFIGS } from '../countryPhoneData';
import { compressImage } from '../imageUtils';
import { getStudentPaymentAccess, buildPaidUserUpdate, buildLockedMonthlyUserUpdate, formatShortBlockDate } from '../utils/paymentUtils';
import { dedupeRepeatedLastName } from '../utils/nameUtils';
import { QUALIFICATION_OPTIONS, getCoursePrerequisiteMeta, getKnownStudentCompletedCourses, validateStudentPrerequisites } from '../utils/prerequisiteUtils';

interface EnrollmentManagerProps {
  currentUser: UserAccount;
  students: UserAccount[];
  instructors: UserAccount[];
  subAdmins?: UserAccount[];
  schedules: ClassSchedule[];
  batches?: StudentBatch[];
  courses?: Course[];
  masterCourses?: MasterCourse[];
  progressRecords?: ProgressRecord[];
  onAddStudent: (student: Omit<UserAccount, 'id' | 'joinedDate'>) => void;
  onAddInstructor?: (instructor: Omit<UserAccount, 'id' | 'joinedDate'>) => void;
  onAddSubAdmin?: (subAdmin: Omit<UserAccount, 'id' | 'joinedDate'>) => void;
  onRemoveStudent: (id: string) => void;
  onRemoveInstructor?: (id: string) => void;
  onRemoveSubAdmin?: (id: string) => void;
  onEnrollStudentInClass: (studentId: string, classId: string) => void;
  registrationRequests: RegistrationRequest[];
  onApproveRequest: (id: string) => void;
  onRejectRequest: (id: string) => void;
  onUpdateStudent?: (updatedStudent: UserAccount) => void;
  onChangeUserRole?: (userId: string, newRole: UserRole) => void;
  onUpdateRegistrationRequest?: (updatedReq: RegistrationRequest) => void;
  onImpersonateStudent?: (student: UserAccount) => void;
}

function ProfileAvatar({ name, src }: { name: string; src?: string }) {
  const [failed, setFailed] = useState(false);
  const initial = (name || '?').trim().charAt(0).toUpperCase();

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name}
        onError={() => setFailed(true)}
        referrerPolicy="no-referrer"
        className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-zinc-900 shrink-0"
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className="w-8 h-8 rounded-full border border-slate-200 dark:border-white/10 bg-[#F2F0EA] dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 flex items-center justify-center text-[12px] font-semibold shrink-0"
    >
      {initial}
    </div>
  );
}

function formatJoinedLabel(dateStr?: string): string {
  if (!dateStr) return '—';
  const joined = new Date(dateStr);
  if (isNaN(joined.getTime())) return '—';
  return joined.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function EnrollmentManager({
  currentUser,
  students,
  instructors,
  subAdmins = [],
  schedules,
  batches = [],
  courses = [],
  masterCourses = [],
  progressRecords = [],
  onAddStudent,
  onAddInstructor,
  onAddSubAdmin,
  onRemoveStudent,
  onRemoveInstructor,
  onRemoveSubAdmin,
  onEnrollStudentInClass,
  registrationRequests,
  onApproveRequest,
  onRejectRequest,
  onUpdateStudent,
  onChangeUserRole,
  onUpdateRegistrationRequest,
  onImpersonateStudent
}: EnrollmentManagerProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedInstructorId, setSelectedInstructorId] = useState<'all' | string>('all');
  const [selectedCourseName, setSelectedCourseName] = useState<'all' | string>('all');
  const [selectedBatchName, setSelectedBatchName] = useState<'all' | string>('all');
  const [attendanceFilter, setAttendanceFilter] = useState<'all' | 'good' | 'low' | 'none'>('all');
  const [showAddForm, setShowAddForm] = useState(false);
  const [addFormType, setAddFormType] = useState<'student' | 'instructor' | 'sub-admin'>('student');
  const [activeListView, setActiveListView] = useState<'students' | 'instructors' | 'sub-admins'>('students');

  // Interview schedule system states
  const [schedulingRequest, setSchedulingRequest] = useState<RegistrationRequest | null>(null);
  const [interviewDate, setInterviewDate] = useState('');
  const [interviewTime, setInterviewTime] = useState('');
  const [interviewStatus, setInterviewStatus] = useState<'not_scheduled' | 'scheduled' | 'completed' | 'cancelled'>('not_scheduled');
  const [interviewNotes, setInterviewNotes] = useState('');

  const handleOpenInterviewScheduler = (req: RegistrationRequest) => {
    setSchedulingRequest(req);
    setInterviewDate(req.interviewDate || '');
    setInterviewTime(req.interviewTime || '');
    setInterviewStatus(req.interviewStatus || 'not_scheduled');
    setInterviewNotes(req.interviewNotes || '');
  };

  const handleSaveInterview = () => {
    if (!schedulingRequest || !onUpdateRegistrationRequest) return;
    onUpdateRegistrationRequest({
      ...schedulingRequest,
      interviewDate,
      interviewTime,
      interviewStatus,
      interviewNotes
    });
    setSchedulingRequest(null);
  };

  // Edit Student level states
  const [editingStudent, setEditingStudent] = useState<UserAccount | null>(null);
  const [userToDelete, setUserToDelete] = useState<{ id: string; name: string; role: 'student' | 'instructor' | 'sub-admin' } | null>(null);
  const [roleChangeTarget, setRoleChangeTarget] = useState<{ user: UserAccount; targetRole: 'admin' | 'sub-admin' | 'instructor' } | null>(null);
  const [pendingStudentUpdate, setPendingStudentUpdate] = useState<UserAccount | null>(null);
  const [paymentSettleStudent, setPaymentSettleStudent] = useState<UserAccount | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPhoneRaw, setEditPhoneRaw] = useState('');
  const [editPhonePrefix, setEditPhonePrefix] = useState('+91');
  const [editPhoneError, setEditPhoneError] = useState('');
  const [editAssignedInstructorId, setEditAssignedInstructorId] = useState('');
  const [editFatherName, setEditFatherName] = useState('');
  const [editFatherPhoneRaw, setEditFatherPhoneRaw] = useState('');
  const [editFatherPhonePrefix, setEditFatherPhonePrefix] = useState('+91');
  const [editFatherPhoneError, setEditFatherPhoneError] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editLastQualification, setEditLastQualification] = useState('');
  const [editGender, setEditGender] = useState('');
  const [editDob, setEditDob] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [editAvatarError, setEditAvatarError] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editPassword, setEditPassword] = useState('');

  React.useEffect(() => {
    if (currentUser.role === 'instructor' && activeListView !== 'students') {
      setActiveListView('students');
    } else if (currentUser.role === 'sub-admin' && activeListView === 'sub-admins') {
      setActiveListView('students');
    }
  }, [currentUser.role, activeListView]);

  // New Student state
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newInstructorId, setNewInstructorId] = useState('');
  const [newFatherName, setNewFatherName] = useState('');
  const [newFatherPhone, setNewFatherPhone] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newLastQualification, setNewLastQualification] = useState('');
  const [newGender, setNewGender] = useState('');
  const [newDob, setNewDob] = useState('');
  const [newAvatarUrl, setNewAvatarUrl] = useState('');
  const [newAvatarError, setNewAvatarError] = useState('');
  const [newBatch, setNewBatch] = useState('Batch A');
  const [editBatch, setEditBatch] = useState('Batch A');
  const [newCourse, setNewCourse] = useState('');
  const [editCourse, setEditCourse] = useState('');
  const [newCompletedCourses, setNewCompletedCourses] = useState<string[]>([]);
  const [newCustomPrereqCourse, setNewCustomPrereqCourse] = useState('');
  const [newPrereqOverride, setNewPrereqOverride] = useState(false);
  const [newPrereqError, setNewPrereqError] = useState('');
  const [editCompletedCourses, setEditCompletedCourses] = useState<string[]>([]);
  const [editCustomPrereqCourse, setEditCustomPrereqCourse] = useState('');
  const [editPrereqOverride, setEditPrereqOverride] = useState(false);
  const [editPrereqError, setEditPrereqError] = useState('');
  const [editSpecialization, setEditSpecialization] = useState('');
  const [editPaymentStatus, setEditPaymentStatus] = useState<'pending' | 'paid'>('pending');

  // Phone country verification states
  const [newPhonePrefix, setNewPhonePrefix] = useState('+91');
  const [newPhoneError, setNewPhoneError] = useState('');
  const [newFatherPhonePrefix, setNewFatherPhonePrefix] = useState('+91');
  const [newFatherPhoneError, setNewFatherPhoneError] = useState('');

  // New Instructor state
  const [newSpecialization, setNewSpecialization] = useState('');
  const [newInstructorUsername, setNewInstructorUsername] = useState('');
  const [newInstructorPassword, setNewInstructorPassword] = useState('');
  const [newInstructorCanPublish, setNewInstructorCanPublish] = useState(true);
  const [editInstructorCanPublish, setEditInstructorCanPublish] = useState(true);
  const [editRole, setEditRole] = useState<UserRole>('student');

  // Class enrollment state
  const [enrollmentStudentId, setEnrollmentStudentId] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    // Validate main phone number length if input is present
    if (newPhone) {
      const config = COUNTRY_PHONE_CONFIGS.find(c => c.code === newPhonePrefix);
      const reqLen = config ? config.length : 10;
      if (newPhone.length !== reqLen) {
        setNewPhoneError(`Phone number must be exactly ${reqLen} digits for ${newPhonePrefix}`);
        return;
      }
    }
    setNewPhoneError('');

    // Validate father's phone number length if student form has input present
    if (addFormType === 'student' && newFatherPhone) {
      const config = COUNTRY_PHONE_CONFIGS.find(c => c.code === newFatherPhonePrefix);
      const reqLen = config ? config.length : 10;
      if (newFatherPhone.length !== reqLen) {
        setNewFatherPhoneError(`Father's phone number must be exactly ${reqLen} digits for ${newFatherPhonePrefix}`);
        return;
      }
    }
    setNewFatherPhoneError('');

    const formattedPhone = newPhone ? `${newPhonePrefix} ${newPhone}` : undefined;
    const formattedFatherPhone = newFatherPhone ? `${newFatherPhonePrefix} ${newFatherPhone}` : undefined;

    if (addFormType === 'instructor' && ['admin', 'sub-admin'].includes(currentUser.role)) {
      if (!newName || !newEmail || !newInstructorUsername || !newInstructorPassword) return;
      if (onAddInstructor) {
        onAddInstructor({
          name: newName,
          email: newEmail,
          phone: formattedPhone,
          role: 'instructor',
          specialization: newSpecialization || undefined,
          username: newInstructorUsername,
          password: newInstructorPassword,
          avatarUrl: newAvatarUrl || undefined,
          canPublishCourses: newInstructorCanPublish
        });
      }

      // Reset Form
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewPhonePrefix('+91');
      setNewPhoneError('');
      setNewSpecialization('');
      setNewInstructorUsername('');
      setNewInstructorPassword('');
      setNewInstructorCanPublish(true);
      setNewAvatarUrl('');
      setNewAvatarError('');
      setShowAddForm(false);
    } else if (addFormType === 'sub-admin' && ['admin', 'sub-admin'].includes(currentUser.role)) {
      if (!newName || !newEmail || !newInstructorUsername || !newInstructorPassword) return;
      if (onAddSubAdmin) {
        onAddSubAdmin({
          name: newName,
          email: newEmail,
          phone: formattedPhone,
          role: 'sub-admin',
          username: newInstructorUsername,
          password: newInstructorPassword,
          avatarUrl: newAvatarUrl || undefined
        });
      }

      // Reset Form
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewPhonePrefix('+91');
      setNewPhoneError('');
      setNewInstructorUsername('');
      setNewInstructorPassword('');
      setNewAvatarUrl('');
      setNewAvatarError('');
      setShowAddForm(false);
    } else {
      if (!newName || !newEmail) return;
      const prereqMeta = getCoursePrerequisiteMeta(newCourse, newBatch, courses, masterCourses);
      const knownCompleted = getKnownStudentCompletedCourses(newEmail, students, registrationRequests, courses);
      const canOverride = ['admin', 'sub-admin'].includes(currentUser.role) && newPrereqOverride;

      if (newCourse && prereqMeta.hasPrerequisites && !canOverride) {
        const prereqCheck = validateStudentPrerequisites({
          meta: prereqMeta,
          declaredCompletedCourses: newCompletedCourses,
          knownCompletedCourses: knownCompleted,
          lastQualification: newLastQualification,
          prerequisiteConfirmed: true,
        });
        if (!prereqCheck.valid) {
          setNewPrereqError(prereqCheck.errors[0]);
          return;
        }
      }
      setNewPrereqError('');

      const mergedCompleted = Array.from(
        new Set([...knownCompleted, ...newCompletedCourses].map(c => c.trim()).filter(Boolean))
      );

      onAddStudent({
        name: newName,
        email: newEmail,
        phone: formattedPhone,
        role: 'student',
        assignedInstructorId: newInstructorId || undefined,
        fatherName: newFatherName || undefined,
        fatherPhone: formattedFatherPhone,
        address: newAddress || undefined,
        lastQualification: newLastQualification || undefined,
        gender: newGender || undefined,
        dob: newDob || undefined,
        avatarUrl: newAvatarUrl || undefined,
        batch: newBatch,
        course: newCourse || undefined,
        completedCourses: mergedCompleted.length > 0 ? mergedCompleted : undefined,
        prerequisiteVerified: prereqMeta.hasPrerequisites ? true : undefined
      });

      // Reset Form
      setNewName('');
      setNewEmail('');
      setNewPhone('');
      setNewPhonePrefix('+91');
      setNewPhoneError('');
      setNewInstructorId('');
      setNewFatherName('');
      setNewFatherPhone('');
      setNewFatherPhonePrefix('+91');
      setNewFatherPhoneError('');
      setNewAddress('');
      setNewLastQualification('');
      setNewGender('');
      setNewDob('');
      setNewAvatarUrl('');
      setNewAvatarError('');
      setNewBatch('Batch A');
      setNewCourse('');
      setNewCompletedCourses([]);
      setNewCustomPrereqCourse('');
      setNewPrereqOverride(false);
      setNewPrereqError('');
      setShowAddForm(false);
    }
  };

  const filteredStudents = students.filter(student => {
    if (currentUser.role === 'student' && student.id !== currentUser.id) {
      return false;
    }
    const matchesSearch = student.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          student.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          (student.universalId && student.universalId.toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesInstructor = selectedInstructorId === 'all' || student.assignedInstructorId === selectedInstructorId;
    const matchesCourse = selectedCourseName === 'all' || student.course === selectedCourseName;
    const matchesBatch = selectedBatchName === 'all' || student.batch === selectedBatchName;

    // Calculate attendance rate for filtering
    const studentRecords = progressRecords.filter(r => r.studentId === student.id);
    const totalClasses = studentRecords.length;
    const presentClasses = studentRecords.filter(r => r.attendanceStatus === 'present').length;
    const attendanceRate = totalClasses > 0 ? (presentClasses / totalClasses) * 100 : null;

    let matchesAttendance = true;
    if (attendanceFilter === 'good') {
      matchesAttendance = attendanceRate !== null && attendanceRate >= 80;
    } else if (attendanceFilter === 'low') {
      matchesAttendance = attendanceRate !== null && attendanceRate < 80;
    } else if (attendanceFilter === 'none') {
      matchesAttendance = attendanceRate === null;
    }

    return matchesSearch && matchesInstructor && matchesCourse && matchesBatch && matchesAttendance;
  });

  const filteredInstructors = instructors.filter(ins => {
    return ins.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
           ins.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
           (ins.specialization && ins.specialization.toLowerCase().includes(searchTerm.toLowerCase()));
  });

  const filteredSubAdmins = subAdmins.filter(sa => {
    return sa.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
           sa.email.toLowerCase().includes(searchTerm.toLowerCase());
  });

  const getInstructorName = (instructorId?: string) => {
    if (!instructorId) return 'Not Assigned';
    const found = instructors.find(i => i.id === instructorId);
    return found ? found.name : 'Unknown Instructor';
  };

  const getEnrolledClasses = (studentId: string) => {
    return schedules.filter(cl => cl.enrolledStudentIds.includes(studentId));
  };

  return (
    <div className="space-y-6">
      {/* Metrics Summary Strip */}
      {currentUser.role !== 'student' && (() => {
        const unassignedCount = students.filter(
          s => !s.assignedInstructorId || !instructors.some(i => i.id === s.assignedInstructorId)
        ).length;
        const avgClasses =
          students.length > 0
            ? (students.reduce((acc, s) => acc + getEnrolledClasses(s.id).length, 0) / students.length).toFixed(1)
            : '0.0';

        return (
          <div className="bg-white dark:bg-[#09090b] border border-slate-200 dark:border-white/10 rounded-md overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-white/10">
              <div className="px-6 py-5">
                <p className="text-[13px] font-medium text-slate-600 dark:text-zinc-400">
                  Total enrolled students
                </p>
                <p className="text-[32px] font-bold text-slate-900 dark:text-white mt-1 leading-tight tabular-nums font-[Georgia,'Times_New_Roman',serif]">
                  {students.length}
                </p>
                <p className="text-[12px] text-slate-500 dark:text-zinc-500 mt-1.5">
                  Registered across all batches
                </p>
              </div>

              <div className="px-6 py-5">
                <p className="text-[13px] font-medium text-slate-600 dark:text-zinc-400">
                  Pending mentor assignment
                </p>
                <p className="text-[32px] font-bold text-slate-900 dark:text-white mt-1 leading-tight tabular-nums font-[Georgia,'Times_New_Roman',serif]">
                  {unassignedCount}
                </p>
                <p className="text-[12px] text-slate-500 dark:text-zinc-500 mt-1.5">
                  {unassignedCount > 0 ? 'Needs an instructor assigned' : 'All students have an instructor'}
                </p>
              </div>

              <div className="px-6 py-5">
                <p className="text-[13px] font-medium text-slate-600 dark:text-zinc-400">
                  Average classes per student
                </p>
                <p className="text-[32px] font-bold text-slate-900 dark:text-white mt-1 leading-tight tabular-nums font-[Georgia,'Times_New_Roman',serif]">
                  {avgClasses}
                </p>
                <p className="text-[12px] text-slate-500 dark:text-zinc-500 mt-1.5">
                  Based on active class schedules
                </p>
              </div>
            </div>
          </div>
        );
      })()}

      {['admin', 'sub-admin'].includes(currentUser.role) && (() => {
        const pendingRequests = registrationRequests.filter(r => r.status === 'pending');

        return (
          <section className="bg-white dark:bg-[#09090b] border border-slate-200 dark:border-white/10 rounded-md overflow-hidden mb-6">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 bg-[#F7F6F2] dark:bg-white/[0.02] flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
              <div>
                <h3 className="text-[19px] font-bold text-slate-900 dark:text-white font-[Georgia,'Times_New_Roman',serif]">
                  Student Admission Requests
                </h3>
                <p className="text-[13px] text-slate-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                  Review applications submitted through the public registration form. Approving an application creates the student account and sends their confirmation details.
                </p>
              </div>
              <span className="text-[12px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap shrink-0 tabular-nums">
                {pendingRequests.length === 0
                  ? '0 pending'
                  : `${pendingRequests.length} awaiting review`}
              </span>
            </div>

            {pendingRequests.length === 0 ? (
              <div className="px-6 py-9 text-[13px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                <p className="font-semibold text-slate-800 dark:text-zinc-200">
                  No pending applications right now.
                </p>
                <p className="mt-1 max-w-xl">
                  When a new student submits the public registration form, their application details will be listed here for you to schedule an interview, decline, or approve.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-white/10">
                {pendingRequests.map(req => {
                  const matchedCourse = req.course
                    ? courses.find(
                        c =>
                          c.name.trim().toLowerCase() === req.course!.trim().toLowerCase() &&
                          (!req.batch || (c.batchNumber || '').trim().toLowerCase() === req.batch.trim().toLowerCase())
                      ) || courses.find(c => c.name.trim().toLowerCase() === req.course!.trim().toLowerCase())
                    : undefined;
                  const requiresExam =
                    req.requiresAdmissionExam !== undefined
                      ? req.requiresAdmissionExam
                      : matchedCourse?.requiresAdmissionExam !== undefined
                      ? matchedCourse.requiresAdmissionExam
                      : true;

                  const prereqMeta = getCoursePrerequisiteMeta(req.course, req.batch, courses, masterCourses);
                  const knownCompleted = getKnownStudentCompletedCourses(req.email, students, registrationRequests, courses);
                  const prereqValidation = prereqMeta.hasPrerequisites
                    ? validateStudentPrerequisites({
                        meta: prereqMeta,
                        declaredCompletedCourses: req.completedCourses || [],
                        knownCompletedCourses: knownCompleted,
                        lastQualification: req.lastQualification,
                        prerequisiteConfirmed: req.prerequisiteVerified ?? true,
                      })
                    : null;

                  const examSummary = !requiresExam
                    ? 'Not required (direct enrollment)'
                    : req.examPassed
                    ? `Passed (${req.examScore ?? 0}%)`
                    : typeof req.examScore === 'number'
                    ? `Score ${req.examScore}% (below pass mark)`
                    : 'Pending attempt';

                  const interviewLabel =
                    req.interviewStatus === 'scheduled'
                      ? 'Scheduled'
                      : req.interviewStatus === 'completed'
                      ? 'Completed'
                      : req.interviewStatus === 'cancelled'
                      ? 'Cancelled'
                      : 'Not scheduled';

                  return (
                    <div key={req.id} className="px-6 py-5 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          {req.avatarUrl ? (
                            <img
                              src={req.avatarUrl}
                              alt={req.name}
                              className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-white/10 shrink-0"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 shrink-0 text-sm font-semibold">
                              {(req.name || '?').slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <div>
                            <p className="text-[15px] font-bold text-slate-900 dark:text-white leading-snug">
                              {req.name}
                            </p>
                            <p className="text-[12px] text-slate-500 dark:text-zinc-400 tabular-nums">
                              Submitted {req.submittedDate} &middot; Status: <span className="font-semibold text-amber-700 dark:text-amber-400">Pending</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleOpenInterviewScheduler(req)}
                            className="px-3 py-1.5 border border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-zinc-200 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Schedule Interview
                          </button>
                          <button
                            type="button"
                            onClick={() => onRejectRequest(req.id)}
                            className="px-3 py-1.5 border border-rose-300 dark:border-rose-900/50 bg-white dark:bg-transparent hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-700 dark:text-rose-400 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Decline
                          </button>
                          <button
                            type="button"
                            onClick={() => onApproveRequest(req.id)}
                            className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Approve &amp; Enroll
                          </button>
                        </div>
                      </div>

                      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2.5 text-[13px] border-t border-slate-100 dark:border-white/5 pt-3.5">
                        <div>
                          <dt className="text-[11px] font-semibold text-slate-500 dark:text-zinc-500">Email</dt>
                          <dd className="text-slate-800 dark:text-zinc-200 truncate">{req.email}</dd>
                        </div>
                        {req.phone && (
                          <div>
                            <dt className="text-[11px] font-semibold text-slate-500 dark:text-zinc-500">Phone</dt>
                            <dd className="text-slate-800 dark:text-zinc-200 tabular-nums">{req.phone}</dd>
                          </div>
                        )}
                        {req.course && (
                          <div>
                            <dt className="text-[11px] font-semibold text-slate-500 dark:text-zinc-500">Course</dt>
                            <dd className="text-slate-900 dark:text-white font-semibold">{req.course}</dd>
                          </div>
                        )}
                        <div>
                          <dt className="text-[11px] font-semibold text-slate-500 dark:text-zinc-500">Assigned Mentor</dt>
                          <dd className="text-slate-800 dark:text-zinc-200">{getInstructorName(req.assignedInstructorId)}</dd>
                        </div>
                        {req.lastQualification && (
                          <div>
                            <dt className="text-[11px] font-semibold text-slate-500 dark:text-zinc-500">Qualification</dt>
                            <dd className="text-slate-800 dark:text-zinc-200">{req.lastQualification}</dd>
                          </div>
                        )}
                        {req.fatherName && (
                          <div>
                            <dt className="text-[11px] font-semibold text-slate-500 dark:text-zinc-500">Father&apos;s Name</dt>
                            <dd className="text-slate-800 dark:text-zinc-200">{req.fatherName}</dd>
                          </div>
                        )}
                        {req.gender && (
                          <div>
                            <dt className="text-[11px] font-semibold text-slate-500 dark:text-zinc-500">Gender</dt>
                            <dd className="text-slate-800 dark:text-zinc-200">{req.gender}</dd>
                          </div>
                        )}
                        {req.dob && (
                          <div>
                            <dt className="text-[11px] font-semibold text-slate-500 dark:text-zinc-500">Date of Birth</dt>
                            <dd className="text-slate-800 dark:text-zinc-200 tabular-nums">{req.dob}</dd>
                          </div>
                        )}
                        <div>
                          <dt className="text-[11px] font-semibold text-slate-500 dark:text-zinc-500">Admission Exam</dt>
                          <dd
                            className={`font-medium ${
                              !requiresExam || req.examPassed
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : typeof req.examScore === 'number'
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-amber-700 dark:text-amber-400'
                            }`}
                          >
                            {examSummary}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] font-semibold text-slate-500 dark:text-zinc-500">Interview</dt>
                          <dd className="text-slate-800 dark:text-zinc-200">
                            {interviewLabel}
                            {req.interviewStatus && req.interviewStatus !== 'not_scheduled' && req.interviewDate
                              ? ` · ${req.interviewDate}${req.interviewTime ? `, ${req.interviewTime}` : ''}`
                              : ''}
                          </dd>
                        </div>
                        <div className="sm:col-span-2 lg:col-span-1">
                          <dt className="text-[11px] font-semibold text-slate-500 dark:text-zinc-500">Draft Login</dt>
                          <dd className="text-slate-800 dark:text-zinc-200 font-mono text-[12px]">
                            {req.username} / {req.password}
                          </dd>
                        </div>
                        {req.address && (
                          <div className="sm:col-span-2 lg:col-span-3">
                            <dt className="text-[11px] font-semibold text-slate-500 dark:text-zinc-500">Address</dt>
                            <dd className="text-slate-800 dark:text-zinc-200">{req.address}</dd>
                          </div>
                        )}
                        {prereqMeta.hasPrerequisites && prereqValidation && (
                          <div className="sm:col-span-2 lg:col-span-3">
                            <dt className="text-[11px] font-semibold text-slate-500 dark:text-zinc-500">
                              Prerequisites ({prereqMeta.level})
                            </dt>
                            <dd
                              className={`font-medium ${
                                prereqValidation.valid
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-amber-700 dark:text-amber-400'
                              }`}
                            >
                              {prereqValidation.valid
                                ? `Verified${req.completedCourses?.length ? ` (${req.completedCourses.join(', ')})` : ''}`
                                : prereqValidation.errors[0]}
                            </dd>
                          </div>
                        )}
                        {req.interviewNotes && req.interviewStatus && req.interviewStatus !== 'not_scheduled' && (
                          <div className="sm:col-span-2 lg:col-span-3">
                            <dt className="text-[11px] font-semibold text-slate-500 dark:text-zinc-500">Interview Notes</dt>
                            <dd className="text-slate-700 dark:text-zinc-300 italic">
                              &ldquo;{req.interviewNotes}&rdquo;
                            </dd>
                          </div>
                        )}
                      </dl>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        );
      })()}

      <section className="bg-white dark:bg-[#09090b] rounded-md border border-slate-200 dark:border-white/10 overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 dark:border-white/10 bg-[#F7F6F2] dark:bg-white/[0.02] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h1 className="text-[21px] font-bold text-slate-900 dark:text-white leading-snug font-[Georgia,'Times_New_Roman',serif]">
              Student Enrollment &amp; Profiles
            </h1>
            <p className="text-[13px] text-slate-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
              Manage student records, assigned instructors, payment status, and staff accounts.
            </p>
          </div>

          {['admin', 'sub-admin', 'instructor'].includes(currentUser.role) && (
            <button
              type="button"
              onClick={() => setShowAddForm(!showAddForm)}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 rounded-md text-[13px] font-semibold transition-colors cursor-pointer select-none whitespace-nowrap shrink-0"
            >
              {showAddForm
                ? 'Close Form'
                : ['admin', 'sub-admin'].includes(currentUser.role)
                ? '+ Register Account'
                : '+ Register Student'}
            </button>
          )}
        </div>

        <div className="px-6 pt-5">

        {/* Dynamic Add Student Form */}
        <AnimatePresence>
          {showAddForm && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden mb-6"
            >
              <form
                onSubmit={handleSubmit}
                className="p-5 rounded-2xl bg-slate-50 dark:bg-[#0F0F11] border border-slate-100 dark:border-white/5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end"
              >
                {/* Manual Photo Upload Section */}
                <div className="md:col-span-2 lg:col-span-4">
                  <div className="space-y-1.5 max-w-xl">
                    <label className="text-xs   text-slate-500 dark:text-slate-400 block font-bold">Profile Photo (Maximum 150KB)</label>
                    <div className="flex items-center gap-4 p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
                      {newAvatarUrl ? (
                        <div className="relative">
                          <img 
                            src={newAvatarUrl} 
                            alt="Preview" 
                            className="w-12 h-12 rounded-full object-cover border-2 border-amber-500 shadow-xs"
                            referrerPolicy="no-referrer"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setNewAvatarUrl('');
                              setNewAvatarError('');
                            }}
                            className="absolute -top-1 -right-1 bg-rose-500 text-white rounded-full p-0.5 hover:bg-rose-600 transition shadow"
                            title="Remove Photo"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-400 dark:text-slate-600">
                          <Camera className="w-5 h-5" />
                        </div>
                      )}
                      <div className="flex-1 space-y-1">
                        <input
                          type="file"
                          id="manual-avatar-upload"
                          accept="image/*"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              setNewAvatarError('');
                              const compressedUrl = await compressImage(file);
                              setNewAvatarUrl(compressedUrl);
                            } catch (err) {
                              setNewAvatarError("Could not process photo.");
                              setNewAvatarUrl('');
                            }
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                        <label
                          htmlFor="manual-avatar-upload"
                          className="inline-flex items-center gap-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 px-2.5 py-1 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer text-slate-705 dark:text-slate-300 transition"
                        >
                          <Upload className="w-3 h-3" />
                          {newAvatarUrl ? 'Change' : 'Select Photo'}
                        </label>
                        <p className="text-xs text-slate-400 dark:text-gray-500 font-medium">
                          Strictly maximum file size 150KB.
                        </p>
                        {newAvatarError && (
                          <p className="text-xs text-rose-500 font-bold">
                            {newAvatarError}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {['admin', 'sub-admin'].includes(currentUser.role) && (
                  <div className="md:col-span-2 lg:col-span-4 mb-2 flex gap-1.5 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200/50 dark:border-white/5 rounded-2xl w-full max-w-md">
                    <button
                      type="button"
                      onClick={() => setAddFormType('student')}
                      className={`flex-1 py-1.5 px-3 rounded-xl text-center font-bold text-xs transition-all cursor-pointer ${
                        addFormType === 'student'
                          ? 'bg-white dark:bg-slate-850 text-amber-600 dark:text-amber-500 shadow-sm border border-slate-200/30 dark:border-white/5'
                          : 'text-slate-500 dark:text-gray-400 hover:text-slate-800 dark:hover:text-white'
                      }`}
                    >
                      Student Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddFormType('instructor')}
                      className={`flex-1 py-1.5 px-3 rounded-xl text-center font-bold text-xs transition-all cursor-pointer ${
                        addFormType === 'instructor'
                          ? 'bg-white dark:bg-slate-850 text-amber-600 dark:text-amber-500 shadow-sm border border-slate-200/30 dark:border-white/5'
                          : 'text-slate-500 dark:text-gray-400 hover:text-slate-800 dark:hover:text-white'
                      }`}
                    >
                      Instructor Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddFormType('sub-admin')}
                      className={`flex-1 py-1.5 px-3 rounded-xl text-center font-bold text-xs transition-all cursor-pointer ${
                        addFormType === 'sub-admin'
                          ? 'bg-white dark:bg-slate-850 text-amber-600 dark:text-amber-500 shadow-sm border border-slate-200/30 dark:border-white/5'
                          : 'text-slate-500 dark:text-gray-400 hover:text-slate-800 dark:hover:text-white'
                      }`}
                    >
                      Sub-Admin Profile
                    </button>
                  </div>
                )}

                {addFormType === 'instructor' ? (
                  <>
                    <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block font-bold">Instructor Full Name</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Professor Sarah Connor"
                        value={newName}
                        onChange={e => setNewName(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block font-bold">Work Email Address</label>
                      <input
                        type="email"
                        required
                        placeholder="sarah@learnora.com"
                        value={newEmail}
                        onChange={e => setNewEmail(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block font-bold">Phone (Optional)</label>
                      <div className="flex gap-1.5">
                        <select
                          value={newPhonePrefix}
                          onChange={e => {
                            setNewPhonePrefix(e.target.value);
                            setNewPhone('');
                            setNewPhoneError('');
                          }}
                          className="px-2 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 font-sans animate-fade-in"
                        >
                          {COUNTRY_PHONE_CONFIGS.map(c => (
                            <option key={`${c.name}-${c.code}`} value={c.code}>{c.flag} {c.code}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          placeholder={COUNTRY_PHONE_CONFIGS.find(c => c.code === newPhonePrefix)?.placeholder || '9876543210'}
                          value={newPhone}
                          maxLength={COUNTRY_PHONE_CONFIGS.find(c => c.code === newPhonePrefix)?.length || 10}
                          onChange={e => {
                            const raw = e.target.value.replace(/\D/g, '');
                            setNewPhone(raw);
                            const len = COUNTRY_PHONE_CONFIGS.find(c => c.code === newPhonePrefix)?.length || 10;
                            if (raw && raw.length !== len) {
                              setNewPhoneError(`Must be exactly ${len} digits`);
                            } else {
                              setNewPhoneError('');
                            }
                          }}
                          className={`flex-1 px-3 py-2 text-xs border ${newPhoneError ? 'border-rose-500' : 'border-slate-200 dark:border-slate-800'} rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 `}
                        />
                      </div>
                      {newPhoneError && (
                        <p className="text-xs text-rose-500 font-semibold">{newPhoneError}</p>
                      )}
                    </div>

                    <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block font-bold">Specialization Topic</label>
                      <input
                        type="text"
                        placeholder="e.g. Calculus & Linear Algebra"
                        value={newSpecialization}
                        onChange={e => setNewSpecialization(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
                      <label className="text-xs   text-amber-500 dark:text-amber-500 block font-bold">
                        Instructor Username
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. sarah_math"
                        value={newInstructorUsername}
                        onChange={e => setNewInstructorUsername(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 "
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
                      <label className="text-xs   text-amber-500 dark:text-amber-500 block font-bold">
                        Instructor Password
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Access password"
                        value={newInstructorPassword}
                        onChange={e => setNewInstructorPassword(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 "
                      />
                    </div>

                    <div className="md:col-span-2 lg:col-span-4">
                      <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={newInstructorCanPublish}
                          onChange={e => setNewInstructorCanPublish(e.target.checked)}
                          className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500/30 cursor-pointer"
                        />
                        <span className="text-xs font-bold text-slate-700 dark:text-zinc-200">
                          Allow Course & Batch Publishing (Instructor can push courses, batches, and admission exams from Instructor Panel)
                        </span>
                      </label>
                    </div>
                  </>
                ) : addFormType === 'sub-admin' ? (
                  <>
                    <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block font-bold">Sub-Admin Full Name</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Assistant John"
                        value={newName}
                        onChange={e => setNewName(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block font-bold">Work Email Address</label>
                      <input
                        type="email"
                        required
                        placeholder="john@learnora.com"
                        value={newEmail}
                        onChange={e => setNewEmail(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block font-bold">Phone (Optional)</label>
                      <div className="flex gap-1.5">
                        <select
                          value={newPhonePrefix}
                          onChange={e => {
                            setNewPhonePrefix(e.target.value);
                            setNewPhone('');
                            setNewPhoneError('');
                          }}
                          className="px-2 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 font-sans"
                        >
                          {COUNTRY_PHONE_CONFIGS.map(c => (
                            <option key={`${c.name}-${c.code}`} value={c.code}>{c.flag} {c.code}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          placeholder={COUNTRY_PHONE_CONFIGS.find(c => c.code === newPhonePrefix)?.placeholder || '9876543210'}
                          value={newPhone}
                          maxLength={COUNTRY_PHONE_CONFIGS.find(c => c.code === newPhonePrefix)?.length || 10}
                          onChange={e => {
                            const raw = e.target.value.replace(/\D/g, '');
                            setNewPhone(raw);
                            const len = COUNTRY_PHONE_CONFIGS.find(c => c.code === newPhonePrefix)?.length || 10;
                            if (raw && raw.length !== len) {
                              setNewPhoneError(`Must be exactly ${len} digits`);
                            } else {
                              setNewPhoneError('');
                            }
                          }}
                          className={`flex-1 px-3 py-2 text-xs border ${newPhoneError ? 'border-rose-500' : 'border-slate-200 dark:border-slate-800'} rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 `}
                        />
                      </div>
                      {newPhoneError && (
                        <p className="text-xs text-rose-500 font-semibold">{newPhoneError}</p>
                      )}
                    </div>

                    <div className="space-y-1.5 md:col-span-1 lg:col-span-2 col-span-1">
                      <span className="text-xs  text-slate-400   block font-bold">Operational Scope</span>
                      <div className="text-xs p-2 bg-amber-500/5 border border-amber-500/10 text-amber-600 dark:text-amber-500 rounded-xl font-medium leading-relaxed">
                        Authorized to manage class schedules and evaluate student progress folders. Cannot build other sub-admin or faculty credentials.
                      </div>
                    </div>

                    <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
                      <label className="text-xs   text-amber-500 dark:text-amber-500 block font-bold">
                        Sub-Admin Username
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. john_assistant"
                        value={newInstructorUsername}
                        onChange={e => setNewInstructorUsername(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 "
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
                      <label className="text-xs   text-amber-500 dark:text-amber-500 block font-bold">
                        Sub-Admin Password
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Access password"
                        value={newInstructorPassword}
                        onChange={e => setNewInstructorPassword(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 "
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block">Full Name</label>
                      <input
                        type="text"
                        required
                        placeholder="Alex Smith"
                        value={newName}
                        onChange={e => setNewName(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block">Email Address</label>
                      <input
                        type="email"
                        required
                        placeholder="alex@example.com"
                        value={newEmail}
                        onChange={e => setNewEmail(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      />
                    </div>

                    <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block">Phone Number (Optional)</label>
                      <div className="flex gap-1.5">
                        <select
                          value={newPhonePrefix}
                          onChange={e => {
                            setNewPhonePrefix(e.target.value);
                            setNewPhone('');
                            setNewPhoneError('');
                          }}
                          className="px-2 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 font-sans"
                        >
                          {COUNTRY_PHONE_CONFIGS.map(c => (
                            <option key={`${c.name}-${c.code}`} value={c.code}>{c.flag} {c.code}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          placeholder={COUNTRY_PHONE_CONFIGS.find(c => c.code === newPhonePrefix)?.placeholder || '9876543210'}
                          value={newPhone}
                          maxLength={COUNTRY_PHONE_CONFIGS.find(c => c.code === newPhonePrefix)?.length || 10}
                          onChange={e => {
                            const raw = e.target.value.replace(/\D/g, '');
                            setNewPhone(raw);
                            const len = COUNTRY_PHONE_CONFIGS.find(c => c.code === newPhonePrefix)?.length || 10;
                            if (raw && raw.length !== len) {
                              setNewPhoneError(`Must be exactly ${len} digits`);
                            } else {
                              setNewPhoneError('');
                            }
                          }}
                          className={`flex-1 px-3 py-2 text-xs border ${newPhoneError ? 'border-rose-500' : 'border-slate-200 dark:border-slate-800'} rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 `}
                        />
                      </div>
                      {newPhoneError && (
                        <p className="text-xs text-rose-500 font-semibold">{newPhoneError}</p>
                      )}
                    </div>

                    <div className="space-y-1.5 md:col-span-1 lg:col-span-2">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block">Assign Advisor Mentor</label>
                      <select
                        value={newInstructorId}
                        onChange={e => setNewInstructorId(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      >
                        <option value="">Unassigned</option>
                        {instructors.map(ins => (
                          <option key={ins.id} value={ins.id}>
                            {ins.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block">Gender</label>
                      <select
                        value={newGender}
                        onChange={e => setNewGender(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      >
                        <option value="">Select Gender</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                        <option value="Non-Binary">Non-Binary</option>
                        <option value="Prefer not to say">Prefer not to say</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block">Date of Birth</label>
                      <input
                        type="date"
                        value={newDob}
                        onChange={e => setNewDob(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block">Father's Name (Optional)</label>
                      <input
                        type="text"
                        placeholder="Father's Legal Name"
                        value={newFatherName}
                        onChange={e => setNewFatherName(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block">Residential Address (Optional)</label>
                      <input
                        type="text"
                        placeholder="Permanent Address"
                        value={newAddress}
                        onChange={e => setNewAddress(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block">Last Qualification (Optional)</label>
                      <input
                        type="text"
                        placeholder="Academic degree/diploma"
                        value={newLastQualification}
                        onChange={e => {
                          setNewLastQualification(e.target.value);
                          setNewPrereqError('');
                        }}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs   text-slate-500 dark:text-slate-400 block">Enrolled Professional Course & Batch</label>
                      <select
                        value={newCourse && newBatch ? `${newCourse}::${newBatch}` : newCourse || ''}
                        required={currentUser.role === 'instructor'}
                        onChange={e => {
                          const val = e.target.value;
                          setNewPrereqError('');
                          setNewPrereqOverride(false);
                          if (val.includes('::')) {
                            const [cName, cBatch] = val.split('::');
                            setNewCourse(cName);
                            setNewBatch(cBatch);
                          } else {
                            setNewCourse(val);
                            setNewBatch('');
                          }
                        }}
                        className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/30 font-sans"
                      >
                        <option value="">
                          {currentUser.role === 'instructor'
                            ? courses.filter(c => c.status === 'upcoming' || c.status === 'ongoing').length > 0
                              ? '-- Select Assigned Course & Batch --'
                              : '-- No Assigned Active Courses --'
                            : '-- No Enrolled Course/Optional --'}
                        </option>
                        {courses.filter(c => c.status === 'upcoming' || c.status === 'ongoing').map(c => {
                          const pMeta = getCoursePrerequisiteMeta(c.name, c.batchNumber, courses, masterCourses);
                          const lvlTag = pMeta.level !== 'beginner' ? ` [${pMeta.level === 'advanced' ? 'Advanced' : 'Intermediate'}]` : '';
                          return (
                            <option key={c.id} value={`${c.name}::${c.batchNumber || ''}`}>
                              {c.name}{lvlTag} (Batch: {c.batchNumber || 'stb_001'}){c.status === 'ongoing' ? ' [Ongoing]' : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {newCourse && (() => {
                      const prereqMeta = getCoursePrerequisiteMeta(newCourse, newBatch, courses, masterCourses);
                      if (!prereqMeta.hasPrerequisites) return null;
                      const knownCompleted = getKnownStudentCompletedCourses(newEmail, students, registrationRequests, courses);
                      const prereqValidation = validateStudentPrerequisites({
                        meta: prereqMeta,
                        declaredCompletedCourses: newCompletedCourses,
                        knownCompletedCourses: knownCompleted,
                        lastQualification: newLastQualification,
                        prerequisiteConfirmed: true,
                      });
                      const ownedLower = new Set(
                        [...knownCompleted, ...newCompletedCourses].map(c => c.trim().toLowerCase()).filter(Boolean)
                      );
                      const candidateCourses = Array.from(
                        new Set([
                          ...prereqMeta.prerequisiteCourses,
                          ...courses.map(c => c.name.trim()).filter(n => n && n.toLowerCase() !== newCourse.trim().toLowerCase()),
                          ...masterCourses.map(m => m.name.trim()).filter(n => n && n.toLowerCase() !== newCourse.trim().toLowerCase()),
                          ...(prereqMeta.prerequisiteCourses.length === 0 ? ['Foundational / Equivalent Track Completed'] : []),
                          ...newCompletedCourses,
                        ])
                      );

                      return (
                        <div className="md:col-span-2 lg:col-span-4 p-4 rounded-2xl border border-indigo-200/80 dark:border-indigo-500/20 bg-indigo-50/50 dark:bg-indigo-950/15 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <ShieldCheck className={`w-4 h-4 ${prereqValidation.valid || newPrereqOverride ? 'text-emerald-600 dark:text-emerald-400' : 'text-indigo-600 dark:text-indigo-400'}`} />
                              <span className="text-xs font-bold text-slate-900 dark:text-white">
                                {prereqMeta.isAdvanced ? 'Advanced Course Prerequisite Validation' : 'Course Prerequisite Validation'}
                              </span>
                            </div>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              prereqMeta.isAdvanced ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300' : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300'
                            }`}>
                              {prereqMeta.level} Level
                            </span>
                          </div>

                          {prereqMeta.prerequisiteNotes && (
                            <p className="text-[11px] text-slate-600 dark:text-zinc-300 bg-white/80 dark:bg-black/20 px-3 py-2 rounded-xl border border-slate-200/70 dark:border-white/5">
                              {prereqMeta.prerequisiteNotes}
                            </p>
                          )}

                          {prereqMeta.prerequisiteCourses.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-[11px] font-bold text-slate-600 dark:text-zinc-300 mr-1">Required:</span>
                              {prereqMeta.prerequisiteCourses.map(reqC => {
                                const met = ownedLower.has(reqC.trim().toLowerCase());
                                return (
                                  <span
                                    key={reqC}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold border ${
                                      met
                                        ? 'bg-emerald-100/80 border-emerald-300 text-emerald-800 dark:bg-emerald-500/20 dark:border-emerald-500/30 dark:text-emerald-300'
                                        : 'bg-amber-100/80 border-amber-300 text-amber-900 dark:bg-amber-500/20 dark:border-amber-500/30 dark:text-amber-300'
                                    }`}
                                  >
                                    {met ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                                    {reqC}
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <label className="text-[11px] font-bold text-slate-600 dark:text-zinc-300">
                                Completed Prior Courses / Qualifications
                              </label>
                              {prereqMeta.prerequisiteQualification && (
                                <span className={`text-[10px] font-bold ${prereqValidation.qualificationMet ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                                  Min Qualification: {prereqMeta.prerequisiteQualification}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap gap-1.5">
                              {candidateCourses.map(optC => {
                                const isKnown = knownCompleted.some(k => k.trim().toLowerCase() === optC.trim().toLowerCase());
                                const isChecked = newCompletedCourses.some(c => c.trim().toLowerCase() === optC.trim().toLowerCase()) || isKnown;
                                return (
                                  <button
                                    key={optC}
                                    type="button"
                                    disabled={isKnown}
                                    onClick={() => {
                                      setNewPrereqError('');
                                      setNewCompletedCourses(prev =>
                                        prev.some(c => c.trim().toLowerCase() === optC.trim().toLowerCase())
                                          ? prev.filter(c => c.trim().toLowerCase() !== optC.trim().toLowerCase())
                                          : [...prev, optC]
                                      );
                                    }}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer flex items-center gap-1 ${
                                      isChecked
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                                    }`}
                                  >
                                    {isChecked && <Check className="w-3 h-3" />}
                                    {optC}
                                  </button>
                                );
                              })}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  value={newCustomPrereqCourse}
                                  onChange={e => setNewCustomPrereqCourse(e.target.value)}
                                  placeholder="Add prior completed course..."
                                  className="flex-1 min-w-0 px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const clean = newCustomPrereqCourse.trim();
                                    if (!clean) return;
                                    setNewPrereqError('');
                                    setNewCompletedCourses(prev =>
                                      prev.some(c => c.trim().toLowerCase() === clean.toLowerCase()) ? prev : [...prev, clean]
                                    );
                                    setNewCustomPrereqCourse('');
                                  }}
                                  className="px-3 py-1.5 bg-slate-800 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer"
                                >
                                  Add
                                </button>
                              </div>

                              <select
                                value=""
                                onChange={e => {
                                  if (e.target.value) {
                                    setNewLastQualification(e.target.value);
                                    setNewPrereqError('');
                                  }
                                }}
                                className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 text-slate-700 dark:text-zinc-200"
                              >
                                <option value="">Quick-fill Qualification Tier...</option>
                                {QUALIFICATION_OPTIONS.filter(q => q.value !== '').map(q => (
                                  <option key={q.value} value={q.value}>{q.label}</option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {['admin', 'sub-admin'].includes(currentUser.role) && (
                            <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 dark:text-zinc-300 cursor-pointer select-none pt-1">
                              <input
                                type="checkbox"
                                checked={newPrereqOverride}
                                onChange={e => {
                                  setNewPrereqOverride(e.target.checked);
                                  setNewPrereqError('');
                                }}
                                className="w-3.5 h-3.5 rounded text-amber-500 focus:ring-amber-500/30 cursor-pointer"
                              />
                              Admin Override: Approve enrollment in this advanced course even if prerequisites are pending
                            </label>
                          )}

                          {newPrereqError && (
                            <p className="text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 px-3 py-2 rounded-xl">
                              {newPrereqError}
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  </>
                )}

                <div className="md:col-span-2 lg:col-span-4 flex justify-end gap-2.5 pt-2">
                  <button
                    type="submit"
                    className="px-5 py-2 bg-slate-800 hover:bg-slate-900 dark:bg-amber-500 dark:hover:bg-amber-600 text-white dark:text-amber-950 rounded-xl text-xs font-bold shadow transition"
                  >
                    {addFormType === 'instructor' 
                      ? 'Create Instructor Account' 
                      : addFormType === 'sub-admin' 
                        ? 'Create Sub-Admin Account' 
                        : 'Register Student Profile'}
                  </button>
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Directory Underline Tabs */}
        <div
          role="tablist"
          aria-label="Directory views"
          className="flex flex-wrap items-center gap-6 border-b border-slate-200 dark:border-white/10 mb-5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeListView === 'students'}
            onClick={() => { setActiveListView('students'); setSearchTerm(''); }}
            className={`pb-2.5 -mb-px text-[13px] border-b-2 transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
              activeListView === 'students'
                ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white font-semibold'
                : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 font-medium'
            }`}
          >
            {currentUser.role === 'student' ? 'My Student Profile' : `Students (${students.length})`}
          </button>

          {['admin', 'sub-admin'].includes(currentUser.role) && (
            <button
              type="button"
              role="tab"
              aria-selected={activeListView === 'instructors'}
              onClick={() => { setActiveListView('instructors'); setSearchTerm(''); }}
              className={`pb-2.5 -mb-px text-[13px] border-b-2 transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                activeListView === 'instructors'
                  ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white font-semibold'
                  : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 font-medium'
              }`}
            >
              Instructors ({instructors.length})
            </button>
          )}

          {currentUser.role === 'admin' && (
            <button
              type="button"
              role="tab"
              aria-selected={activeListView === 'sub-admins'}
              onClick={() => { setActiveListView('sub-admins'); setSearchTerm(''); }}
              className={`pb-2.5 -mb-px text-[13px] border-b-2 transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                activeListView === 'sub-admins'
                  ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white font-semibold'
                  : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 font-medium'
              }`}
            >
              Admins &amp; Sub-Admins ({subAdmins?.length || 0})
            </button>
          )}
        </div>

        {/* Search & Filter Row */}
        {currentUser.role !== 'student' && (
          <div className="flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center mb-5">
            <div className="relative flex-1 lg:max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder={
                  activeListView === 'students'
                    ? 'Search by name, email, or ID'
                    : activeListView === 'instructors'
                    ? 'Search by name, email, or subject'
                    : 'Search by name or email'
                }
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full h-9 pl-9 pr-3 border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0f0f12] rounded-md text-[13px] text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-slate-500 dark:focus:border-white/40 transition-colors"
              />
            </div>

            {activeListView === 'students' && (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by mentor"
                  value={selectedInstructorId}
                  onChange={e => setSelectedInstructorId(e.target.value)}
                  className="h-9 px-3 border border-slate-300 dark:border-white/15 rounded-md text-[13px] bg-white dark:bg-[#0f0f12] text-slate-700 dark:text-zinc-200 cursor-pointer focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                >
                  <option value="all">All mentors</option>
                  {instructors.map(ins => (
                    <option key={ins.id} value={ins.id}>
                      {ins.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by course"
                  value={selectedCourseName}
                  onChange={e => setSelectedCourseName(e.target.value)}
                  className="h-9 px-3 max-w-[260px] border border-slate-300 dark:border-white/15 rounded-md text-[13px] bg-white dark:bg-[#0f0f12] text-slate-700 dark:text-zinc-200 cursor-pointer focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                >
                  <option value="all">All courses</option>
                  {Array.from(new Set(courses.map(c => c.name))).map(courseName => (
                    <option key={courseName} value={courseName}>
                      {courseName}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by batch"
                  value={selectedBatchName}
                  onChange={e => setSelectedBatchName(e.target.value)}
                  className="h-9 px-3 border border-slate-300 dark:border-white/15 rounded-md text-[13px] bg-white dark:bg-[#0f0f12] text-slate-700 dark:text-zinc-200 cursor-pointer focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                >
                  <option value="all">All batches</option>
                  {Array.from(new Set(courses.map(c => c.batchNumber).filter(Boolean))).map(batch => (
                    <option key={batch} value={batch}>
                      {batch}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by attendance"
                  value={attendanceFilter}
                  onChange={e => setAttendanceFilter(e.target.value as any)}
                  className="h-9 px-3 border border-slate-300 dark:border-white/15 rounded-md text-[13px] bg-white dark:bg-[#0f0f12] text-slate-700 dark:text-zinc-200 cursor-pointer focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                >
                  <option value="all">All attendance</option>
                  <option value="good">Good (80% or higher)</option>
                  <option value="low">Low (below 80%)</option>
                  <option value="none">No records</option>
                </select>
              </div>
            )}
          </div>
        )}

        {activeListView === 'students' ? (
          <div className="border-t border-slate-200 dark:border-white/10 -mx-6 px-0 overflow-x-auto">
            <table className="w-full min-w-[1040px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 bg-[#FAF9F6] dark:bg-white/[0.02] text-[12px] font-semibold text-slate-600 dark:text-zinc-400">
                  <th className="pl-6 pr-4 py-3 font-semibold w-[23%]">Student</th>
                  <th className="px-4 py-3 font-semibold w-[18%]">Course &amp; Batch</th>
                  <th className="px-4 py-3 font-semibold w-[13%]">Admission Fee</th>
                  <th className="px-4 py-3 font-semibold w-[14%]">Course Fee &amp; Phone</th>
                  <th className="px-4 py-3 font-semibold w-[11%]">Attendance</th>
                  <th className="px-4 py-3 font-semibold w-[12%]">Advisor</th>
                  <th className="pl-4 pr-6 py-3 font-semibold text-right w-[9%]">
                    {['admin', 'sub-admin'].includes(currentUser.role) ? 'Actions' : 'Joined'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-white/10">
                {filteredStudents.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-10 text-center text-[13px] text-slate-500 dark:text-zinc-400">
                      No students match the current search or filters.
                    </td>
                  </tr>
                ) : (
                  filteredStudents.map(student => {
                    const enrolled = getEnrolledClasses(student.id);
                    const studentAccess = getStudentPaymentAccess(student, courses);
                    const isMonthly = studentAccess.paymentMode === 'monthly';
                    const isPaidNow = studentAccess.isPaidForCurrentCycle;
                    const displayFee = studentAccess.payableAmount;
                    const canManage = ['admin', 'sub-admin'].includes(currentUser.role);
                    const hasAdmissionFee = studentAccess.admissionFeeEnabled;
                    const isAdmissionPaid = Boolean(student.admissionFeePaid);
                    const isAdmissionOnlyMonth1 = Boolean(
                      isMonthly && isAdmissionPaid && !student.monthlyPaymentHistory?.length
                    );

                    const studentRecords = progressRecords.filter(r => r.studentId === student.id);
                    const totalClasses = studentRecords.length;
                    const presentClasses = studentRecords.filter(r => r.attendanceStatus === 'present').length;
                    const attendanceRate = totalClasses > 0 ? (presentClasses / totalClasses) * 100 : null;

                    return (
                      <tr
                        key={student.id}
                        className="hover:bg-[#FAF9F6]/70 dark:hover:bg-white/[0.015] transition-colors align-top"
                      >
                        {/* Student Identity */}
                        <td className="pl-6 pr-4 py-3.5">
                          <div className="flex items-start gap-3 min-w-0">
                            <ProfileAvatar name={student.name} src={student.avatarUrl} />
                            <div className="min-w-0">
                              <p className="text-[14px] font-semibold text-slate-900 dark:text-white leading-snug">
                                {dedupeRepeatedLastName(student.name)}
                              </p>
                              <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5 break-all">
                                {student.email}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-zinc-500 mt-0.5 font-mono tabular-nums whitespace-nowrap">
                                ID {student.universalId || student.id.slice(0, 6)}
                              </p>
                            </div>
                          </div>
                        </td>

                        {/* Course & Batch */}
                        <td className="px-4 py-3.5">
                          <p className="text-[13px] font-medium text-slate-800 dark:text-zinc-200 leading-snug">
                            {student.course || 'Not enrolled'}
                          </p>
                          <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                            {student.batch || '—'}
                            {enrolled.length > 0 ? ` · ${enrolled.length} ${enrolled.length === 1 ? 'class' : 'classes'}` : ''}
                          </p>
                        </td>

                        {/* Admission Fee */}
                        <td className="px-4 py-3.5 tabular-nums">
                          {isAdmissionPaid ? (
                            <>
                              <p
                                className="text-[13px] font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap"
                                title={`Admission fee paid (Ref: ${student.admissionFeePaymentId || student.paymentId || 'N/A'})`}
                              >
                                ₹{(student.admissionFeePaidAmount || studentAccess.admissionFee || 0).toLocaleString('en-IN')} paid
                              </p>
                              <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5 whitespace-nowrap">
                                {student.admissionFeePaidDate ? formatJoinedLabel(student.admissionFeePaidDate) : 'One-time'}
                              </p>
                            </>
                          ) : !hasAdmissionFee ? (
                            <>
                              <p className="text-[13px] text-slate-500 dark:text-zinc-400">Free</p>
                              <p className="text-[12px] text-slate-400 dark:text-zinc-500 mt-0.5 whitespace-nowrap">
                                No admission fee
                              </p>
                            </>
                          ) : studentAccess.admissionFeeDue ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  if (canManage) setPaymentSettleStudent(student);
                                }}
                                className={`text-[13px] font-medium text-amber-800 dark:text-amber-400 text-left whitespace-nowrap ${
                                  canManage ? 'hover:underline cursor-pointer' : 'cursor-default'
                                }`}
                                title={
                                  canManage
                                    ? isMonthly
                                      ? `Click to mark one-time admission fee (₹${studentAccess.admissionFee.toLocaleString('en-IN')}) as paid; ₹${studentAccess.baseCourseFee.toLocaleString('en-IN')}/mo begins next month`
                                      : `Click to mark one-time admission fee (₹${studentAccess.admissionFee.toLocaleString('en-IN')}) as paid`
                                    : 'Admission fee pending'
                                }
                              >
                                Unpaid · ₹{studentAccess.admissionFee.toLocaleString('en-IN')}
                              </button>
                              <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5 whitespace-nowrap">
                                One-time
                              </p>
                            </>
                          ) : (
                            <>
                              <p className="text-[13px] text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                                Not charged
                              </p>
                              <p className="text-[12px] text-slate-400 dark:text-zinc-500 mt-0.5 whitespace-nowrap">
                                ₹{studentAccess.admissionFee.toLocaleString('en-IN')} one-time
                              </p>
                            </>
                          )}
                        </td>

                        {/* Course Fee & Phone */}
                        <td className="px-4 py-3.5">
                          {isAdmissionOnlyMonth1 && isPaidNow ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (canManage) setPaymentSettleStudent(student);
                              }}
                              className={`text-[13px] font-medium text-emerald-700 dark:text-emerald-400 text-left tabular-nums ${
                                canManage ? 'hover:underline cursor-pointer' : 'cursor-default'
                              }`}
                              title={
                                canManage
                                  ? `Block 1 of ${studentAccess.totalBlocks} active · Block 2 due ${studentAccess.nextPaymentDueDate || 'next month'} — click to update`
                                  : `Block 2 due ${studentAccess.nextPaymentDueDate || 'next month'}`
                              }
                            >
                              Block 1/{studentAccess.totalBlocks} · ₹{studentAccess.baseCourseFee.toLocaleString('en-IN')}/mo
                            </button>
                          ) : isPaidNow ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (canManage) setPaymentSettleStudent(student);
                              }}
                              className={`text-[13px] font-medium text-emerald-700 dark:text-emerald-400 text-left tabular-nums ${
                                canManage ? 'hover:underline cursor-pointer' : 'cursor-default'
                              }`}
                              title={
                                canManage
                                  ? isMonthly
                                    ? studentAccess.allBlocksCompleted
                                      ? `All ${studentAccess.totalBlocks} blocks completed`
                                      : !studentAccess.hasCourseStarted
                                        ? `Course starts ${formatShortBlockDate(studentAccess.courseStartDate)} (${studentAccess.daysUntilCourseStart}d left) · Block 1: ${formatShortBlockDate(studentAccess.blockStartDate)} – ${formatShortBlockDate(studentAccess.blockEndDate)}`
                                        : `Block ${studentAccess.currentBlock} of ${studentAccess.totalBlocks} (${formatShortBlockDate(studentAccess.blockStartDate)} – ${formatShortBlockDate(studentAccess.blockEndDate)}, ${studentAccess.daysUntilDue ?? 0}d left) — click to lock next block`
                                    : `Click to update payment status (Ref: ${student.paymentId || 'N/A'})`
                                  : `Transaction Ref: ${student.paymentId || 'N/A'}`
                              }
                            >
                              {isMonthly
                                ? studentAccess.allBlocksCompleted
                                  ? `All ${studentAccess.totalBlocks} blocks paid`
                                  : !studentAccess.hasCourseStarted
                                    ? `B1/${studentAccess.totalBlocks} · Starts in ${studentAccess.daysUntilCourseStart}d`
                                    : student.monthlyPaymentHistory?.length
                                      ? `₹${(student.paidAmount || displayFee).toLocaleString('en-IN')} · B${studentAccess.currentBlock}/${studentAccess.totalBlocks}`
                                      : `B${studentAccess.currentBlock}/${studentAccess.totalBlocks} · ${studentAccess.daysUntilDue ?? 0}d left`
                                : `₹${(student.paidAmount || displayFee).toLocaleString('en-IN')} paid`}
                            </button>
                          ) : studentAccess.admissionFeeDue ? (
                            <p
                              className="text-[13px] font-medium text-slate-600 dark:text-zinc-300 tabular-nums whitespace-nowrap"
                              title="Course fee applies after admission fee is paid"
                            >
                              ₹{studentAccess.baseCourseFee.toLocaleString('en-IN')}
                              {isMonthly ? '/mo' : ''}
                            </p>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (canManage) setPaymentSettleStudent(student);
                              }}
                              className={`text-[13px] font-medium text-left tabular-nums ${
                                studentAccess.lockReason === 'monthly-due'
                                  ? 'text-rose-700 dark:text-rose-400'
                                  : 'text-amber-800 dark:text-amber-400'
                              } ${canManage ? 'hover:underline cursor-pointer' : 'cursor-default'}`}
                              title={
                                canManage
                                  ? isMonthly
                                    ? `Click to record Block ${studentAccess.currentBlock} of ${studentAccess.totalBlocks} payment`
                                    : 'Click to mark fee as paid'
                                  : 'Payment pending'
                              }
                            >
                              {isMonthly
                                ? `B${studentAccess.currentBlock}/${studentAccess.totalBlocks} due · ₹${displayFee.toLocaleString('en-IN')}/mo`
                                : `Unpaid · ₹${displayFee.toLocaleString('en-IN')}`}
                            </button>
                          )}
                          {student.phone && (
                            <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums whitespace-nowrap">
                              {student.phone}
                            </p>
                          )}
                        </td>

                        {/* Attendance */}
                        <td className="px-4 py-3.5 tabular-nums">
                          {attendanceRate === null ? (
                            <>
                              <p className="text-[13px] text-slate-500 dark:text-zinc-400">No records</p>
                              <p className="text-[12px] text-slate-400 dark:text-zinc-500 mt-0.5">0 sessions</p>
                            </>
                          ) : (
                            <>
                              <p
                                className={`text-[13px] font-medium ${
                                  attendanceRate < 80
                                    ? 'text-rose-700 dark:text-rose-400'
                                    : attendanceRate < 90
                                    ? 'text-amber-800 dark:text-amber-400'
                                    : 'text-emerald-700 dark:text-emerald-400'
                                }`}
                              >
                                {Math.round(attendanceRate)}% ({attendanceRate < 80 ? 'Low' : attendanceRate < 90 ? 'Fair' : 'Good'})
                              </p>
                              <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                {presentClasses} of {totalClasses}
                              </p>
                            </>
                          )}
                        </td>

                        {/* Advisor */}
                        <td className="px-4 py-3.5 relative">
                          <p className="text-[13px] font-medium text-slate-800 dark:text-zinc-200 leading-snug">
                            {student.assignedInstructorId ? getInstructorName(student.assignedInstructorId) : 'Not assigned'}
                          </p>
                          <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums whitespace-nowrap">
                            {formatJoinedLabel(student.joinedDate)}
                          </p>

                          {enrollmentStudentId === student.id && (
                            <div className="absolute z-50 mt-2 bg-white dark:bg-[#111113] border border-slate-200 dark:border-white/15 p-3 rounded-md shadow-lg w-56 max-h-48 overflow-y-auto left-4">
                              <div className="flex justify-between items-center mb-1.5 text-[12px] text-slate-600 dark:text-zinc-300 border-b border-slate-200 dark:border-white/10 pb-1">
                                <span className="font-semibold">Assign Class</span>
                                <button
                                  type="button"
                                  onClick={() => setEnrollmentStudentId(null)}
                                  className="text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                                >
                                  Close
                                </button>
                              </div>
                              {schedules
                                .filter(cl => !cl.enrolledStudentIds.includes(student.id))
                                .map(cl => (
                                  <button
                                    key={cl.id}
                                    type="button"
                                    onClick={() => {
                                      onEnrollStudentInClass(student.id, cl.id);
                                      setEnrollmentStudentId(null);
                                    }}
                                    className="w-full text-left py-1.5 hover:bg-slate-50 dark:hover:bg-white/5 text-[12px] text-slate-700 dark:text-zinc-200 truncate block cursor-pointer"
                                  >
                                    {cl.subject}: {cl.title}
                                  </button>
                                ))}
                              {schedules.filter(cl => !cl.enrolledStudentIds.includes(student.id)).length === 0 && (
                                <p className="py-2 text-[12px] text-slate-500 text-center">Enrolled in all classes</p>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="pl-4 pr-6 py-3.5 text-right whitespace-nowrap">
                          {canManage ? (
                            <div className="inline-flex items-center gap-3 text-[12px]">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStudent(student);
                                  setEditName(student.name || '');
                                  setEditEmail(student.email || '');
                                  setEditAssignedInstructorId(student.assignedInstructorId || '');
                                  setEditFatherName(student.fatherName || '');
                                  setEditAddress(student.address || '');
                                  setEditLastQualification(student.lastQualification || '');
                                  setEditGender(student.gender || '');
                                  setEditDob(student.dob || '');
                                  setEditAvatarUrl(student.avatarUrl || '');
                                  setEditUsername(student.username || '');
                                  setEditPassword(student.password || '');
                                  setEditBatch(student.batch || 'Batch A');
                                  setEditCourse(student.course || '');
                                  setEditCompletedCourses(student.completedCourses || []);
                                  setEditCustomPrereqCourse('');
                                  setEditPrereqOverride(false);
                                  setEditPrereqError('');
                                  setEditPaymentStatus(student.paymentStatus || 'pending');
                                  setEditPhoneError('');
                                  setEditFatherPhoneError('');

                                  if (student.phone) {
                                    const match = COUNTRY_PHONE_CONFIGS.find(cfg => student.phone?.startsWith(cfg.code));
                                    setEditPhonePrefix(match ? match.code : '+91');
                                    setEditPhoneRaw(match ? student.phone.slice(match.code.length) : student.phone);
                                  } else {
                                    setEditPhoneRaw('');
                                    setEditPhonePrefix('+91');
                                  }

                                  if (student.fatherPhone) {
                                    const match = COUNTRY_PHONE_CONFIGS.find(cfg => student.fatherPhone?.startsWith(cfg.code));
                                    setEditFatherPhonePrefix(match ? match.code : '+91');
                                    setEditFatherPhoneRaw(match ? student.fatherPhone.slice(match.code.length) : student.fatherPhone);
                                  } else {
                                    setEditFatherPhoneRaw('');
                                    setEditFatherPhonePrefix('+91');
                                  }
                                }}
                                className="font-medium text-slate-800 dark:text-zinc-200 hover:underline cursor-pointer"
                                title="Edit student details"
                              >
                                Edit
                              </button>
                              {onImpersonateStudent && (
                                <button
                                  type="button"
                                  onClick={() => onImpersonateStudent(student)}
                                  className="font-medium text-[#1B365D] dark:text-sky-400 hover:underline cursor-pointer"
                                  title="Open student account view"
                                >
                                  View
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setUserToDelete({ id: student.id, name: student.name, role: 'student' })}
                                className="font-medium text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                                title="Remove student record"
                              >
                                Delete
                              </button>
                            </div>
                          ) : (
                            <span className="text-[12px] text-slate-500 dark:text-zinc-400 tabular-nums">
                              {formatJoinedLabel(student.joinedDate)}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        ) : activeListView === 'instructors' ? (
          <div className="border-t border-slate-200 dark:border-white/10 -mx-6 px-0 overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 bg-[#FAF9F6] dark:bg-white/[0.02] text-[12px] font-semibold text-slate-600 dark:text-zinc-400">
                  <th className="pl-6 pr-4 py-3 font-semibold w-[30%]">Instructor</th>
                  <th className="px-4 py-3 font-semibold w-[22%]">Specialization</th>
                  <th className="px-4 py-3 font-semibold w-[20%]">Publishing Access</th>
                  <th className="px-4 py-3 font-semibold w-[12%]">Joined</th>
                  <th className="pl-4 pr-6 py-3 font-semibold text-right w-[16%]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-white/10">
                {filteredInstructors.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-10 text-center text-[13px] text-slate-500 dark:text-zinc-400">
                      No instructors match the current search.
                    </td>
                  </tr>
                ) : (
                  filteredInstructors.map(ins => (
                    <tr
                      key={ins.id}
                      className="hover:bg-[#FAF9F6]/70 dark:hover:bg-white/[0.015] transition-colors align-top"
                    >
                      <td className="pl-6 pr-4 py-3.5">
                        <div className="flex items-start gap-3 min-w-0">
                          <ProfileAvatar name={ins.name} src={ins.avatarUrl} />
                          <div className="min-w-0">
                            <p className="text-[14px] font-semibold text-slate-900 dark:text-white leading-snug">
                              {ins.name}
                            </p>
                            <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5 break-all">
                              {ins.email}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-500 mt-0.5">
                              Username: {ins.username}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <p className="text-[13px] font-medium text-slate-800 dark:text-zinc-200">
                          {ins.specialization || 'General Mentor'}
                        </p>
                        <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5">Faculty</p>
                      </td>

                      <td className="px-4 py-3.5">
                        {['admin', 'sub-admin'].includes(currentUser.role) && onUpdateStudent ? (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateStudent({
                                ...ins,
                                canPublishCourses: ins.canPublishCourses === false ? true : false,
                              })
                            }
                            className={`text-[13px] font-medium hover:underline cursor-pointer text-left ${
                              ins.canPublishCourses !== false
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-600 dark:text-zinc-400'
                            }`}
                            title="Click to toggle course publishing permission"
                          >
                            {ins.canPublishCourses !== false ? 'Can publish courses' : 'Publishing disabled'}
                          </button>
                        ) : (
                          <span
                            className={`text-[13px] font-medium ${
                              ins.canPublishCourses !== false
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-600 dark:text-zinc-400'
                            }`}
                          >
                            {ins.canPublishCourses !== false ? 'Can publish courses' : 'Publishing disabled'}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-[12px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                        {formatJoinedLabel(ins.joinedDate)}
                      </td>

                      <td className="pl-4 pr-6 py-3.5 text-right whitespace-nowrap">
                        {['admin', 'sub-admin'].includes(currentUser.role) && (
                          <div className="inline-flex items-center gap-3 text-[12px]">
                            {currentUser.role === 'admin' && onChangeUserRole && (
                              <button
                                type="button"
                                onClick={() => setRoleChangeTarget({ user: ins, targetRole: 'admin' })}
                                className="font-medium text-[#1B365D] dark:text-sky-400 hover:underline cursor-pointer"
                                title="Change role to Admin or Sub-Admin"
                              >
                                Promote
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingStudent(ins);
                                setEditRole(ins.role);
                                setEditName(ins.name || '');
                                setEditEmail(ins.email || '');
                                setEditUsername(ins.username || '');
                                setEditPassword(ins.password || '');
                                setEditSpecialization(ins.specialization || '');
                                setEditAvatarUrl(ins.avatarUrl || '');
                                setEditInstructorCanPublish(ins.canPublishCourses !== false);

                                if (ins.phone) {
                                  const match = COUNTRY_PHONE_CONFIGS.find(cfg => ins.phone?.startsWith(cfg.code));
                                  setEditPhonePrefix(match ? match.code : '+91');
                                  setEditPhoneRaw(match ? ins.phone.slice(match.code.length) : ins.phone);
                                } else {
                                  setEditPhoneRaw('');
                                  setEditPhonePrefix('+91');
                                }
                              }}
                              className="font-medium text-slate-800 dark:text-zinc-200 hover:underline cursor-pointer"
                              title="Edit instructor details"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setUserToDelete({ id: ins.id, name: ins.name, role: 'instructor' })}
                              className="font-medium text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                              title="Remove instructor record"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* Admins & Sub-Admins list view */
          <div className="border-t border-slate-200 dark:border-white/10 -mx-6 px-0 overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 bg-[#FAF9F6] dark:bg-white/[0.02] text-[12px] font-semibold text-slate-600 dark:text-zinc-400">
                  <th className="pl-6 pr-4 py-3 font-semibold w-[32%]">Account</th>
                  <th className="px-4 py-3 font-semibold w-[28%]">Role</th>
                  <th className="px-4 py-3 font-semibold w-[14%]">Joined</th>
                  <th className="pl-4 pr-6 py-3 font-semibold text-right w-[26%]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 dark:divide-white/10">
                {filteredSubAdmins.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-6 py-10 text-center text-[13px] text-slate-500 dark:text-zinc-400">
                      No admins or sub-admins match the current search.
                    </td>
                  </tr>
                ) : (
                  filteredSubAdmins.map(sa => {
                    const isProtectedAdmin = sa.id === 'admin-1' || sa.id === currentUser.id;
                    return (
                      <tr
                        key={sa.id}
                        className="hover:bg-[#FAF9F6]/70 dark:hover:bg-white/[0.015] transition-colors align-top"
                      >
                        <td className="pl-6 pr-4 py-3.5">
                          <div className="flex items-start gap-3 min-w-0">
                            <ProfileAvatar name={sa.name} src={sa.avatarUrl} />
                            <div className="min-w-0">
                              <p className="text-[14px] font-semibold text-slate-900 dark:text-white leading-snug">
                                {sa.name}
                              </p>
                              <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5 break-all">
                                {sa.email}
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-zinc-500 mt-0.5">
                                Username: {sa.username}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <p className="text-[13px] font-medium text-slate-800 dark:text-zinc-200">
                            {sa.role === 'admin' ? 'Super Administrator' : 'Sub-Admin'}
                          </p>
                          <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5">
                            {sa.id === 'admin-1'
                              ? 'Primary account · Full access'
                              : sa.id === currentUser.id
                              ? 'Current session'
                              : sa.role === 'admin'
                              ? 'Full access'
                              : 'Coordinating officer'}
                          </p>
                        </td>

                        <td className="px-4 py-3.5 text-[12px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                          {formatJoinedLabel(sa.joinedDate)}
                        </td>

                        <td className="pl-4 pr-6 py-3.5 text-right whitespace-nowrap">
                          {currentUser.role === 'admin' && (
                            <div className="inline-flex items-center gap-3 text-[12px]">
                              {!isProtectedAdmin && onChangeUserRole && (
                                <button
                                  type="button"
                                  onClick={() => setRoleChangeTarget({ user: sa, targetRole: 'instructor' })}
                                  className="font-medium text-[#1B365D] dark:text-sky-400 hover:underline cursor-pointer"
                                  title="Change role to Instructor"
                                >
                                  Make Instructor
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStudent(sa);
                                  setEditRole(sa.role);
                                  setEditName(sa.name || '');
                                  setEditEmail(sa.email || '');
                                  setEditUsername(sa.username || '');
                                  setEditPassword(sa.password || '');
                                  setEditSpecialization(sa.specialization || '');
                                  setEditAvatarUrl(sa.avatarUrl || '');
                                  setEditInstructorCanPublish(sa.canPublishCourses !== false);

                                  if (sa.phone) {
                                    const match = COUNTRY_PHONE_CONFIGS.find(cfg => sa.phone?.startsWith(cfg.code));
                                    setEditPhonePrefix(match ? match.code : '+91');
                                    setEditPhoneRaw(match ? sa.phone.slice(match.code.length) : sa.phone);
                                  } else {
                                    setEditPhoneRaw('');
                                    setEditPhonePrefix('+91');
                                  }
                                }}
                                className="font-medium text-slate-800 dark:text-zinc-200 hover:underline cursor-pointer"
                                title={sa.role === 'admin' ? 'Edit admin details' : 'Edit sub-admin details'}
                              >
                                Edit
                              </button>
                              {!isProtectedAdmin && (
                                <button
                                  type="button"
                                  onClick={() => setUserToDelete({ id: sa.id, name: sa.name, role: 'sub-admin' })}
                                  className="font-medium text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                                  title={sa.role === 'admin' ? 'Remove admin' : 'Remove sub-admin'}
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
        </div>
      </section>

      {/* Modal - Edit Student Details */}
        <AnimatePresence>
          {editingStudent && (
            <motion.div
              key="enrollment-edit-student-modal"
              {...MODAL_BACKDROP_MOTION}
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs select-none"
            >
              <motion.div
                {...MODAL_SPRING_MOTION}
                className="w-full max-w-2xl bg-white dark:bg-[#161618] border border-slate-150/80 dark:border-white/5 rounded-3xl p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
              >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/5 pb-3">
                <h3 className="text-base font-serif italic font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Pencil className="w-4 h-4 text-amber-500" /> Edit {editingStudent.role === 'instructor' ? 'Instructor' : editingStudent.role === 'admin' ? 'Admin' : editingStudent.role === 'sub-admin' ? 'Sub-Admin' : 'Student'} Details ({editingStudent.name})
                </h3>
                <button
                  onClick={() => setEditingStudent(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-gray-300 transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setEditPhoneError('');
                  setEditFatherPhoneError('');

                  // Validation
                  if (editPhoneRaw) {
                    const cleaned = editPhoneRaw.replace(/\D/g, '');
                    const config = COUNTRY_PHONE_CONFIGS.find(c => c.code === editPhonePrefix);
                    const reqLen = config ? config.length : 10;
                    if (cleaned.length !== reqLen) {
                      setEditPhoneError(`Phone number must be exactly ${reqLen} digits for ${editPhonePrefix}`);
                      return;
                    }
                  }

                  if (editFatherPhoneRaw) {
                    const cleaned = editFatherPhoneRaw.replace(/\D/g, '');
                    const config = COUNTRY_PHONE_CONFIGS.find(c => c.code === editFatherPhonePrefix);
                    const reqLen = config ? config.length : 10;
                    if (cleaned.length !== reqLen) {
                      setEditFatherPhoneError(`Father's phone number must be exactly ${reqLen} digits for ${editFatherPhonePrefix}`);
                      return;
                    }
                  }

                  const finalPhone = editPhoneRaw.replace(/\D/g, '') ? `${editPhonePrefix}${editPhoneRaw.replace(/\D/g, '')}` : '';
                  const finalFatherPhone = editFatherPhoneRaw.replace(/\D/g, '') ? `${editFatherPhonePrefix}${editFatherPhoneRaw.replace(/\D/g, '')}` : '';

                  const canReassignRole =
                    currentUser.role === 'admin' &&
                    editingStudent.id !== 'admin-1' &&
                    editingStudent.id !== currentUser.id &&
                    ['instructor', 'sub-admin', 'admin'].includes(editingStudent.role) &&
                    ['instructor', 'sub-admin', 'admin'].includes(editRole);

                  const nextRole: UserRole = canReassignRole ? editRole : editingStudent.role;
                  const editPrereqMeta =
                    nextRole === 'student' && editCourse
                      ? getCoursePrerequisiteMeta(editCourse, editBatch, courses, masterCourses)
                      : null;
                  const editKnownCompleted =
                    nextRole === 'student'
                      ? getKnownStudentCompletedCourses(editEmail, students.filter(s => s.id !== editingStudent.id), registrationRequests, courses)
                      : [];
                  const mergedEditCompleted = Array.from(
                    new Set([...editKnownCompleted, ...editCompletedCourses].map(c => c.trim()).filter(Boolean))
                  );
                  const canEditOverride = ['admin', 'sub-admin'].includes(currentUser.role) && editPrereqOverride;

                  if (editPrereqMeta?.hasPrerequisites && !canEditOverride) {
                    const prereqCheck = validateStudentPrerequisites({
                      meta: editPrereqMeta,
                      declaredCompletedCourses: editCompletedCourses,
                      knownCompletedCourses: editKnownCompleted,
                      lastQualification: editLastQualification,
                      prerequisiteConfirmed: true,
                    });
                    if (!prereqCheck.valid) {
                      setEditPrereqError(prereqCheck.errors[0]);
                      return;
                    }
                  }
                  setEditPrereqError('');

                  const baseUpdated: UserAccount = {
                    ...editingStudent,
                    role: nextRole,
                    name: editName.trim(),
                    email: editEmail.trim(),
                    phone: finalPhone,
                    assignedInstructorId: editAssignedInstructorId || undefined,
                    fatherName: editFatherName.trim() || undefined,
                    fatherPhone: finalFatherPhone || undefined,
                    address: editAddress.trim() || undefined,
                    lastQualification: editLastQualification.trim() || undefined,
                    gender: editGender || undefined,
                    dob: editDob || undefined,
                    avatarUrl: editAvatarUrl || undefined,
                    username: editUsername.trim() || undefined,
                    password: editPassword.trim() || undefined,
                    batch: editBatch,
                    course: editCourse || undefined,
                    completedCourses: mergedEditCompleted.length > 0 ? mergedEditCompleted : undefined,
                    prerequisiteVerified: editPrereqMeta?.hasPrerequisites ? true : editingStudent.prerequisiteVerified,
                    specialization: editSpecialization.trim() || (nextRole === 'instructor' ? 'General Mentor / Coach' : undefined),
                    canPublishCourses: nextRole === 'instructor' ? editInstructorCanPublish : editingStudent.canPublishCourses,
                  };
                  let updatedStudent: UserAccount = baseUpdated;
                  if (editingStudent.role === 'student') {
                    const editAccess = getStudentPaymentAccess(baseUpdated, courses);
                    updatedStudent =
                      editPaymentStatus === 'paid'
                        ? (editingStudent.paymentStatus === 'paid' && !editAccess.isLocked
                            ? {
                                ...baseUpdated,
                                paymentStatus: 'paid',
                                paidAmount: editingStudent.paidAmount || editAccess.payableAmount,
                                paymentId: editingStudent.paymentId || 'ADMIN_VERIFIED',
                              }
                            : buildPaidUserUpdate(
                                baseUpdated,
                                courses,
                                editAccess.payableAmount,
                                editingStudent.paymentId || `ADMIN_VERIFIED_${Math.random().toString(36).substr(2, 9).toUpperCase()}`
                              ))
                        : buildLockedMonthlyUserUpdate(baseUpdated);
                  }

                  setPendingStudentUpdate(updatedStudent);
                }}
                className="space-y-4 text-xs"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Name */}
                  <div className="space-y-1">
                    <label className="text-xs  text-slate-500 dark:text-gray-400  font-semibold">
                      {editingStudent.role === 'instructor' ? 'Instructor Name' : editingStudent.role === 'admin' ? 'Admin Name' : editingStudent.role === 'sub-admin' ? 'Sub-Admin Name' : 'Student Name'}
                    </label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={e => setEditName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070708] border border-slate-200 dark:border-white/5 rounded-xl text-slate-800 dark:text-gray-100 font-sans focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  {/* Email */}
                  <div className="space-y-1">
                    <label className="text-xs  text-slate-500 dark:text-gray-400  font-semibold">Email Address</label>
                    <input
                      type="email"
                      required
                      value={editEmail}
                      onChange={e => setEditEmail(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070708] border border-slate-200 dark:border-white/5 rounded-xl text-slate-800 dark:text-gray-100 font-sans focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  {/* Phone */}
                  <div className="space-y-1">
                    <label className="text-xs  text-slate-500 dark:text-gray-400  font-semibold">Primary Contact Phone</label>
                    <div className="flex gap-1.5">
                      <select
                        value={editPhonePrefix}
                        onChange={e => setEditPhonePrefix(e.target.value)}
                        className="px-2 py-2 bg-slate-50 dark:bg-[#070708] border border-slate-200 dark:border-white/5 rounded-xl text-slate-800 dark:text-gray-100 focus:outline-none"
                      >
                        {COUNTRY_PHONE_CONFIGS.map(c => (
                          <option key={c.code + c.name} value={c.code}>{c.flag} {c.code}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={editPhoneRaw}
                        onChange={e => setEditPhoneRaw(e.target.value)}
                        placeholder="Enter digits"
                        className="flex-1 px-3 py-2 bg-slate-50 dark:bg-[#070708] border border-slate-200 dark:border-white/5 rounded-xl text-slate-800 dark:text-gray-100 focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 focus:outline-none"
                      />
                    </div>
                    {editPhoneError && <p className="text-xs text-rose-500  mt-0.5">{editPhoneError}</p>}
                  </div>

                  {/* Super Admin Role Assignment (Instructor <-> Admin / Sub-Admin) */}
                  {currentUser.role === 'admin' &&
                    editingStudent.id !== 'admin-1' &&
                    editingStudent.id !== currentUser.id &&
                    ['instructor', 'sub-admin', 'admin'].includes(editingStudent.role) && (
                      <div className="space-y-1">
                        <label className="text-xs text-indigo-600 dark:text-indigo-400 font-semibold flex items-center gap-1.5">
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                          Account Role (Super Admin Control)
                        </label>
                        <select
                          value={editRole}
                          onChange={e => setEditRole(e.target.value as UserRole)}
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070708] border border-indigo-200/70 dark:border-indigo-500/20 rounded-xl text-slate-800 dark:text-gray-100 font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                        >
                          <option value="instructor">Instructor (Faculty)</option>
                          <option value="sub-admin">Sub-Admin (Coordinating Officer)</option>
                          <option value="admin">Admin (Super Admin)</option>
                        </select>
                      </div>
                    )}

                  {/* Instructor only fields */}
                  {((currentUser.role === 'admin' &&
                    editingStudent.id !== 'admin-1' &&
                    editingStudent.id !== currentUser.id &&
                    ['instructor', 'sub-admin', 'admin'].includes(editingStudent.role)
                      ? editRole
                      : editingStudent.role) === 'instructor') && (
                    <>
                      <div className="space-y-1">
                        <label className="text-xs  text-slate-500 dark:text-gray-400  font-semibold">Specialization</label>
                        <input
                          type="text"
                          value={editSpecialization}
                          onChange={e => setEditSpecialization(e.target.value)}
                          placeholder="e.g. Advanced AI Models"
                          className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070708] border border-slate-200 dark:border-white/5 rounded-xl text-slate-800 dark:text-gray-100 font-sans focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 focus:outline-none"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={editInstructorCanPublish}
                            onChange={e => setEditInstructorCanPublish(e.target.checked)}
                            className="w-4 h-4 rounded text-amber-500 focus:ring-amber-500/30 cursor-pointer"
                          />
                          <span className="text-xs font-bold text-slate-700 dark:text-zinc-200">
                            Allow Course & Batch Publishing (Instructor Panel)
                          </span>
                        </label>
                      </div>
                    </>
                  )}

                  {/* Student only fields */}
                  {editingStudent.role === 'student' && (
                  <>
                  {/* Tutor Assignment */}
                  <div className="space-y-1">
                    <label className="text-xs  text-slate-500 dark:text-gray-400  font-semibold">Assigned Instructor / Tutor</label>
                    <select
                      value={editAssignedInstructorId}
                      onChange={e => setEditAssignedInstructorId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070708] border border-slate-200 dark:border-white/5 rounded-xl text-slate-805 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                    >
                      <option value="">Unassigned</option>
                      {instructors.map(ins => (
                        <option key={ins.id} value={ins.id}>{ins.name} ({ins.specialization || 'Coaching'})</option>
                      ))}
                    </select>
                  </div>

                  {/* Payment Status */}
                  <div className="space-y-1">
                    <label className="text-xs text-slate-500 dark:text-gray-400 font-semibold flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                      Student Payment / Fee Settle Status
                    </label>
                    <select
                      value={editPaymentStatus}
                      onChange={e => setEditPaymentStatus(e.target.value as 'pending' | 'paid')}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070708] border border-slate-200 dark:border-white/5 rounded-xl text-slate-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 font-bold"
                    >
                      <option value="pending" className="text-rose-500 dark:text-rose-400 font-semibold bg-white dark:bg-[#161618]">Unpaid / Fee Settle Required (Locked out of Panel)</option>
                      <option value="paid" className="text-emerald-500 dark:text-emerald-450 font-semibold bg-white dark:bg-[#161618]">Paid / Settle Accomplished (Full Access Granted)</option>
                    </select>
                  </div>
                  </>
                  )}

                  {/* Username */}
                  <div className="space-y-1">
                    <label className="text-xs  text-slate-500 dark:text-gray-400  font-semibold">Username for Login</label>
                    <input
                      type="text"
                      required
                      value={editUsername}
                      onChange={e => setEditUsername(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070708] border border-slate-200 dark:border-white/5 rounded-xl text-slate-800 dark:text-gray-100 font-sans focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  {/* Password */}
                  <div className="space-y-1">
                    <label className="text-xs  text-slate-500 dark:text-gray-400  font-semibold">Password for Login</label>
                    <input
                      type="text"
                      required
                      value={editPassword}
                      onChange={e => setEditPassword(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070708] border border-slate-200 dark:border-white/5 rounded-xl text-slate-800 dark:text-gray-100 font-sans focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  {editingStudent.role === 'student' && (
                  <>
                  {/* Father Name */}
                  <div className="space-y-1">
                    <label className="text-xs  text-slate-500 dark:text-gray-400  font-semibold">Father / Guardian Name</label>
                    <input
                      type="text"
                      value={editFatherName}
                      onChange={e => setEditFatherName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070708] border border-slate-200 dark:border-white/5 rounded-xl text-slate-800 dark:text-gray-100 font-sans focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  {/* Last Qualification */}
                  <div className="space-y-1">
                    <label className="text-xs  text-slate-500 dark:text-gray-400  font-semibold">Last Academic Qualification</label>
                    <input
                      type="text"
                      value={editLastQualification}
                      onChange={e => setEditLastQualification(e.target.value)}
                      placeholder="e.g. Higher Secondary Certificate"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070708] border border-slate-200 dark:border-white/5 rounded-xl text-slate-800 dark:text-gray-100 font-sans focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 focus:outline-none"
                    />
                  </div>

                  {/* Gender */}
                  <div className="space-y-1">
                    <label className="text-xs  text-slate-500 dark:text-gray-400  font-semibold">Gender</label>
                    <select
                      value={editGender}
                      onChange={e => setEditGender(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070708] border border-slate-200 dark:border-white/5 rounded-xl text-slate-805 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                    >
                      <option value="">Choose gender</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  {/* Date of Birth */}
                  <div className="space-y-1">
                    <label className="text-xs  text-slate-500 dark:text-gray-400  font-semibold">Date of Birth</label>
                    <input
                      type="date"
                      value={editDob}
                      onChange={e => setEditDob(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070708] border border-slate-200 dark:border-white/5 rounded-xl text-slate-805 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                    />
                  </div>

                  {/* Enrolled Professional Course & Batch */}
                  <div className="space-y-1">
                    <label className="text-xs  text-slate-500 dark:text-gray-400  font-semibold">Enrolled Professional Course & Batch</label>
                    <select
                      value={editCourse && editBatch ? `${editCourse}::${editBatch}` : editCourse || ''}
                      onChange={e => {
                        const val = e.target.value;
                        setEditPrereqError('');
                        setEditPrereqOverride(false);
                        if (val.includes('::')) {
                          const [cName, cBatch] = val.split('::');
                          setEditCourse(cName);
                          setEditBatch(cBatch);
                        } else {
                          setEditCourse(val);
                          setEditBatch('');
                        }
                      }}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070708] border border-slate-200 dark:border-white/5 rounded-xl text-slate-805 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                    >
                      <option value="">-- No Enrolled Course/Optional --</option>
                      {courses.filter(c => c.status === 'upcoming' || c.status === 'ongoing').map(c => {
                        const pMeta = getCoursePrerequisiteMeta(c.name, c.batchNumber, courses, masterCourses);
                        const lvlTag = pMeta.level !== 'beginner' ? ` [${pMeta.level === 'advanced' ? 'Advanced' : 'Intermediate'}]` : '';
                        return (
                          <option key={c.id} value={`${c.name}::${c.batchNumber || ''}`}>
                            {c.name}{lvlTag} (Batch: {c.batchNumber || 'stb_001'}){c.status === 'ongoing' ? ' [Ongoing]' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {editCourse && (() => {
                    const prereqMeta = getCoursePrerequisiteMeta(editCourse, editBatch, courses, masterCourses);
                    if (!prereqMeta.hasPrerequisites) return null;
                    const knownCompleted = getKnownStudentCompletedCourses(
                      editEmail,
                      students.filter(s => s.id !== editingStudent.id),
                      registrationRequests,
                      courses
                    );
                    const prereqValidation = validateStudentPrerequisites({
                      meta: prereqMeta,
                      declaredCompletedCourses: editCompletedCourses,
                      knownCompletedCourses: knownCompleted,
                      lastQualification: editLastQualification,
                      prerequisiteConfirmed: true,
                    });
                    const ownedLower = new Set(
                      [...knownCompleted, ...editCompletedCourses].map(c => c.trim().toLowerCase()).filter(Boolean)
                    );
                    const candidateCourses = Array.from(
                      new Set([
                        ...prereqMeta.prerequisiteCourses,
                        ...courses.map(c => c.name.trim()).filter(n => n && n.toLowerCase() !== editCourse.trim().toLowerCase()),
                        ...masterCourses.map(m => m.name.trim()).filter(n => n && n.toLowerCase() !== editCourse.trim().toLowerCase()),
                        ...(prereqMeta.prerequisiteCourses.length === 0 ? ['Foundational / Equivalent Track Completed'] : []),
                        ...editCompletedCourses,
                      ])
                    );

                    return (
                      <div className="md:col-span-2 p-3.5 rounded-2xl border border-indigo-200/70 dark:border-indigo-500/20 bg-indigo-50/40 dark:bg-indigo-950/15 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <ShieldCheck className={`w-4 h-4 ${prereqValidation.valid || editPrereqOverride ? 'text-emerald-500' : 'text-indigo-500'}`} />
                            Course Prerequisite Validation ({prereqMeta.level})
                          </span>
                          {prereqMeta.prerequisiteQualification && (
                            <span className={`text-[10px] font-bold ${prereqValidation.qualificationMet ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                              Min: {prereqMeta.prerequisiteQualification}
                            </span>
                          )}
                        </div>

                        {prereqMeta.prerequisiteCourses.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {prereqMeta.prerequisiteCourses.map(reqC => {
                              const met = ownedLower.has(reqC.trim().toLowerCase());
                              return (
                                <span
                                  key={reqC}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-semibold border ${
                                    met
                                      ? 'bg-emerald-100/80 border-emerald-300 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                                      : 'bg-amber-100/80 border-amber-300 text-amber-900 dark:bg-amber-500/20 dark:text-amber-300'
                                  }`}
                                >
                                  {met ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                                  {reqC}
                                </span>
                              );
                            })}
                          </div>
                        )}

                        <div className="flex flex-wrap gap-1.5">
                          {candidateCourses.map(optC => {
                            const isKnown = knownCompleted.some(k => k.trim().toLowerCase() === optC.trim().toLowerCase());
                            const isChecked = editCompletedCourses.some(c => c.trim().toLowerCase() === optC.trim().toLowerCase()) || isKnown;
                            return (
                              <button
                                key={optC}
                                type="button"
                                disabled={isKnown}
                                onClick={() => {
                                  setEditPrereqError('');
                                  setEditCompletedCourses(prev =>
                                    prev.some(c => c.trim().toLowerCase() === optC.trim().toLowerCase())
                                      ? prev.filter(c => c.trim().toLowerCase() !== optC.trim().toLowerCase())
                                      : [...prev, optC]
                                  );
                                }}
                                className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition cursor-pointer flex items-center gap-1 ${
                                  isChecked
                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                    : 'bg-white dark:bg-[#070708] text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-white/10'
                                }`}
                              >
                                {isChecked && <Check className="w-3 h-3" />}
                                {optC}
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={editCustomPrereqCourse}
                            onChange={e => setEditCustomPrereqCourse(e.target.value)}
                            placeholder="Add prior course completed..."
                            className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-[#070708] border border-slate-200 dark:border-white/10 rounded-xl text-slate-800 dark:text-gray-100"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const clean = editCustomPrereqCourse.trim();
                              if (!clean) return;
                              setEditPrereqError('');
                              setEditCompletedCourses(prev =>
                                prev.some(c => c.trim().toLowerCase() === clean.toLowerCase()) ? prev : [...prev, clean]
                              );
                              setEditCustomPrereqCourse('');
                            }}
                            className="px-3 py-1.5 bg-slate-800 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer"
                          >
                            Add
                          </button>
                        </div>

                        {['admin', 'sub-admin'].includes(currentUser.role) && (
                          <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 dark:text-zinc-300 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={editPrereqOverride}
                              onChange={e => {
                                setEditPrereqOverride(e.target.checked);
                                setEditPrereqError('');
                              }}
                              className="w-3.5 h-3.5 rounded text-amber-500 cursor-pointer"
                            />
                            Admin Override: Save course enrollment without full prerequisite match
                          </label>
                        )}

                        {editPrereqError && (
                          <p className="text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 px-3 py-1.5 rounded-xl">
                            {editPrereqError}
                          </p>
                        )}
                      </div>
                    );
                  })()}
                  </>
                  )}

                  {/* Profile Photo Upload Section */}
                  <div className="space-y-1.5 md:col-span-2">
                    <label className="text-xs  text-slate-500 dark:text-gray-400  font-semibold">Profile Photo (Maximum 150KB)</label>
                    <div className="flex items-center gap-4 p-3 bg-white dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-white/5">
                      {editAvatarUrl ? (
                        <div className="relative">
                          <img 
                            src={editAvatarUrl} 
                            alt="Preview" 
                            className="w-10 h-10 rounded-full object-cover border border-amber-500 shadow-xs"
                            referrerPolicy="no-referrer"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setEditAvatarUrl('');
                              setEditAvatarError('');
                            }}
                            className="absolute -top-1 -right-1 bg-rose-500 text-white rounded-full p-0.5 hover:bg-rose-600 transition shadow"
                            title="Remove Photo"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400">
                          <Camera className="w-4 h-4" />
                        </div>
                      )}
                      <div className="flex flex-col flex-1 pl-2">
                        <input
                          type="file"
                          id="edit-avatar-upload"
                          accept="image/*"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              setEditAvatarError('');
                              const compressedUrl = await compressImage(file);
                              setEditAvatarUrl(compressedUrl);
                            } catch (err) {
                              setEditAvatarError("Could not process photo.");
                              setEditAvatarUrl('');
                            }
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                        <label
                          htmlFor="edit-avatar-upload"
                          className="inline-flex items-center self-start gap-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-750 px-2.5 py-1 text-xs font-bold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer text-slate-700 dark:text-slate-300 transition"
                        >
                          <Upload className="w-3 h-3" />
                          {editAvatarUrl ? 'Change' : 'Select Photo'}
                        </label>
                        {editAvatarError && (
                          <p className="text-xs text-rose-500 font-bold mt-1">
                            {editAvatarError}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Address - spans full width */}
                <div className="space-y-1">
                  <label className="text-xs  text-slate-500 dark:text-gray-400  font-semibold">Postal / Residental Address</label>
                  <textarea
                    value={editAddress}
                    onChange={e => setEditAddress(e.target.value)}
                    rows={2}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-[#070708] border border-slate-200 dark:border-white/5 rounded-xl text-slate-800 dark:text-gray-100 font-sans focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 focus:outline-none"
                  />
                </div>

                {/* Submit / Cancel Buttons */}
                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-white/5">
                  <button
                    type="button"
                    onClick={() => setEditingStudent(null)}
                    className="px-4 py-2 bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-gray-300 font-bold hover:bg-slate-200 dark:hover:bg-white/10 rounded-xl transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-amber-950 font-bold rounded-xl transition shadow-md active:scale-[0.98]"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Delete User Confirmation Modal */}
        <AnimatePresence>
          {userToDelete && (
            <motion.div
              key="enrollment-delete-user-modal"
              {...MODAL_BACKDROP_MOTION}
              className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
            >
              <motion.div
                {...MODAL_SPRING_MOTION}
                className="w-full max-w-md bg-white dark:bg-[#161618] rounded-2xl border border-slate-100 dark:border-white/5 p-6 shadow-2xl relative"
              >
                <div className="flex items-center gap-3 text-rose-500 mb-4">
                  <div className="p-2.5 bg-rose-500/10 rounded-xl">
                    <Trash2 className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white">
                      Confirm Permanent Deletion
                    </h3>
                    <p className="text-xs    text-slate-400">
                      Irreversible Operation
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-gray-350 leading-relaxed mb-6">
                  Are you absolutely sure you want to delete the record of <strong className="font-bold text-slate-900 dark:text-white">{userToDelete.name}</strong> ({userToDelete.role})? This will permanently purge their profile logs, class registers, and academic histories.
                </p>

                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setUserToDelete(null)}
                    className="px-4 py-2.5 text-xs bg-slate-100 dark:bg-white/5 text-slate-705 dark:text-gray-300 font-bold hover:bg-slate-200 dark:hover:bg-white/10 rounded-xl cursor-pointer transition active:scale-[0.98]"
                  >
                    No, Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (userToDelete.role === 'student') {
                        if (['admin', 'sub-admin'].includes(currentUser.role)) {
                          onRemoveStudent(userToDelete.id);
                        }
                      } else if (userToDelete.role === 'instructor') {
                        if (onRemoveInstructor) onRemoveInstructor(userToDelete.id);
                      } else if (userToDelete.role === 'sub-admin') {
                        if (onRemoveSubAdmin) onRemoveSubAdmin(userToDelete.id);
                      }
                      setUserToDelete(null);
                    }}
                    className="px-5 py-2.5 text-xs bg-rose-500 hover:bg-rose-600 text-white font-bold rounded-xl cursor-pointer transition shadow-md active:scale-[0.98]"
                  >
                    Yes, Delete Record
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Edit Student Confirmation Modal */}
        <AnimatePresence>
          {pendingStudentUpdate && (
            <motion.div
              key="enrollment-confirm-update-modal"
              {...MODAL_BACKDROP_MOTION}
              className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
            >
              <motion.div
                {...MODAL_SPRING_MOTION}
                className="w-full max-w-md bg-white dark:bg-[#161618] rounded-2xl border border-slate-100 dark:border-white/5 p-6 shadow-2xl relative"
              >
                <div className="flex items-center gap-3 text-amber-500 mb-4">
                  <div className="p-2.5 bg-amber-500/10 rounded-xl">
                    <Pencil className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white">
                      Confirm Profile Modifications
                    </h3>
                    <p className="text-xs    text-slate-400">
                      Directory Updates
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-gray-350 leading-relaxed mb-6">
                  Do you want to save the new information for <strong className="font-bold text-slate-900 dark:text-white">{pendingStudentUpdate.name}</strong>? These updates will immediately synchronize with our secure Firebase storage and react on other browsers.
                </p>

                <div className="flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setPendingStudentUpdate(null)}
                    className="px-4 py-2.5 text-xs bg-slate-100 dark:bg-white/5 text-slate-705 dark:text-gray-300 font-bold hover:bg-slate-200 dark:hover:bg-white/10 rounded-xl cursor-pointer transition active:scale-[0.98]"
                  >
                    Discard Changes
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (onUpdateStudent) {
                        onUpdateStudent(pendingStudentUpdate);
                      }
                      setPendingStudentUpdate(null);
                      setEditingStudent(null);
                    }}
                    className="px-5 py-2.5 text-xs bg-amber-500 hover:bg-amber-600 text-amber-955 font-bold rounded-xl cursor-pointer transition shadow-md active:scale-[0.98]"
                  >
                    Confirm & Update
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}

          {/* Super Admin Role Switch Confirmation Modal (Instructor <-> Admin / Sub-Admin) */}
          {roleChangeTarget && currentUser.role === 'admin' && (
            <motion.div
              key="enrollment-role-change-modal"
              {...MODAL_BACKDROP_MOTION}
              className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
            >
              <motion.div
                {...MODAL_SPRING_MOTION}
                className="w-full max-w-md bg-white dark:bg-[#161618] rounded-2xl border border-slate-100 dark:border-white/5 p-6 shadow-2xl relative space-y-4"
              >
                <div className="flex items-center gap-3 text-indigo-600 dark:text-indigo-400">
                  <div className="p-2.5 bg-indigo-500/10 rounded-xl">
                    <ArrowLeftRight className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white">
                      Change Account Role
                    </h3>
                    <p className="text-xs text-slate-400">
                      Super Admin Role Assignment
                    </p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 dark:text-gray-350 leading-relaxed">
                  Select the new role for <strong className="font-bold text-slate-900 dark:text-white">{roleChangeTarget.user.name}</strong> (currently{' '}
                  <span className="font-semibold">
                    {roleChangeTarget.user.role === 'admin'
                      ? 'Admin (Super Admin)'
                      : roleChangeTarget.user.role === 'sub-admin'
                        ? 'Sub-Admin'
                        : 'Instructor'}
                  </span>
                  ).
                </p>

                <div className="space-y-2">
                  {(['instructor', 'admin', 'sub-admin'] as const).map(optionRole => {
                    const isCurrent = roleChangeTarget.user.role === optionRole;
                    const isSelected = roleChangeTarget.targetRole === optionRole;
                    const label =
                      optionRole === 'admin'
                        ? 'Admin (Super Admin)'
                        : optionRole === 'sub-admin'
                          ? 'Sub-Admin (Coordinating Officer)'
                          : 'Instructor (Faculty)';
                    const desc =
                      optionRole === 'admin'
                        ? 'Full administrative access including role controls, staff accounts, and backups.'
                        : optionRole === 'sub-admin'
                          ? 'Administrative access to schedules, enrollments, and progress without super-admin controls.'
                          : 'Faculty access to assigned courses, classes, attendance, and student grading.';

                    return (
                      <button
                        key={optionRole}
                        type="button"
                        disabled={isCurrent}
                        onClick={() => setRoleChangeTarget({ ...roleChangeTarget, targetRole: optionRole })}
                        className={`w-full text-left p-3 rounded-xl border transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          isSelected
                            ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-500/10'
                            : 'border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">{label}</span>
                          {isCurrent ? (
                            <span className="text-[10px] font-semibold text-slate-400">Current Role</span>
                          ) : isSelected ? (
                            <CheckCircle2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                          ) : null}
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{desc}</p>
                      </button>
                    );
                  })}
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setRoleChangeTarget(null)}
                    className="px-4 py-2.5 text-xs bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-gray-300 font-bold hover:bg-slate-200 dark:hover:bg-white/10 rounded-xl cursor-pointer transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={roleChangeTarget.targetRole === roleChangeTarget.user.role}
                    onClick={() => {
                      if (onChangeUserRole) {
                        onChangeUserRole(roleChangeTarget.user.id, roleChangeTarget.targetRole);
                      }
                      setRoleChangeTarget(null);
                    }}
                    className="px-5 py-2.5 text-xs bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold rounded-xl cursor-pointer transition shadow-md"
                  >
                    Confirm Role Change
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}

          {/* Quick Payment Settlement Modal */}
          {paymentSettleStudent && (() => {
            const settleAccess = getStudentPaymentAccess(paymentSettleStudent, courses);
            const isMonthly = settleAccess.paymentMode === 'monthly';
            const isCurrentlyUnlockedPaid = settleAccess.isPaidForCurrentCycle;

            return (
            <motion.div
              key="enrollment-payment-settle-modal"
              {...MODAL_BACKDROP_MOTION}
              className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
            >
              <motion.div
                {...MODAL_SPRING_MOTION}
                className="w-full max-w-md bg-white dark:bg-[#161618] rounded-2xl border border-slate-100 dark:border-white/5 p-6 shadow-2xl relative"
              >
                {isCurrentlyUnlockedPaid ? (
                  <>
                    <div className="flex items-center gap-3 text-rose-500 mb-4">
                      <div className="p-2.5 bg-rose-500/10 rounded-xl">
                        <X className="w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white">
                          {isMonthly ? `Lock Panel for Block ${Math.min(settleAccess.totalBlocks, settleAccess.currentBlock + 1)} of ${settleAccess.totalBlocks}` : 'Revert Student Payment Status'}
                        </h3>
                        <p className="text-xs text-slate-400">
                          Lock Access Ledger
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-gray-350 leading-relaxed mb-6">
                      {isMonthly ? (
                        <>
                          Mark Block {settleAccess.currentBlock} as ended and lock <strong className="font-bold text-slate-900 dark:text-white">{dedupeRepeatedLastName(paymentSettleStudent.name)}</strong>'s panel for <strong className="text-rose-500 font-bold">Block {Math.min(settleAccess.totalBlocks, settleAccess.currentBlock + 1)} of {settleAccess.totalBlocks}</strong>? 
                          Their student dashboard will stay locked until they complete the next block payment.
                        </>
                      ) : (
                        <>
                          Are you sure you want to mark <strong className="font-bold text-slate-900 dark:text-white">{dedupeRepeatedLastName(paymentSettleStudent.name)}</strong> as <strong className="text-rose-500 font-bold">Unpaid</strong>? 
                          This will lock them out of their student dashboard panel, requiring payment resolution or administrator override to restore access.
                        </>
                      )}
                    </p>

                    <div className="flex justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => setPaymentSettleStudent(null)}
                        className="px-4 py-2.5 text-xs bg-slate-100 dark:bg-white/5 text-slate-705 dark:text-gray-300 font-bold hover:bg-slate-200 dark:hover:bg-white/10 rounded-xl cursor-pointer transition active:scale-[0.98]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (onUpdateStudent) {
                            onUpdateStudent(buildLockedMonthlyUserUpdate(paymentSettleStudent));
                          }
                          setPaymentSettleStudent(null);
                        }}
                        className="px-5 py-2.5 text-xs bg-rose-500 hover:bg-rose-600 text-white font-bold rounded-xl cursor-pointer transition shadow-md active:scale-[0.98]"
                      >
                        {isMonthly ? `Yes, Lock for Block ${Math.min(settleAccess.totalBlocks, settleAccess.currentBlock + 1)}` : 'Yes, Mark as Unpaid'}
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-3 text-emerald-500 mb-4">
                      <div className="p-2.5 bg-emerald-500/10 rounded-xl">
                        <Check className="w-6 h-6" />
                      </div>
                      <div>
                        <h3 className="text-base font-serif font-bold text-slate-900 dark:text-white">
                          {settleAccess.admissionFeeDue
                            ? 'Settle Admission Fee'
                            : isMonthly
                              ? `Settle Block ${settleAccess.currentBlock} of ${settleAccess.totalBlocks}`
                              : 'Settle Student Account Payment'}
                        </h3>
                        <p className="text-xs text-slate-400">
                          {settleAccess.admissionFeeDue
                            ? isMonthly
                              ? `Confirm admission & unlock Block 1 of ${settleAccess.totalBlocks}`
                              : 'Record one-time admission fee'
                            : isMonthly
                              ? `Unlock Block ${settleAccess.currentBlock} of ${settleAccess.totalBlocks}`
                              : 'Bypass Fee Gate'}
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-gray-350 leading-relaxed mb-6">
                      {settleAccess.admissionFeeDue ? (
                        isMonthly ? (
                          <>
                            Mark <strong className="font-bold text-slate-900 dark:text-white">{dedupeRepeatedLastName(paymentSettleStudent.name)}</strong>'s one-time <strong className="text-emerald-600 dark:text-emerald-400 font-bold">Admission Fee (₹{settleAccess.payableAmount.toLocaleString('en-IN')})</strong> as Paid? Block 1 of {settleAccess.totalBlocks} unlocks immediately and the monthly block fee of <strong className="font-bold text-slate-900 dark:text-white">₹{settleAccess.baseCourseFee.toLocaleString('en-IN')}/block</strong> begins from Block 2.
                          </>
                        ) : (
                          <>
                            Mark <strong className="font-bold text-slate-900 dark:text-white">{dedupeRepeatedLastName(paymentSettleStudent.name)}</strong>'s one-time <strong className="text-emerald-600 dark:text-emerald-400 font-bold">Admission Fee (₹{settleAccess.payableAmount.toLocaleString('en-IN')})</strong> as Paid?{settleAccess.baseCourseFee > 0 ? ` Remaining course fee of ₹${settleAccess.baseCourseFee.toLocaleString('en-IN')} will stay due afterwards.` : ' Their student dashboard will unlock immediately.'}
                          </>
                        )
                      ) : isMonthly ? (
                        <>
                          Mark <strong className="font-bold text-slate-900 dark:text-white">{dedupeRepeatedLastName(paymentSettleStudent.name)}</strong>'s <strong className="text-emerald-500 font-bold">Block {settleAccess.currentBlock} of {settleAccess.totalBlocks} (₹{settleAccess.payableAmount.toLocaleString('en-IN')})</strong> as Paid? 
                          This immediately unlocks their student panel for Block {settleAccess.currentBlock}.
                        </>
                      ) : (
                        <>
                          Are you sure you want to mark <strong className="font-bold text-slate-900 dark:text-white">{dedupeRepeatedLastName(paymentSettleStudent.name)}</strong> as <strong className="text-emerald-500 font-bold">Paid</strong>? 
                          This will instantly bypass the payment gateway, register their account as fully settled, and grant them complete access to their student dashboard.
                        </>
                      )}
                    </p>

                    <div className="flex justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => setPaymentSettleStudent(null)}
                        className="px-4 py-2.5 text-xs bg-slate-100 dark:bg-white/5 text-slate-705 dark:text-gray-300 font-bold hover:bg-slate-200 dark:hover:bg-white/10 rounded-xl cursor-pointer transition active:scale-[0.98]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (onUpdateStudent) {
                            const adminRef = 'ADMIN_VERIFIED_' + Math.random().toString(36).substr(2, 9).toUpperCase();
                            onUpdateStudent(buildPaidUserUpdate(paymentSettleStudent, courses, settleAccess.payableAmount, adminRef));
                          }
                          setPaymentSettleStudent(null);
                        }}
                        className="px-5 py-2.5 text-xs bg-emerald-500 hover:bg-emerald-600 text-white font-bold rounded-xl cursor-pointer transition shadow-md active:scale-[0.98]"
                      >
                        {settleAccess.admissionFeeDue
                          ? 'Mark Admission Paid'
                          : isMonthly
                            ? `Mark Block ${settleAccess.currentBlock} Paid`
                            : 'Yes, Mark as Paid'}
                      </button>
                    </div>
                  </>
                )}
              </motion.div>
            </motion.div>
            );
          })()}

          {/* Interview Scheduler Modal */}
          {schedulingRequest && (
            <motion.div
              key="enrollment-interview-scheduler-modal"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 z-50 flex items-center justify-center p-4"
            >
              <motion.div
                {...MODAL_BACKDROP_MOTION}
                className="absolute inset-0 bg-slate-900/60 backdrop-blur-xs cursor-default"
                onClick={() => setSchedulingRequest(null)}
              />

              <motion.div
                {...MODAL_SPRING_MOTION}
                className="relative w-full max-w-md p-6 bg-white dark:bg-[#0C0D0E] border border-slate-200/80 dark:border-white/10 rounded-3xl shadow-xl overflow-hidden z-10"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-3 bg-amber-500/10 rounded-2xl border border-amber-500/20">
                    <Clock className="w-5 h-5 text-amber-500" />
                  </div>
                  <div>
                    <h3 className="text-base font-serif font-bold text-slate-900 dark:text-gray-100 font-sans">
                      Admission Interview Scheduler
                    </h3>
                    <p className="text-xs    text-slate-400 font-bold">
                      Prospect: {schedulingRequest.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSchedulingRequest(null)}
                    className="absolute top-5 right-5 p-1 bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-full transition cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="space-y-4 my-4">
                  {/* Status Selection */}
                  <div className="space-y-1.5 animate-fadeIn">
                    <label className="text-xs  text-slate-400 dark:text-gray-500  font-semibold">Interview Status *</label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setInterviewStatus('not_scheduled')}
                        className={`px-3 py-2 text-xs font-semibold rounded-xl border text-center transition ${interviewStatus === 'not_scheduled' ? 'border-amber-500 bg-amber-500/10 text-amber-500 font-bold' : 'border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-[#161618] text-slate-500 dark:text-gray-400'}`}
                      >
                        Not Scheduled
                      </button>
                      <button
                        type="button"
                        onClick={() => setInterviewStatus('scheduled')}
                        className={`px-3 py-2 text-xs font-semibold rounded-xl border text-center transition ${interviewStatus === 'scheduled' ? 'border-blue-500 bg-blue-500/10 text-blue-500 font-bold' : 'border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-[#161618] text-slate-500 dark:text-gray-400'}`}
                      >
                        Scheduled
                      </button>
                      <button
                        type="button"
                        onClick={() => setInterviewStatus('completed')}
                        className={`px-3 py-2 text-xs font-semibold rounded-xl border text-center transition ${interviewStatus === 'completed' ? 'border-emerald-500 bg-emerald-500/10 text-emerald-500 font-bold' : 'border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-[#161618] text-slate-500 dark:text-gray-400'}`}
                      >
                        Completed
                      </button>
                      <button
                        type="button"
                        onClick={() => setInterviewStatus('cancelled')}
                        className={`px-3 py-2 text-xs font-semibold rounded-xl border text-center transition ${interviewStatus === 'cancelled' ? 'border-rose-500 bg-rose-500/10 text-rose-500 font-bold' : 'border-slate-200 dark:border-white/5 bg-slate-50 dark:bg-[#161618] text-slate-500 dark:text-gray-400'}`}
                      >
                        Cancelled
                      </button>
                    </div>
                  </div>

                  {/* Date & Time */}
                  {interviewStatus !== 'not_scheduled' && (
                    <div className="grid grid-cols-2 gap-3 pb-1">
                      <div className="space-y-1.5">
                        <label className="text-xs  text-slate-400 dark:text-gray-500  font-semibold">Interview Date</label>
                        <input
                          type="date"
                          value={interviewDate}
                          onChange={(e) => setInterviewDate(e.target.value)}
                          className="w-full text-xs bg-slate-50 dark:bg-[#161618] border border-slate-200 dark:border-transparent rounded-xl px-3 py-2 text-slate-900 dark:text-gray-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs  text-slate-400 dark:text-gray-500  font-semibold">Interview Time</label>
                        <input
                          type="time"
                          value={interviewTime}
                          onChange={(e) => setInterviewTime(e.target.value)}
                          className="w-full text-xs bg-slate-50 dark:bg-[#161618] border border-slate-200 dark:border-transparent rounded-xl px-3 py-2 text-slate-900 dark:text-gray-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Interviewer Notes */}
                  <div className="space-y-1.5">
                    <label className="text-xs  text-slate-400 dark:text-gray-500  font-semibold">Interviewer Comments / Notes</label>
                    <textarea
                      value={interviewNotes}
                      onChange={(e) => setInterviewNotes(e.target.value)}
                      rows={3}
                      placeholder="Enter details such as interviewer name, questions checklist, or remarks from previous contact..."
                      className="w-full text-xs bg-slate-50 dark:bg-[#161618] border border-slate-200 dark:border-white/5 rounded-xl p-3 text-slate-900 dark:text-gray-200 focus:outline-none focus:ring-1 focus:ring-amber-500 resize-none font-sans placeholder-slate-400 dark:placeholder-gray-600 leading-relaxed"
                    />
                  </div>

                  {interviewStatus === 'scheduled' && (
                    <div className="p-2.5 rounded-xl bg-blue-500/5 border border-blue-500/10 text-xs text-blue-500 dark:text-blue-400 flex gap-2">
                      <Video className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                      <span>Saving with 'Scheduled' status will trigger educational email notifications to {schedulingRequest.email}.</span>
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-white/5">
                  <button
                    type="button"
                    onClick={() => setSchedulingRequest(null)}
                    className="px-4 py-2.5 text-xs bg-slate-100 dark:bg-white/5 text-slate-705 dark:text-gray-300 font-bold hover:bg-slate-200 dark:hover:bg-white/10 rounded-xl cursor-pointer transition active:scale-[0.98]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveInterview}
                    className="px-5 py-2.5 text-xs bg-amber-500 hover:bg-amber-600 text-amber-950 font-bold rounded-xl cursor-pointer transition shadow-md active:scale-[0.98]"
                  >
                    Save Schedule
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
    </div>
  );
}
