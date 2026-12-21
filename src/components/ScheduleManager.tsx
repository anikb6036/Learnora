/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { UserAccount, ClassSchedule, StudentBatch, Course, MasterCourse, ProgressRecord, PaymentMode, AdmissionExamConfig, CourseLevel } from '../types';
import { Calendar, Clock, MapPin, Users, Plus, CheckCircle, Ban, Filter, Search, User, Trash2, GraduationCap, Sparkles, Pencil, Download, BookOpen, GitBranch, GitCommit, X, Image as ImageIcon, Upload, Video, ExternalLink, Settings, CreditCard, Repeat, FileText, Award, ShieldCheck, Check, UserCheck, ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MODAL_BACKDROP_MOTION, MODAL_SPRING_MOTION } from '../utils/modalMotion';
import { authFetch } from '../utils/authFetch';
import GoogleSignInButton from './GoogleSignInButton';
import ClassNotesModal from './ClassNotesModal';
import AdmissionExamBuilderModal from './AdmissionExamBuilderModal';
import CoursePrerequisiteEditor from './CoursePrerequisiteEditor';
import { createMeetSpace, getMeetAccessToken, signInWithGoogleMeet, MeetAccessType } from '../googleMeet';
import { isCourseAssignedToInstructor, isScheduleDateOnOrAfterJoinedDate, isScheduleVisibleToInstructor } from '../utils/courseAccess';

interface ScheduleManagerProps {
  currentUser: UserAccount;
  schedules: ClassSchedule[];
  instructors: UserAccount[];
  students: UserAccount[];
  batches?: StudentBatch[];
  courses?: Course[];
  masterCourses?: MasterCourse[];
  progressRecords?: ProgressRecord[];
  onSaveClassAttendance?: (classId: string, records: { studentId: string; status: 'present' | 'absent' | 'excused' }[]) => void;
  onAddClass: (newClass: Omit<ClassSchedule, 'id' | 'enrolledStudentIds' | 'course'> & { course?: string }) => void;
  onUpdateStatus: (classId: string, status: 'scheduled' | 'completed' | 'cancelled') => void;
  onSelfEnroll: (classId: string) => void;
  onAddBatch?: (newBatch: Omit<StudentBatch, 'id' | 'createdDate'>) => void;
  onDeleteBatch?: (id: string) => void;
  onAddCourse?: (newCourse: Omit<Course, 'id' | 'createdDate'>) => void;
  onUpdateCourse?: (updatedCourse: Course) => void;
  onDeleteCourse?: (id: string) => void;
  onAddMasterCourse?: (newMaster: Omit<MasterCourse, 'id' | 'createdDate'>) => void;
  onUpdateMasterCourse?: (updatedMaster: MasterCourse) => void;
  onDeleteMasterCourse?: (id: string) => void;
  onUpdateClass?: (updatedClass: ClassSchedule) => void;
  onSaveClassNotes?: (updatedClass: ClassSchedule) => void;
  showAddForm?: boolean;
  setShowAddForm?: (val: boolean) => void;
  showBatchManager?: boolean;
  setShowBatchManager?: (val: boolean) => void;
  showCourseDashboard?: boolean;
  setShowCourseDashboard?: (val: boolean) => void;
  editingCourse?: Course | null;
  setEditingCourse?: (val: Course | null) => void;
  onJoinClassroom?: (cl: ClassSchedule) => void;
  onInspectGoogleMeet?: (target: string) => void;
}

const getSubjectIconObj = (subject?: string) => {
  const norm = (subject || '').trim().toLowerCase();
  if (norm.includes('physic')) {
    return { icon: Sparkles, color: 'text-purple-600 dark:text-purple-400', bg: 'bg-purple-500/10 dark:bg-purple-500/20' };
  } else if (norm.includes('math')) {
    return { icon: BookOpen, color: 'text-blue-600 dark:text-blue-400', bg: 'bg-blue-500/10 dark:bg-blue-500/20' };
  } else if (norm.includes('code') || norm.includes('coding') || norm.includes('program')) {
    return { icon: GraduationCap, color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-500/10 dark:bg-emerald-500/20' };
  } else if (norm.includes('logic')) {
    return { icon: Clock, color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-500/10 dark:bg-amber-500/20' };
  } else if (norm.includes('biolog')) {
    return { icon: Users, color: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-500/10 dark:bg-rose-500/20' };
  }
  return { icon: Calendar, color: 'text-slate-500 dark:text-slate-400', bg: 'bg-slate-500/10 dark:bg-slate-500/20' };
};

const PRESET_COURSE_IMAGES = [
  { name: 'Java Setup', url: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=600&auto=format&fit=crop&q=80' },
  { name: 'JS Setup', url: 'https://images.unsplash.com/photo-1542831371-29b0f74f9713?w=600&auto=format&fit=crop&q=80' },
  { name: 'AI/Python', url: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=600&auto=format&fit=crop&q=80' },
  { name: 'Testing/QA', url: 'https://images.unsplash.com/photo-1618401471353-b98aedd07871?w=600&auto=format&fit=crop&q=80' },
  { name: 'Design Studio', url: 'https://images.unsplash.com/photo-1561070791-26c113006238?w=600&auto=format&fit=crop&q=80' },
  { name: 'Cybersecurity', url: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?w=600&auto=format&fit=crop&q=80' }
];

const resizeAndProcessImage = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new window.Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        
        const max_size = 600;
        if (width > height) {
          if (width > max_size) {
            height *= max_size / width;
            width = max_size;
          }
        } else {
          if (height > max_size) {
            width *= max_size / height;
            height = max_size;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.7));
        } else {
          resolve(e.target?.result as string);
        }
      };
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
};

export default function ScheduleManager({
  currentUser,
  schedules,
  instructors,
  students,
  batches = [],
  courses = [],
  masterCourses = [],
  progressRecords = [],
  onSaveClassAttendance,
  onAddClass,
  onUpdateStatus,
  onSelfEnroll,
  onAddBatch,
  onDeleteBatch,
  onAddCourse,
  onUpdateCourse,
  onDeleteCourse,
  onAddMasterCourse,
  onUpdateMasterCourse,
  onDeleteMasterCourse,
  onUpdateClass,
  onSaveClassNotes,
  showAddForm: controlledShowAddForm,
  setShowAddForm: controlledSetShowAddForm,
  showBatchManager: controlledShowBatchManager,
  setShowBatchManager: controlledSetShowBatchManager,
  showCourseDashboard: controlledShowCourseDashboard,
  setShowCourseDashboard: controlledSetShowCourseDashboard,
  editingCourse: propsEditingCourse,
  setEditingCourse: propsSetEditingCourse,
  onJoinClassroom,
  onInspectGoogleMeet,
}: ScheduleManagerProps) {
  const isAdminOrSubAdmin = ['admin', 'sub-admin'].includes(currentUser.role);
  const visibleDashboardCourses = React.useMemo(
    () =>
      currentUser.role === 'instructor'
        ? courses.filter(c => isCourseAssignedToInstructor(c, currentUser.id))
        : courses,
    [courses, currentUser.role, currentUser.id]
  );
  const visibleDashboardMasters = React.useMemo(
    () =>
      currentUser.role === 'instructor'
        ? masterCourses.filter(m => isCourseAssignedToInstructor(m, currentUser.id))
        : masterCourses,
    [masterCourses, currentUser.role, currentUser.id]
  );

  const getInstructorNames = (ids?: string[], fallbackCreatorId?: string): string[] => {
    const resolvedIds = Array.isArray(ids)
      ? ids
      : fallbackCreatorId
        ? [fallbackCreatorId]
        : [];
    return resolvedIds
      .map(id => instructors.find(ins => ins.id === id)?.name)
      .filter(Boolean) as string[];
  };

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAttendanceClassId, setSelectedAttendanceClassId] = useState<string | null>(null);
  const [notesModalClass, setNotesModalClass] = useState<ClassSchedule | null>(null);
  const [localAttendance, setLocalAttendance] = useState<{ [studentId: string]: 'present' | 'absent' | 'excused' }>({});
  const [attendanceSearchQuery, setAttendanceSearchQuery] = useState('');

  React.useEffect(() => {
    if (selectedAttendanceClassId) {
      const cl = schedules.find(s => s.id === selectedAttendanceClassId);
      if (cl) {
        const initialMap: { [studentId: string]: 'present' | 'absent' | 'excused' } = {};
        const targetStudents = students.filter(u => {
          const isExplicitlyEnrolled = cl.enrolledStudentIds?.includes(u.id);
          const isMyCourse = cl.course && u.course && cl.course.toLowerCase() === u.course.toLowerCase();
          const isAllCourse = !cl.course || cl.course === 'All';
          const matchesCourse = isMyCourse || isAllCourse || isExplicitlyEnrolled;

          const isMyBatch = cl.batch && u.batch && cl.batch.toLowerCase() === u.batch.toLowerCase();
          const isAllBatch = !cl.batch || cl.batch === 'All';
          const matchesBatch = isMyBatch || isAllBatch || isExplicitlyEnrolled;

          return matchesCourse && matchesBatch;
        });

        targetStudents.forEach(st => {
          const existing = (progressRecords || []).find(r => r.studentId === st.id && r.classId === selectedAttendanceClassId);
          initialMap[st.id] = existing ? existing.attendanceStatus : 'absent';
        });
        setLocalAttendance(initialMap);
      }
    }
  }, [selectedAttendanceClassId, schedules, students, progressRecords]);

  const [subjectFilter, setSubjectFilter] = useState<'all' | string>('all');
  const [instructorFilter, setInstructorFilter] = useState<'all' | string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'cancelled'>('all');
  const [batchFilter, setBatchFilter] = useState<'all' | string>('all');
  const [courseFilter, setCourseFilter] = useState<'all' | string>('all');
  
  const [localShowAddForm, localSetShowAddForm] = useState(false);
  const [localShowBatchManager, localSetShowBatchManager] = useState(false);
  const [localShowCourseDashboard, localSetShowCourseDashboard] = useState(false);

  const showAddForm = controlledShowAddForm !== undefined ? controlledShowAddForm : localShowAddForm;
  const setShowAddForm = (val: boolean) => {
    if (controlledSetShowAddForm) controlledSetShowAddForm(val);
    else localSetShowAddForm(val);
  };

  const showBatchManager = controlledShowBatchManager !== undefined ? controlledShowBatchManager : localShowBatchManager;
  const setShowBatchManager = (val: boolean) => {
    if (controlledSetShowBatchManager) controlledSetShowBatchManager(val);
    else localSetShowBatchManager(val);
  };

  const showCourseDashboard = controlledShowCourseDashboard !== undefined ? controlledShowCourseDashboard : localShowCourseDashboard;
  const setShowCourseDashboard = (val: boolean) => {
    if (controlledSetShowCourseDashboard) controlledSetShowCourseDashboard(val);
    else localSetShowCourseDashboard(val);
  };

  // New Batch Form State
  const [newBatchName, setNewBatchName] = useState('');
  const [newBatchDesc, setNewBatchDesc] = useState('');

  // Course Management Form State
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseWeeks, setNewCourseWeeks] = useState('');
  const [newCourseDesc, setNewCourseDesc] = useState('');
  const [newCourseStatus, setNewCourseStatus] = useState<'ongoing' | 'upcoming' | 'completed'>('upcoming');
  const [newCoursePublishDate, setNewCoursePublishDate] = useState('2026-06-15');
  const [newCourseAdmissionLastDate, setNewCourseAdmissionLastDate] = useState('2026-06-14');
  const [newCourseBatchNumber, setNewCourseBatchNumber] = useState('');
  const [newCourseFee, setNewCourseFee] = useState('14999');
  const [newCoursePaymentMode, setNewCoursePaymentMode] = useState<PaymentMode>('one-shot');
  const [newCourseImageUrl, setNewCourseImageUrl] = useState('');
  const [newCourseTrialEnabled, setNewCourseTrialEnabled] = useState(false);
  const [newCourseTrialDays, setNewCourseTrialDays] = useState('7');
  const [newCourseRequiresExam, setNewCourseRequiresExam] = useState(true);
  const [newCourseAdmissionExam, setNewCourseAdmissionExam] = useState<AdmissionExamConfig | undefined>(undefined);
  const [newCourseLevel, setNewCourseLevel] = useState<CourseLevel>('beginner');
  const [newCoursePrereqCourses, setNewCoursePrereqCourses] = useState<string[]>([]);
  const [newCoursePrereqQual, setNewCoursePrereqQual] = useState('');
  const [newCoursePrereqNotes, setNewCoursePrereqNotes] = useState('');
  const [newCourseDurationUnit, setNewCourseDurationUnit] = useState<'months' | 'weeks'>('months');
  const [newCourseAssignedInstructorIds, setNewCourseAssignedInstructorIds] = useState<string[]>([]);
  const [roadmapDetails, setRoadmapDetails] = useState<{ month: number; title: string; description: string }[]>([]);
  const [selectedRoadmapMonth, setSelectedRoadmapMonth] = useState<number>(1);
  const [internalEditingCourse, setInternalEditingCourse] = useState<Course | null>(null);
  const editingCourse = propsEditingCourse !== undefined ? propsEditingCourse : internalEditingCourse;
  const setEditingCourse = propsSetEditingCourse !== undefined ? propsSetEditingCourse : setInternalEditingCourse;
  const [courseDashboardTab, setCourseDashboardTab] = useState<'all' | 'ongoing' | 'upcoming' | 'completed'>('all');
  const [expandedCourseRoadmapId, setExpandedCourseRoadmapId] = useState<string | null>(null);

  // Master Course registration form state
  const [newMasterName, setNewMasterName] = useState('');
  const [newMasterDuration, setNewMasterDuration] = useState('6');
  const [newMasterDurationUnit, setNewMasterDurationUnit] = useState<'months' | 'weeks'>('months');
  const [newMasterDesc, setNewMasterDesc] = useState('');
  const [newMasterFee, setNewMasterFee] = useState('14999');
  const [newMasterPaymentMode, setNewMasterPaymentMode] = useState<PaymentMode>('one-shot');
  const [newMasterTrialEnabled, setNewMasterTrialEnabled] = useState(false);
  const [newMasterTrialDays, setNewMasterTrialDays] = useState('7');
  const [newMasterRequiresExam, setNewMasterRequiresExam] = useState(true);
  const [newMasterAdmissionExam, setNewMasterAdmissionExam] = useState<AdmissionExamConfig | undefined>(undefined);
  const [newMasterLevel, setNewMasterLevel] = useState<CourseLevel>('beginner');
  const [newMasterPrereqCourses, setNewMasterPrereqCourses] = useState<string[]>([]);
  const [newMasterPrereqQual, setNewMasterPrereqQual] = useState('');
  const [newMasterPrereqNotes, setNewMasterPrereqNotes] = useState('');
  const [newMasterAssignedInstructorIds, setNewMasterAssignedInstructorIds] = useState<string[]>([]);
  const [masterRoadmap, setMasterRoadmap] = useState<{ month: number; title: string; description: string }[]>([]);
  const [selectedMasterRoadmapMonth, setSelectedMasterRoadmapMonth] = useState<number>(1);
  const [editingMasterCourse, setEditingMasterCourse] = useState<MasterCourse | null>(null);

  // Publish Batch form state
  const [selectedMasterId, setSelectedMasterId] = useState('');
  const [customBatchName, setCustomBatchName] = useState('');
  const [publishFee, setPublishFee] = useState('14999');
  const [publishPaymentMode, setPublishPaymentMode] = useState<PaymentMode>('one-shot');
  const [publishTrialEnabled, setPublishTrialEnabled] = useState(false);
  const [publishTrialDays, setPublishTrialDays] = useState('7');
  const [publishRequiresExam, setPublishRequiresExam] = useState(true);
  const [publishAdmissionExam, setPublishAdmissionExam] = useState<AdmissionExamConfig | undefined>(undefined);
  const [publishLevel, setPublishLevel] = useState<CourseLevel>('beginner');
  const [publishPrereqCourses, setPublishPrereqCourses] = useState<string[]>([]);
  const [publishPrereqQual, setPublishPrereqQual] = useState('');
  const [publishPrereqNotes, setPublishPrereqNotes] = useState('');
  const [publishAssignedInstructorIds, setPublishAssignedInstructorIds] = useState<string[]>([]);
  const [examBuilderTarget, setExamBuilderTarget] = useState<'master' | 'publish' | 'course' | null>(null);
  const [publishBatchDate, setPublishBatchDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 15);
    return d.toISOString().split('T')[0];
  });
  const [publishAdmissionLastDate, setPublishAdmissionLastDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 10);
    return d.toISOString().split('T')[0];
  });
  const [publishStatus, setPublishStatus] = useState<'ongoing' | 'upcoming' | 'completed'>('upcoming');
  const [publishImageUrl, setPublishImageUrl] = useState('');

  // Auto-sync cover image, payment mode, fee, trial days, admission exam, and instructor assignments from master curriculum when selected
  React.useEffect(() => {
    if (selectedMasterId) {
      const matched = masterCourses.find(m => m.id === selectedMasterId);
      if (matched && matched.imageUrl) {
        setPublishImageUrl(matched.imageUrl);
      } else {
        setPublishImageUrl('');
      }
      if (matched) {
        setPublishPaymentMode(matched.paymentMode || 'one-shot');
        if (matched.fee !== undefined) {
          setPublishFee(String(matched.fee));
        }
        if (matched.trialDays) {
          setPublishTrialEnabled(true);
          setPublishTrialDays(String(matched.trialDays));
        } else {
          setPublishTrialEnabled(false);
          setPublishTrialDays('7');
        }
        setPublishRequiresExam(matched.requiresAdmissionExam !== false);
        setPublishAdmissionExam(matched.admissionExam);
        setPublishLevel(matched.level || (/\badvanced\b/i.test(matched.name) ? 'advanced' : 'beginner'));
        setPublishPrereqCourses(matched.prerequisiteCourses || []);
        setPublishPrereqQual(matched.prerequisiteQualification || '');
        setPublishPrereqNotes(matched.prerequisiteNotes || '');
        if (currentUser.role === 'instructor') {
          setPublishAssignedInstructorIds([currentUser.id]);
        } else {
          setPublishAssignedInstructorIds(
            Array.isArray(matched.assignedInstructorIds)
              ? matched.assignedInstructorIds
              : matched.createdByInstructorId
                ? [matched.createdByInstructorId]
                : []
          );
        }
      }
    } else {
      setPublishImageUrl('');
      setPublishPaymentMode('one-shot');
      setPublishTrialEnabled(false);
      setPublishTrialDays('7');
      setPublishRequiresExam(true);
      setPublishAdmissionExam(undefined);
      setPublishLevel('beginner');
      setPublishPrereqCourses([]);
      setPublishPrereqQual('');
      setPublishPrereqNotes('');
      setPublishAssignedInstructorIds(currentUser.role === 'instructor' ? [currentUser.id] : []);
    }
  }, [selectedMasterId, masterCourses, currentUser.role, currentUser.id]);

  const [courseDashboardSubTab, setCourseDashboardSubTab] = useState<'publish' | 'master'>('publish');
  const [courseSearchQuery, setCourseSearchQuery] = useState('');
  const [courseInstructorFilter, setCourseInstructorFilter] = useState<string>('all');
  const [assignPopoverCourseId, setAssignPopoverCourseId] = useState<string | null>(null);
  const [assignPopoverMasterId, setAssignPopoverMasterId] = useState<string | null>(null);

  // Synchronize master roadmap milestones with the durationMonths (represented by newMasterDuration)
  React.useEffect(() => {
    const numMonths = parseInt(newMasterDuration);
    if (!isNaN(numMonths) && numMonths > 0 && numMonths <= 36) {
      if (selectedMasterRoadmapMonth > numMonths) {
        setSelectedMasterRoadmapMonth(1);
      }
      setMasterRoadmap(prev => {
        const updated = Array.from({ length: numMonths }, (_, idx) => {
          const monthNum = idx + 1;
          const existing = prev.find(p => p.month === monthNum);
          if (existing) return existing;
          
          const unitLabel = newMasterDurationUnit === 'weeks' ? 'Week' : 'Month';
          const unitLabelLower = newMasterDurationUnit === 'weeks' ? 'week' : 'month';
          
          let defaultTitle = `${unitLabel} ${monthNum} Milestone`;
          let defaultDesc = `Objectives and syllabus for ${unitLabelLower} ${monthNum}.`;
          
          if (newMasterName.trim()) {
            defaultTitle = `${unitLabel} ${monthNum}: Core ${newMasterName.trim()} Concepts`;
            defaultDesc = `Advanced modules and practical assignments regarding ${newMasterName.trim()} in ${unitLabelLower} ${monthNum}.`;
          }
          
          return {
            month: monthNum,
            title: defaultTitle,
            description: defaultDesc
          };
        });
        return updated;
      });
    } else {
      setMasterRoadmap([]);
      setSelectedMasterRoadmapMonth(1);
    }
  }, [newMasterDuration, newMasterName, selectedMasterRoadmapMonth, newMasterDurationUnit]);

  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiInfo, setAiInfo] = useState<string | null>(null);

  const handleAiGenerateCourse = async () => {
    const activeName = courseDashboardSubTab === 'master' ? newMasterName : newCourseName;
    const activeMonths = courseDashboardSubTab === 'master' ? newMasterDuration : newCourseWeeks;

    if (!activeName.trim()) {
      setAiError("Please enter a Course Name first.");
      return;
    }
    const months = parseInt(activeMonths);
    if (isNaN(months) || months < 1 || months > 36) {
      setAiError("Please specify a valid Duration (1-36 Months) first.");
      return;
    }

    setIsAiGenerating(true);
    setAiError(null);
    setAiInfo(null);

    try {
      const response = await authFetch("/api/generate-course-data", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          courseName: activeName,
          durationMonths: months,
        }),
      });

      const contentType = response.headers.get("content-type") || "";
      let data: any = null;

      if (contentType.includes("application/json")) {
        data = await response.json();
      } else {
        const textResponse = await response.text();
        console.error("Non-JSON API Response received:", textResponse);
        throw new Error("Server returned an unexpected non-JSON response.");
      }

      if (!response.ok) {
        throw new Error(data?.error || "Failed to generate AI data.");
      }
      
      const mappedRoadmap = Array.isArray(data.roadmap)
        ? data.roadmap
            .filter((item: any) => item && typeof item.month === "number")
            .map((item: any) => ({
              month: item.month,
              title: String(item.title || `Month ${item.month} Topic`),
              description: String(item.description || `Syllabus for Month ${item.month}`)
            }))
            .sort((a: any, b: any) => a.month - b.month)
        : [];

      if (courseDashboardSubTab === 'master') {
        if (data.description) setNewMasterDesc(data.description);
        setMasterRoadmap(mappedRoadmap);
        if (mappedRoadmap.length > 0) setSelectedMasterRoadmapMonth(mappedRoadmap[0].month);
        setAiInfo("Syllabus details generated successfully for Master Course!");
      } else {
        if (data.description) setNewCourseDesc(data.description);
        setRoadmapDetails(mappedRoadmap);
        if (mappedRoadmap.length > 0) setSelectedRoadmapMonth(mappedRoadmap[0].month);
        setAiInfo("Syllabus details generated successfully for Published Batch!");
      }
    } catch (err: any) {
      console.error("AI Generation Error:", err);
      setAiError(err.message || "An unexpected error occurred while generating course details.");
    } finally {
      setIsAiGenerating(false);
    }
  };

  // Synchronize roadmap milestones with the durationMonths (represented by newCourseWeeks)
  React.useEffect(() => {
    const numMonths = parseInt(newCourseWeeks);
    if (!isNaN(numMonths) && numMonths > 0 && numMonths <= 36) {
      if (selectedRoadmapMonth > numMonths) {
        setSelectedRoadmapMonth(1);
      }
      setRoadmapDetails(prev => {
        const updated = Array.from({ length: numMonths }, (_, idx) => {
          const monthNum = idx + 1;
          const existing = prev.find(p => p.month === monthNum);
          if (existing) return existing;
          
          const unitLabel = newCourseDurationUnit === 'weeks' ? 'Week' : 'Month';
          const unitLabelLower = newCourseDurationUnit === 'weeks' ? 'week' : 'month';
          
          let defaultTitle = `${unitLabel} ${monthNum} Milestone`;
          let defaultDesc = `Objectives and syllabus for ${unitLabelLower} ${monthNum}.`;
          
          if (newCourseName.trim()) {
            defaultTitle = `${unitLabel} ${monthNum}: Core ${newCourseName.trim()} Concepts`;
            defaultDesc = `Advanced modules and practical assignments regarding ${newCourseName.trim()} in ${unitLabelLower} ${monthNum}.`;
          }
          
          return {
            month: monthNum,
            title: defaultTitle,
            description: defaultDesc
          };
        });
        return updated;
      });
    } else {
      setRoadmapDetails([]);
      setSelectedRoadmapMonth(1);
    }
  }, [newCourseWeeks, newCourseName, selectedRoadmapMonth, newCourseDurationUnit]);

  // New Class Form State
  const [editingSchedule, setEditingSchedule] = useState<ClassSchedule | null>(null);
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('General');
  const [instructorId, setInstructorId] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [time, setTime] = useState('14:00');
  const [duration, setDuration] = useState('90');
  const [maxStudents, setMaxStudents] = useState('10');
  const [location, setLocation] = useState('');
  const [classBatch, setClassBatch] = useState('All');
  const [classCourse, setClassCourse] = useState('All');
  const [meetingType, setMeetingType] = useState<'own_classroom' | 'google_meet' | 'external_link'>('own_classroom');
  const [meetingLink, setMeetingLink] = useState('');
  const [meetSpaceName, setMeetSpaceName] = useState('');
  const [meetCode, setMeetCode] = useState('');
  const [meetAccessType, setMeetAccessType] = useState<MeetAccessType>('OPEN');
  const [isGeneratingMeet, setIsGeneratingMeet] = useState(false);
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);
  const [meetGenError, setMeetGenError] = useState<string | null>(null);
  const [hasMeetToken, setHasMeetToken] = useState<boolean>(() => Boolean(getMeetAccessToken()));

  const uniqueActiveCourseNames = Array.from(
    new Set(visibleDashboardCourses.filter(c => c.status !== 'completed').map(c => c.name))
  );

  const availableBatchesForSelectedCourse = classCourse === 'All'
    ? ['All']
    : [
        'All',
        ...Array.from(
          new Set(
            visibleDashboardCourses
              .filter(c => c.name === classCourse)
              .map(c => c.batchNumber)
              .filter(Boolean) as string[]
          )
        )
      ];

  // Pre-select instructor and assigned course if current logged in user has the role 'instructor'
  React.useEffect(() => {
    if (currentUser && currentUser.role === 'instructor') {
      const match = instructors.find(i => i.id === currentUser.id || i.email === currentUser.email);
      if (match) {
        setInstructorId(match.id);
      } else if (currentUser.id) {
        setInstructorId(currentUser.id);
      }
      if (!editingSchedule && (!classCourse || classCourse === 'All')) {
        if (uniqueActiveCourseNames.length > 0) {
          setClassCourse(uniqueActiveCourseNames[0]);
        } else {
          setClassCourse('');
        }
      }
    }
  }, [currentUser, instructors, editingSchedule, classCourse, uniqueActiveCourseNames]);

  // State for internal delete confirmation
  const [courseToDelete, setCourseToDelete] = useState<Course | null>(null);
  const [batchToDelete, setBatchToDelete] = useState<StudentBatch | null>(null);
  const [masterToDelete, setMasterToDelete] = useState<MasterCourse | null>(null);

  const startEditSchedule = (sch: ClassSchedule) => {
    setEditingSchedule(sch);
    setTitle(sch.title);
    setSubject(sch.subject || 'General');
    setInstructorId(sch.instructorId);
    setDate(sch.date);
    setTime(sch.time);
    setDuration(String(sch.duration));
    setMaxStudents(String(sch.maxStudents));
    setLocation(sch.location);
    setClassBatch(sch.batch || 'All');
    setClassCourse(sch.course || 'All');
    setMeetingType(sch.meetingType || 'own_classroom');
    setMeetingLink(sch.meetingLink || '');
    setMeetSpaceName(sch.meetSpaceName || '');
    setMeetCode(sch.meetCode || '');
    setMeetGenError(null);
    setHasMeetToken(Boolean(getMeetAccessToken()));
    setShowAddForm(true);
  };

  const cancelEditSchedule = () => {
    setEditingSchedule(null);
    setTitle('');
    setSubject('General');
    if (currentUser && currentUser.role === 'instructor') {
      const match = instructors.find(i => i.id === currentUser.id || i.email === currentUser.email);
      setInstructorId(match ? match.id : (currentUser.id || ''));
    } else {
      setInstructorId('');
    }
    setDate(new Date().toISOString().split('T')[0]);
    setDuration('90');
    setMaxStudents('10');
    setLocation('');
    setClassBatch('All');
    setClassCourse(
      currentUser?.role === 'instructor'
        ? (uniqueActiveCourseNames[0] || '')
        : 'All'
    );
    setMeetingType('own_classroom');
    setMeetingLink('');
    setMeetSpaceName('');
    setMeetCode('');
    setMeetGenError(null);
    setShowAddForm(false);
  };

  const handleConnectGoogleForSchedule = async () => {
    setIsConnectingGoogle(true);
    setMeetGenError(null);
    try {
      await signInWithGoogleMeet();
      setHasMeetToken(true);
    } catch (err: any) {
      setMeetGenError(err?.message || 'Google sign-in failed.');
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const handleGenerateMeetLink = async () => {
    let token = getMeetAccessToken();
    if (!token) {
      setIsConnectingGoogle(true);
      setMeetGenError(null);
      try {
        const res = await signInWithGoogleMeet();
        token = res.accessToken;
        setHasMeetToken(true);
      } catch (err: any) {
        setMeetGenError(err?.message || 'Please sign in with Google first.');
        setIsConnectingGoogle(false);
        return;
      } finally {
        setIsConnectingGoogle(false);
      }
    }

    setIsGeneratingMeet(true);
    setMeetGenError(null);
    try {
      const space = await createMeetSpace(token, { accessType: meetAccessType });
      setMeetingLink(space.meetingUri);
      setMeetSpaceName(space.name);
      setMeetCode(space.meetingCode);
      setLocation(`Google Meet (${space.meetingCode})`);
    } catch (err: any) {
      if (err?.status === 401) {
        setHasMeetToken(false);
      }
      setMeetGenError(err?.message || 'Failed to generate Google Meet space.');
    } finally {
      setIsGeneratingMeet(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalLocation =
      meetingType === 'own_classroom'
        ? 'Integrated Classroom'
        : meetingType === 'google_meet'
        ? (location || (meetCode ? `Google Meet (${meetCode})` : meetingLink))
        : (location || meetingLink);
    if (!title || !instructorId || !finalLocation) return;
    if (currentUser?.role === 'instructor' && (!classCourse || classCourse === 'All')) return;

    const chosenInstructor = instructors.find(i => i.id === instructorId);
    if (!chosenInstructor) return;

    if (editingSchedule) {
      if (onUpdateClass) {
        onUpdateClass({
          ...editingSchedule,
          title,
          subject,
          instructorId,
          instructorName: chosenInstructor.name,
          date,
          time,
          duration: parseInt(duration) || 60,
          maxStudents: parseInt(maxStudents) || 10,
          location: finalLocation,
          batch: classBatch,
          course: classCourse,
          meetingType,
          meetingLink: meetingType === 'own_classroom' ? '' : meetingLink,
          meetSpaceName: meetingType === 'google_meet' ? meetSpaceName : '',
          meetCode: meetingType === 'google_meet' ? meetCode : '',
        });
      }
      setEditingSchedule(null);
    } else {
      onAddClass({
        title,
        subject,
        instructorId,
        instructorName: chosenInstructor.name,
        date,
        time,
        duration: parseInt(duration) || 60,
        maxStudents: parseInt(maxStudents) || 10,
        location: finalLocation,
        status: 'scheduled',
        batch: classBatch,
        course: classCourse,
        meetingType,
        meetingLink: meetingType === 'own_classroom' ? '' : meetingLink,
        meetSpaceName: meetingType === 'google_meet' ? meetSpaceName : '',
        meetCode: meetingType === 'google_meet' ? meetCode : '',
      });
    }

    // Reset Form
    setTitle('');
    if (currentUser && currentUser.role === 'instructor') {
      const match = instructors.find(i => i.id === currentUser.id || i.email === currentUser.email);
      setInstructorId(match ? match.id : (currentUser.id || ''));
    } else {
      setInstructorId('');
    }
    setDate(new Date().toISOString().split('T')[0]);
    setDuration('90');
    setMaxStudents('10');
    setLocation('');
    setClassBatch('All');
    setClassCourse(
      currentUser?.role === 'instructor'
        ? (uniqueActiveCourseNames[0] || '')
        : 'All'
    );
    setMeetingType('own_classroom');
    setMeetingLink('');
    setMeetSpaceName('');
    setMeetCode('');
    setMeetGenError(null);
    setShowAddForm(false);
  };

  const handleBatchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBatchName.trim()) return;
    if (onAddBatch) {
      onAddBatch({
        name: newBatchName.trim(),
        description: newBatchDesc.trim() || undefined
      });
    }
    setNewBatchName('');
    setNewBatchDesc('');
  };

  const handleCourseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseName.trim()) return;
    
    const parsedDurationMonths = parseInt(newCourseWeeks) || undefined;
    const finalFee = parseInt(newCourseFee) || 14999;
    const finalTrialDays = newCourseTrialEnabled ? parseInt(newCourseTrialDays) || 7 : undefined;
    
    const finalBatchNumber = newCourseBatchNumber.trim() || `stb_00${courses.length + 1}`;
    const generatedCode = finalBatchNumber.toUpperCase();
    if (editingCourse) {
      if (onUpdateCourse) {
        onUpdateCourse({
          ...editingCourse,
          name: newCourseName.trim(),
          code: generatedCode,
          batchNumber: finalBatchNumber,
          durationWeeks: newCourseWeeks.trim() || undefined,
          description: newCourseDesc.trim() || undefined,
          status: newCourseStatus,
          publishDate: newCoursePublishDate,
          admissionLastDate: newCourseAdmissionLastDate,
          durationMonths: parsedDurationMonths,
          durationUnit: newCourseDurationUnit,
          roadmap: roadmapDetails,
          fee: finalFee,
          paymentMode: newCoursePaymentMode,
          imageUrl: newCourseImageUrl || undefined,
          trialDays: finalTrialDays,
          requiresAdmissionExam: newCourseRequiresExam,
          admissionExam: newCourseRequiresExam ? newCourseAdmissionExam : undefined,
          level: newCourseLevel,
          prerequisiteCourses: newCoursePrereqCourses.length > 0 ? newCoursePrereqCourses : undefined,
          prerequisiteQualification: newCoursePrereqQual || undefined,
          prerequisiteNotes: newCoursePrereqNotes.trim() || undefined,
          assignedInstructorIds: isAdminOrSubAdmin
            ? newCourseAssignedInstructorIds
            : editingCourse.assignedInstructorIds
        });
      }
      setEditingCourse(null);
    } else {
      if (onAddCourse) {
        onAddCourse({
          name: newCourseName.trim(),
          code: generatedCode,
          batchNumber: finalBatchNumber,
          durationWeeks: newCourseWeeks.trim() || undefined,
          description: newCourseDesc.trim() || undefined,
          status: 'upcoming',
          publishDate: newCoursePublishDate,
          admissionLastDate: newCourseAdmissionLastDate,
          durationMonths: parsedDurationMonths,
          durationUnit: newCourseDurationUnit,
          roadmap: roadmapDetails,
          fee: finalFee,
          paymentMode: newCoursePaymentMode,
          imageUrl: newCourseImageUrl || undefined,
          trialDays: finalTrialDays,
          requiresAdmissionExam: newCourseRequiresExam,
          admissionExam: newCourseRequiresExam ? newCourseAdmissionExam : undefined,
          level: newCourseLevel,
          prerequisiteCourses: newCoursePrereqCourses.length > 0 ? newCoursePrereqCourses : undefined,
          prerequisiteQualification: newCoursePrereqQual || undefined,
          prerequisiteNotes: newCoursePrereqNotes.trim() || undefined,
          assignedInstructorIds: currentUser.role === 'instructor' ? [currentUser.id] : newCourseAssignedInstructorIds,
          createdByInstructorId: currentUser.role === 'instructor' ? currentUser.id : undefined
        });
      }
    }
    setNewCourseName('');
    setNewCourseBatchNumber('');
    setNewCourseWeeks('');
    setNewCourseDesc('');
    setNewCourseFee('14999');
    setNewCoursePaymentMode('one-shot');
    setNewCourseStatus('upcoming');
    setNewCoursePublishDate('2026-06-15');
    setNewCourseAdmissionLastDate('2026-06-14');
    setNewCourseTrialEnabled(false);
    setNewCourseTrialDays('7');
    setNewCourseRequiresExam(true);
    setNewCourseAdmissionExam(undefined);
    setNewCourseLevel('beginner');
    setNewCoursePrereqCourses([]);
    setNewCoursePrereqQual('');
    setNewCoursePrereqNotes('');
    setNewCourseDurationUnit('months');
    setNewCourseAssignedInstructorIds([]);
    setRoadmapDetails([]);
    setNewCourseImageUrl('');
  };

  const startEditCourse = (course: Course) => {
    setEditingCourse(course);
    setNewCourseName(course.name);
    setNewCourseBatchNumber(course.batchNumber || '');
    setNewCourseWeeks(course.durationWeeks || (course.durationMonths ? String(course.durationMonths) : ''));
    setNewCourseDesc(course.description || '');
    setNewCourseStatus(course.status || 'upcoming');
    setNewCoursePublishDate(course.publishDate || course.createdDate || '2026-06-15');
    setNewCourseAdmissionLastDate(course.admissionLastDate || '2026-06-14');
    setNewCourseDurationUnit(course.durationUnit || 'months');
    setNewCourseAssignedInstructorIds(
      Array.isArray(course.assignedInstructorIds)
        ? course.assignedInstructorIds
        : course.createdByInstructorId
          ? [course.createdByInstructorId]
          : []
    );
    setRoadmapDetails(course.roadmap || []);
    setNewCourseFee(course.fee ? String(course.fee) : '14999');
    setNewCoursePaymentMode(course.paymentMode || 'one-shot');
    setNewCourseImageUrl(course.imageUrl || '');
    setNewCourseTrialEnabled(!!course.trialDays);
    setNewCourseTrialDays(course.trialDays ? String(course.trialDays) : '7');
    setNewCourseRequiresExam(course.requiresAdmissionExam !== false);
    setNewCourseAdmissionExam(course.admissionExam);
    setNewCourseLevel(course.level || (/\badvanced\b/i.test(course.name) ? 'advanced' : 'beginner'));
    setNewCoursePrereqCourses(course.prerequisiteCourses || []);
    setNewCoursePrereqQual(course.prerequisiteQualification || '');
    setNewCoursePrereqNotes(course.prerequisiteNotes || '');
  };

  React.useEffect(() => {
    if (propsEditingCourse) {
      startEditCourse(propsEditingCourse);
    }
  }, [propsEditingCourse]);

  const cancelEditCourse = () => {
    setEditingCourse(null);
    setNewCourseName('');
    setNewCourseBatchNumber('');
    setNewCourseWeeks('');
    setNewCourseDesc('');
    setNewCourseFee('14999');
    setNewCoursePaymentMode('one-shot');
    setNewCourseStatus('upcoming');
    setNewCoursePublishDate('2026-06-15');
    setNewCourseAdmissionLastDate('2026-06-14');
    setNewCourseTrialEnabled(false);
    setNewCourseTrialDays('7');
    setNewCourseRequiresExam(true);
    setNewCourseAdmissionExam(undefined);
    setNewCourseLevel('beginner');
    setNewCoursePrereqCourses([]);
    setNewCoursePrereqQual('');
    setNewCoursePrereqNotes('');
    setNewCourseDurationUnit('months');
    setNewCourseAssignedInstructorIds([]);
    setRoadmapDetails([]);
    setNewCourseImageUrl('');
    setAiError(null);
    setAiInfo(null);
    setSelectedRoadmapMonth(1);
  };

  const handleMasterCourseFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMasterName.trim()) return;

    const finalMasterFee = parseInt(newMasterFee) || 14999;
    const finalTrialDays = newMasterTrialEnabled ? parseInt(newMasterTrialDays) || 7 : undefined;

    if (editingMasterCourse) {
      if (onUpdateMasterCourse) {
        onUpdateMasterCourse({
          ...editingMasterCourse,
          name: newMasterName.trim(),
          durationMonths: parseInt(newMasterDuration) || undefined,
          durationUnit: newMasterDurationUnit,
          description: newMasterDesc.trim() || undefined,
          roadmap: masterRoadmap,
          fee: finalMasterFee,
          paymentMode: newMasterPaymentMode,
          trialDays: finalTrialDays,
          requiresAdmissionExam: newMasterRequiresExam,
          admissionExam: newMasterRequiresExam ? newMasterAdmissionExam : undefined,
          level: newMasterLevel,
          prerequisiteCourses: newMasterPrereqCourses.length > 0 ? newMasterPrereqCourses : undefined,
          prerequisiteQualification: newMasterPrereqQual || undefined,
          prerequisiteNotes: newMasterPrereqNotes.trim() || undefined,
          assignedInstructorIds: isAdminOrSubAdmin
            ? newMasterAssignedInstructorIds
            : editingMasterCourse.assignedInstructorIds
        });
      }
      setEditingMasterCourse(null);
    } else {
      if (onAddMasterCourse) {
        onAddMasterCourse({
          name: newMasterName.trim(),
          durationMonths: parseInt(newMasterDuration) || undefined,
          durationUnit: newMasterDurationUnit,
          description: newMasterDesc.trim() || undefined,
          roadmap: masterRoadmap,
          fee: finalMasterFee,
          paymentMode: newMasterPaymentMode,
          trialDays: finalTrialDays,
          requiresAdmissionExam: newMasterRequiresExam,
          admissionExam: newMasterRequiresExam ? newMasterAdmissionExam : undefined,
          level: newMasterLevel,
          prerequisiteCourses: newMasterPrereqCourses.length > 0 ? newMasterPrereqCourses : undefined,
          prerequisiteQualification: newMasterPrereqQual || undefined,
          prerequisiteNotes: newMasterPrereqNotes.trim() || undefined,
          assignedInstructorIds: currentUser.role === 'instructor' ? [currentUser.id] : newMasterAssignedInstructorIds,
          createdByInstructorId: currentUser.role === 'instructor' ? currentUser.id : undefined
        });
      }
    }

    setNewMasterName('');
    setNewMasterDuration('6');
    setNewMasterDurationUnit('months');
    setNewMasterDesc('');
    setNewMasterFee('14999');
    setNewMasterPaymentMode('one-shot');
    setNewMasterTrialEnabled(false);
    setNewMasterTrialDays('7');
    setNewMasterRequiresExam(true);
    setNewMasterAdmissionExam(undefined);
    setNewMasterLevel('beginner');
    setNewMasterPrereqCourses([]);
    setNewMasterPrereqQual('');
    setNewMasterPrereqNotes('');
    setNewMasterAssignedInstructorIds([]);
    setMasterRoadmap([]);
    setAiInfo("Master course registered successfully!");
  };

  const startEditMasterCourse = (master: MasterCourse) => {
    setEditingMasterCourse(master);
    setNewMasterName(master.name);
    setNewMasterDuration(String(master.durationMonths || '6'));
    setNewMasterDurationUnit(master.durationUnit || 'months');
    setNewMasterDesc(master.description || '');
    setMasterRoadmap(master.roadmap || []);
    setNewMasterFee(master.fee ? String(master.fee) : '14999');
    setNewMasterPaymentMode(master.paymentMode || 'one-shot');
    setNewMasterTrialEnabled(!!master.trialDays);
    setNewMasterTrialDays(master.trialDays ? String(master.trialDays) : '7');
    setNewMasterRequiresExam(master.requiresAdmissionExam !== false);
    setNewMasterAdmissionExam(master.admissionExam);
    setNewMasterLevel(master.level || (/\badvanced\b/i.test(master.name) ? 'advanced' : 'beginner'));
    setNewMasterPrereqCourses(master.prerequisiteCourses || []);
    setNewMasterPrereqQual(master.prerequisiteQualification || '');
    setNewMasterPrereqNotes(master.prerequisiteNotes || '');
    setNewMasterAssignedInstructorIds(
      Array.isArray(master.assignedInstructorIds)
        ? master.assignedInstructorIds
        : master.createdByInstructorId
          ? [master.createdByInstructorId]
          : []
    );
    setCourseDashboardSubTab('master');
  };

  const cancelEditMasterCourse = () => {
    setEditingMasterCourse(null);
    setNewMasterName('');
    setNewMasterDuration('6');
    setNewMasterDurationUnit('months');
    setNewMasterDesc('');
    setNewMasterFee('14999');
    setNewMasterPaymentMode('one-shot');
    setNewMasterTrialEnabled(false);
    setNewMasterTrialDays('7');
    setNewMasterRequiresExam(true);
    setNewMasterAdmissionExam(undefined);
    setNewMasterLevel('beginner');
    setNewMasterPrereqCourses([]);
    setNewMasterPrereqQual('');
    setNewMasterPrereqNotes('');
    setNewMasterAssignedInstructorIds([]);
    setMasterRoadmap([]);
  };

  const handlePublishBatchFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMasterId) return;

    const matchedMaster = visibleDashboardMasters.find(m => m.id === selectedMasterId) || masterCourses.find(m => m.id === selectedMasterId);
    if (!matchedMaster) return;

    const parsedPublishFee = Number(publishFee);
    const finalPublishFee = Number.isFinite(parsedPublishFee) && parsedPublishFee >= 0
      ? parsedPublishFee
      : (matchedMaster.fee || 14999);
    const finalTrialDays = publishTrialEnabled ? parseInt(publishTrialDays) || 7 : undefined;
    const writtenBatch = customBatchName.trim() || `stb_00${courses.length + 1}`;
    
    // Create an elegant custom course code from course initials and batch number
    const initials = matchedMaster.name.split(' ').map(w => w[0]).join('').toUpperCase();
    const generatedCode = `${initials}-${writtenBatch.toUpperCase()}`;

    if (onAddCourse) {
      onAddCourse({
        name: matchedMaster.name,
        code: generatedCode,
        batchNumber: writtenBatch,
        durationWeeks: matchedMaster.durationMonths
          ? (matchedMaster.durationUnit === 'weeks'
              ? String(matchedMaster.durationMonths)
              : String(matchedMaster.durationMonths * 4))
          : undefined,
        durationMonths: matchedMaster.durationMonths,
        durationUnit: matchedMaster.durationUnit,
        description: matchedMaster.description,
        status: publishStatus,
        publishDate: publishBatchDate,
        admissionLastDate: publishAdmissionLastDate,
        roadmap: matchedMaster.roadmap,
        fee: finalPublishFee,
        paymentMode: publishPaymentMode,
        imageUrl: publishImageUrl || matchedMaster.imageUrl,
        trialDays: finalTrialDays,
        requiresAdmissionExam: publishRequiresExam,
        admissionExam: publishRequiresExam ? publishAdmissionExam : undefined,
        level: publishLevel,
        prerequisiteCourses: publishPrereqCourses.length > 0 ? publishPrereqCourses : undefined,
        prerequisiteQualification: publishPrereqQual || undefined,
        prerequisiteNotes: publishPrereqNotes.trim() || undefined,
        assignedInstructorIds: currentUser.role === 'instructor' ? [currentUser.id] : publishAssignedInstructorIds,
        createdByInstructorId: currentUser.role === 'instructor' ? currentUser.id : undefined
      });
    }

    setSelectedMasterId('');
    setCustomBatchName('');
    setPublishStatus('upcoming');
    setPublishFee('14999');
    setPublishPaymentMode('one-shot');
    setPublishTrialEnabled(false);
    setPublishTrialDays('7');
    setPublishRequiresExam(true);
    setPublishAdmissionExam(undefined);
    setPublishLevel('beginner');
    setPublishPrereqCourses([]);
    setPublishPrereqQual('');
    setPublishPrereqNotes('');
    setPublishAssignedInstructorIds(currentUser.role === 'instructor' ? [currentUser.id] : []);
    setPublishImageUrl('');
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + 10);
    setPublishAdmissionLastDate(futureDate.toISOString().split('T')[0]);
    const formattedFee = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(finalPublishFee);
    setAiInfo(`Successfully published batch "${writtenBatch}" for course "${matchedMaster.name}" (${publishPaymentMode === 'monthly' ? `${formattedFee}/month — Monthly Payout` : `${formattedFee} — One-Shot Payment`})!`);
  };

  const filteredSchedules = schedules.filter(cl => {
    const matchesSearch = cl.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          cl.subject.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesSubject = subjectFilter === 'all' || cl.subject === subjectFilter;
    const matchesInstructor = instructorFilter === 'all' || cl.instructorId === instructorFilter;
    
    // Auto-compute isTimeOver for this class
    const classStart = new Date(`${cl.date}T${cl.time}`);
    const now = new Date();
    const timeDiffMinutes = (classStart.getTime() - now.getTime()) / (1000 * 60);
    const isTimeOver = -timeDiffMinutes > Number(cl.duration);

    let matchesStatus = false;
    if (statusFilter === 'all') {
      matchesStatus = true;
    } else if (statusFilter === 'completed') {
      // In "Completed Classes", show explicitly completed classes or classes with scheduled status whose time IS over
      matchesStatus = cl.status === 'completed' || (cl.status === 'scheduled' && isTimeOver);
    } else {
      matchesStatus = cl.status === statusFilter;
    }

    // Role specific display constraints: show only own classes conducted on or after joined date
    if (currentUser.role === 'student') {
      if (!isScheduleDateOnOrAfterJoinedDate(cl.date, currentUser.joinedDate)) {
        return false;
      }
      const isExplicitlyEnrolled = cl.enrolledStudentIds.includes(currentUser.id);
      const attendedPresent = progressRecords.some(
        r => r.classId === cl.id && r.studentId === currentUser.id && r.attendanceStatus === 'present'
      );
      const isMyCourse = Boolean(
        cl.course &&
        currentUser.course &&
        cl.course.trim().toLowerCase() === currentUser.course.trim().toLowerCase()
      );
      const isMyBatch =
        !cl.batch ||
        cl.batch === 'All' ||
        !currentUser.batch ||
        cl.batch.trim().toLowerCase() === currentUser.batch.trim().toLowerCase();
      const isAllCourse = !cl.course || cl.course === 'All';
      const isUpcomingSession = cl.status === 'scheduled' && !isTimeOver;

      if (isUpcomingSession) {
        if (!isExplicitlyEnrolled && !(isMyCourse && isMyBatch) && !isAllCourse) {
          return false;
        }
      } else if (!isExplicitlyEnrolled && !attendedPresent) {
        return false;
      }
    } else if (currentUser.role === 'instructor') {
      if (!isScheduleVisibleToInstructor(cl, currentUser)) {
        return false;
      }
    }

    const matchesCourseFilter = courseFilter === 'all' || cl.course === courseFilter;
    const matchesBatchFilter = batchFilter === 'all' || cl.batch === batchFilter;

    // Do not show sessions / timetables for courses that are completed
    if (cl.course && cl.course !== 'All') {
      const parentCourse = courses.find(c => c.name === cl.course || c.code === cl.course);
      if (parentCourse && parentCourse.status === 'completed') {
        return false;
      }
    }

    return matchesSearch && matchesSubject && matchesInstructor && matchesStatus && matchesCourseFilter && matchesBatchFilter;
  });

  const isEnrolled = (cl: ClassSchedule) => {
    return cl.enrolledStudentIds.includes(currentUser.id);
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Edit Course/Batch Modal */}
      <AnimatePresence>
        {editingCourse && (
          <motion.div
            key="schedule-edit-course-modal"
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
          >
            <motion.div
              {...MODAL_SPRING_MOTION}
              className="w-full max-w-xl bg-white dark:bg-[#09090B] border border-zinc-200 dark:border-white/10 rounded-lg shadow-xl overflow-hidden max-h-[90vh] overflow-y-auto font-sans"
            >
              <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 border-b border-zinc-150 dark:border-white/10 bg-slate-50 dark:bg-zinc-950">
                <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-150 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-amber-500" />
                  <span>Configure Course: {editingCourse.name}</span>
                </h3>
                <button
                  type="button"
                  onClick={cancelEditCourse}
                  className="p-1.5 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/5 rounded-md cursor-pointer transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCourseSubmit} className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5 col-span-2">
                    <label className="text-xs font-bold text-slate-500 dark:text-zinc-400">Course Instance Name</label>
                    <input
                      type="text"
                      required
                      value={newCourseName}
                      onChange={e => setNewCourseName(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#050507] text-slate-855 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30"
                    />
                  </div>

                  <div className="space-y-1.5 col-span-1">
                    <label className="text-xs font-bold text-slate-500 dark:text-zinc-400">Batch Number</label>
                    <input
                      type="text"
                      required
                      value={newCourseBatchNumber}
                      onChange={e => setNewCourseBatchNumber(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#050507] text-slate-855 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30 font-mono"
                    />
                  </div>

                  <div className="space-y-1.5 col-span-1">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                        Duration ({newCourseDurationUnit === 'weeks' ? 'Weeks' : 'Months'})
                      </label>
                      <div className="inline-flex rounded-md bg-slate-100 dark:bg-[#0f0f11] p-0.5 text-[10px]">
                        <button
                          type="button"
                          onClick={() => setNewCourseDurationUnit('months')}
                          className={`px-1.5 py-0.5 rounded-md font-semibold transition-all ${
                            newCourseDurationUnit === 'months'
                              ? 'bg-white dark:bg-[#1c1c1f] text-amber-600 dark:text-amber-400 shadow-sm'
                              : 'text-slate-500 hover:text-slate-700'
                          }`}
                        >
                          Months
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewCourseDurationUnit('weeks')}
                          className={`px-1.5 py-0.5 rounded-md font-semibold transition-all ${
                            newCourseDurationUnit === 'weeks'
                              ? 'bg-white dark:bg-[#1c1c1f] text-amber-600 dark:text-amber-400 shadow-sm'
                              : 'text-slate-500 hover:text-slate-700'
                          }`}
                        >
                          Weeks
                        </button>
                      </div>
                    </div>
                    <input
                      type="number"
                      required
                      min="1"
                      value={newCourseWeeks}
                      onChange={e => setNewCourseWeeks(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#050507] text-slate-855 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30 font-mono"
                    />
                  </div>

                  <div className="space-y-2 col-span-2">
                    <label className="text-xs font-bold text-slate-500 dark:text-zinc-400 block">Payment Mode</label>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setNewCoursePaymentMode('one-shot')}
                        className={`p-2.5 rounded-lg border text-left transition cursor-pointer ${
                          newCoursePaymentMode === 'one-shot'
                            ? 'border-amber-500 bg-amber-500/10 text-slate-900 dark:text-white ring-1 ring-amber-500/30'
                            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#050507] text-slate-600 dark:text-zinc-400 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <CreditCard className={`w-3.5 h-3.5 ${newCoursePaymentMode === 'one-shot' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`} />
                          <span>One-Shot Payment</span>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">Single-time payment for full course access</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewCoursePaymentMode('monthly')}
                        className={`p-2.5 rounded-lg border text-left transition cursor-pointer ${
                          newCoursePaymentMode === 'monthly'
                            ? 'border-emerald-500 bg-emerald-500/10 text-slate-900 dark:text-white ring-1 ring-emerald-500/30'
                            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#050507] text-slate-600 dark:text-zinc-400 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold">
                          <Repeat className={`w-3.5 h-3.5 ${newCoursePaymentMode === 'monthly' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`} />
                          <span>Monthly Payout</span>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">Monthly subscription; panel locks every month until paid</p>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5 col-span-1">
                    <label className="text-xs font-bold text-slate-500 dark:text-zinc-400">
                      {newCoursePaymentMode === 'monthly' ? 'Monthly Payout Fee (INR / Month)' : 'Tuition Fee (INR)'}
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={newCourseFee}
                      onChange={e => setNewCourseFee(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#050507] text-emerald-600 dark:text-emerald-400 font-bold focus:outline-none focus:ring-1 focus:ring-amber-500/30"
                    />
                  </div>

                  <div className="space-y-1.5 col-span-1">
                    <label className="text-xs font-bold text-slate-500 dark:text-zinc-400">Course / Batch Status</label>
                    <select
                      value={newCourseStatus}
                      onChange={e => setNewCourseStatus(e.target.value as any)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#050507] text-slate-855 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30"
                    >
                      <option value="upcoming">Upcoming (Enrollment Open)</option>
                      <option value="ongoing">Ongoing (Class Active)</option>
                      <option value="completed">Completed (Class Over)</option>
                    </select>
                  </div>

                  <div className="space-y-1.5 col-span-1">
                    <label className="text-xs font-bold text-slate-500 dark:text-zinc-400">Course Start Date</label>
                    <input
                      type="date"
                      required
                      value={newCoursePublishDate}
                      onChange={e => setNewCoursePublishDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#050507] text-slate-855 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30"
                    />
                  </div>

                  <div className="space-y-1.5 col-span-1">
                    <label className="text-xs font-bold text-slate-500 dark:text-zinc-400">Admission Last Date</label>
                    <input
                      type="date"
                      required
                      value={newCourseAdmissionLastDate}
                      onChange={e => setNewCourseAdmissionLastDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#050507] text-slate-855 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30"
                    />
                  </div>

                  <div className="col-span-1 sm:col-span-2 md:col-span-3 border-t border-slate-100 dark:border-white/5 pt-3 mt-1 space-y-3">
                    <div className="flex items-center gap-2">
                      <input
                        id="newCourseTrialEnabled"
                        type="checkbox"
                        checked={newCourseTrialEnabled}
                        onChange={e => setNewCourseTrialEnabled(e.target.checked)}
                        className="rounded text-amber-500 focus:ring-amber-500/20 w-3.5 h-3.5 cursor-pointer"
                      />
                      <label htmlFor="newCourseTrialEnabled" className="text-xs font-bold text-slate-700 dark:text-zinc-300 cursor-pointer select-none">
                        Enable Free Trial Period for Enrolled Students
                      </label>
                    </div>
                    {newCourseTrialEnabled && (
                      <div className="grid grid-cols-2 gap-4 animate-fadeIn">
                        <div className="space-y-1">
                          <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">Trial Duration (Days)</label>
                          <input
                            type="number"
                            min="1"
                            required
                            value={newCourseTrialDays}
                            onChange={e => setNewCourseTrialDays(e.target.value)}
                            className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#050507] text-slate-855 dark:text-white focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 dark:text-zinc-400">Instance Overview Description</label>
                  <textarea
                    rows={3}
                    value={newCourseDesc}
                    onChange={e => setNewCourseDesc(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#050507] text-slate-855 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30 resize-none"
                  />
                </div>

                {/* Cover Image Upload & Selection */}
                <div className="space-y-2.5 bg-slate-50 dark:bg-zinc-900/40 p-4 rounded-xl border border-slate-150 dark:border-white/5">
                  <label className="text-xs font-bold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                    <ImageIcon className="w-4 h-4 text-amber-500" /> Course Cover Image Showcase
                  </label>
                  
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                    <div className="md:col-span-2 space-y-3">
                      {/* Drag & drop style input */}
                      <div className="border border-dashed border-slate-300 dark:border-white/15 rounded-xl p-3 bg-white dark:bg-[#050507] text-center hover:bg-slate-50 dark:hover:bg-white/5 transition relative group">
                        <input 
                          type="file" 
                          accept="image/*"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              try {
                                const resizedBase64 = await resizeAndProcessImage(file);
                                setNewCourseImageUrl(resizedBase64);
                              } catch (err) {
                                console.error(err);
                              }
                            }
                          }}
                          className="absolute inset-0 opacity-0 w-full h-full cursor-pointer z-10"
                        />
                        <Upload className="w-5 h-5 text-slate-400 dark:text-zinc-500 mx-auto mb-1 group-hover:scale-110 transition-transform" />
                        <span className="text-[11px] text-slate-600 dark:text-zinc-400 font-medium block">
                          Click to Upload Local Cover Image
                        </span>
                        <span className="text-[9px] text-slate-400 dark:text-zinc-500 block">
                          Compressed for ultra-fast load speed
                        </span>
                      </div>

                      {/* Paste image URL */}
                      <div className="space-y-1">
                        <span className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400">Or Paste Image URL / Base64 string</span>
                        <input 
                          type="text"
                          placeholder="https://images.unsplash.com/... or base64"
                          value={newCourseImageUrl}
                          onChange={(e) => setNewCourseImageUrl(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#050507] text-slate-855 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30"
                        />
                      </div>
                    </div>

                    {/* Image Preview */}
                    <div className="space-y-1.5">
                      <span className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400 block">Cover Preview</span>
                      <div className="relative aspect-video rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-zinc-950 flex items-center justify-center">
                        {newCourseImageUrl ? (
                          <>
                            <img src={newCourseImageUrl} alt="Cover Preview" className="w-full h-full object-cover" />
                            <button
                              type="button"
                              onClick={() => setNewCourseImageUrl('')}
                              className="absolute top-1.5 right-1.5 p-1 bg-red-600 text-white rounded-full hover:bg-red-700 transition shadow-md cursor-pointer z-20"
                              title="Remove Cover Image"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </>
                        ) : (
                          <div className="text-center p-2">
                            <BookOpen className="w-5 h-5 text-slate-300 dark:text-zinc-800 mx-auto mb-1" />
                            <span className="text-[9px] text-slate-400 dark:text-zinc-600 block leading-snug">No Image. Defaults to generic preset.</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Preset cover picker */}
                  <div className="space-y-1 pt-1.5 border-t border-slate-200/50 dark:border-white/5">
                    <span className="text-[10px] font-semibold text-slate-500 dark:text-zinc-400 block">Select a Premium Preset Cover:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {PRESET_COURSE_IMAGES.map((preset) => (
                        <button
                          key={preset.name}
                          type="button"
                          onClick={() => setNewCourseImageUrl(preset.url)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition cursor-pointer ${
                            newCourseImageUrl === preset.url
                              ? 'bg-amber-50 border-amber-300 text-amber-700 dark:bg-amber-950/40 dark:border-amber-800 dark:text-amber-400'
                              : 'bg-white border-slate-200 text-slate-600 hover:border-slate-350 dark:bg-[#0b0b0e] dark:border-white/5 dark:text-zinc-400'
                          }`}
                        >
                          {preset.name}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Admission Exam Requirement & Custom Questions */}
                <div className="space-y-3 bg-slate-50 dark:bg-white/5 p-4 rounded-xl border border-slate-200 dark:border-white/10">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <label className="text-xs font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-amber-500" />
                        Admission Entrance Exam
                      </label>
                      <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                        Choose whether applicants must pass an entrance exam or get direct admission.
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setNewCourseRequiresExam(true)}
                      className={`p-2.5 rounded-lg border text-left transition cursor-pointer ${
                        newCourseRequiresExam
                          ? 'border-amber-500 bg-amber-500/10 text-slate-900 dark:text-white ring-1 ring-amber-500/30'
                          : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#050507] text-slate-600 dark:text-zinc-400 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-bold flex items-center justify-between">
                        <span>Admission Exam Required</span>
                        {newCourseRequiresExam && <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300">Active</span>}
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">Students must complete this batch's exam questions.</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewCourseRequiresExam(false)}
                      className={`p-2.5 rounded-lg border text-left transition cursor-pointer ${
                        !newCourseRequiresExam
                          ? 'border-emerald-500 bg-emerald-500/10 text-slate-900 dark:text-white ring-1 ring-emerald-500/30'
                          : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#050507] text-slate-600 dark:text-zinc-400 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-xs font-bold flex items-center justify-between">
                        <span>No Exam Needed</span>
                        {!newCourseRequiresExam && <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">Active</span>}
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">Direct admission review without an entrance test.</p>
                    </button>
                  </div>

                  {newCourseRequiresExam && (
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-white dark:bg-[#050507] border border-slate-200 dark:border-white/10">
                      <div className="text-xs">
                        <span className="font-bold text-slate-800 dark:text-zinc-200 block">
                          {newCourseAdmissionExam?.questions?.length
                            ? `${newCourseAdmissionExam.examTitle || 'Custom Exam'} (${newCourseAdmissionExam.questions.length} Question${newCourseAdmissionExam.questions.length === 1 ? '' : 's'} • Pass ${newCourseAdmissionExam.passingScore ?? 25}%)`
                            : 'Default English Placement Exam (4 Questions • Pass 25%)'}
                        </span>
                        <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                          {newCourseAdmissionExam?.questions?.length
                            ? (newCourseAdmissionExam.includeSpeakingSection ? 'MCQs + Spoken Pronunciation' : 'Multiple-Choice Questions Only')
                            : 'Click Edit Exam Questions to set custom questions for this course.'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExamBuilderTarget('course')}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0"
                      >
                        <Pencil className="w-3 h-3" />
                        {newCourseAdmissionExam?.questions?.length ? 'Edit Exam Questions' : 'Set Custom Questions'}
                      </button>
                    </div>
                  )}
                </div>

                <CoursePrerequisiteEditor
                  level={newCourseLevel}
                  onLevelChange={setNewCourseLevel}
                  prerequisiteCourses={newCoursePrereqCourses}
                  onPrerequisiteCoursesChange={setNewCoursePrereqCourses}
                  prerequisiteQualification={newCoursePrereqQual}
                  onPrerequisiteQualificationChange={setNewCoursePrereqQual}
                  prerequisiteNotes={newCoursePrereqNotes}
                  onPrerequisiteNotesChange={setNewCoursePrereqNotes}
                  availableCourseNames={Array.from(
                    new Set([...courses.map(c => c.name), ...masterCourses.map(m => m.name)])
                  ).filter(n => n.toLowerCase() !== newCourseName.trim().toLowerCase())}
                />

                {/* Assigned Instructors Control inside Configure Course Modal */}
                <div className="space-y-2.5 bg-slate-50 dark:bg-white/5 p-4 rounded-xl border border-slate-200 dark:border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                      <UserCheck className="w-4 h-4 text-amber-500" />
                      Assigned Instructors
                    </label>
                    {isAdminOrSubAdmin && newCourseAssignedInstructorIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setNewCourseAssignedInstructorIds([])}
                        className="text-[10.5px] font-semibold text-rose-500 hover:text-rose-600 cursor-pointer"
                      >
                        Clear All
                      </button>
                    )}
                  </div>
                  {isAdminOrSubAdmin ? (
                    instructors.length === 0 ? (
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">No instructors registered yet.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {instructors.map(ins => {
                          const isSelected = newCourseAssignedInstructorIds.includes(ins.id);
                          return (
                            <button
                              key={ins.id}
                              type="button"
                              onClick={() =>
                                setNewCourseAssignedInstructorIds(prev =>
                                  prev.includes(ins.id) ? prev.filter(id => id !== ins.id) : [...prev, ins.id]
                                )
                              }
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition cursor-pointer ${
                                isSelected
                                  ? 'border-amber-500 bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                  : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#050507] text-slate-600 dark:text-zinc-300 hover:border-slate-300'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3 text-amber-600 dark:text-amber-400" />}
                              <span>{ins.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    )
                  ) : (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {getInstructorNames(editingCourse.assignedInstructorIds, editingCourse.createdByInstructorId).length > 0 ? (
                        getInstructorNames(editingCourse.assignedInstructorIds, editingCourse.createdByInstructorId).map(name => (
                          <span key={name} className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 text-[11px] font-semibold">
                            {name}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-slate-500 dark:text-zinc-400">Assigned to you</span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-150 dark:border-white/10">
                  <button
                    type="button"
                    onClick={cancelEditCourse}
                    className="px-4 py-2 text-xs font-bold rounded-md bg-slate-50 hover:bg-slate-100 dark:bg-white/5 dark:hover:bg-white/10 text-slate-600 dark:text-zinc-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-bold rounded-md bg-amber-500 hover:bg-amber-600 text-white cursor-pointer"
                  >
                    Save Changes
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="bg-white dark:bg-[#070708] rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-sm p-6 md:p-8">
        <div className="border-b border-slate-100 dark:border-white/5 pb-4.5 mb-6">
          <h1 className="text-[28px] font-bold text-slate-900 dark:text-white mb-1 tracking-tight flex items-center gap-2">
            <Calendar className="w-5 h-5 text-blue-500" />
            {showAddForm 
              ? 'Schedule New Live Class' 
              : showCourseDashboard 
                ? 'Courses Publish Dashboard' 
                : 'Class Sessions & History'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-gray-400 mt-0.5 leading-relaxed">
            {showAddForm 
              ? 'Create and launch a new live interactive session, complete with lecturer assignments and target batched classrooms.' 
              : showCourseDashboard 
                ? 'Deploy curriculum schedules, register primary courses, and manage the student academy directories.' 
                : 'Manage class workflows, coordinate instructor sessions, and analyze course progress histories.'}
          </p>
        </div>

        {/* Dynamic Courses Publish Dashboard */}
        <AnimatePresence>
          {showCourseDashboard && (['admin', 'sub-admin'].includes(currentUser.role) || (currentUser.role === 'instructor' && currentUser.canPublishCourses !== false)) && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden mb-6"
            >
               <div className="p-6 rounded-lg bg-transparent dark:bg-transparent border border-slate-200 dark:border-white/10 space-y-6">
                
                {/* Dashboard Header */}
                <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 border-b border-slate-200/70 dark:border-white/10 pb-4">
                  <div className="flex items-center gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-zinc-100 font-sans mb-1">
                        Academy Course & Batch Publisher
                      </h3>
                      <p className="text-sm text-slate-500 dark:text-zinc-400 font-sans">
                        {currentUser.role === 'instructor'
                          ? 'Viewing courses assigned to you. Any curriculum or batch you publish is automatically assigned to your instructor account.'
                          : 'Define curriculum templates, publish active course batches, and assign courses to instructors.'}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      cancelEditCourse();
                      cancelEditMasterCourse();
                      setShowCourseDashboard(false);
                    }}
                    className="p-1.5 hover:bg-slate-100 dark:hover:bg-white/5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer self-end sm:self-auto"
                    type="button"
                    title="Close Course Dashboard"
                  >
                    <X className="w-4.5 h-4.5" />
                  </button>
                </div>

                {/* Sub Tab selection between Define Base Course and Publish Batch */}
                <div className="flex border-b border-react-tabs border-slate-200/70 dark:border-white/10 pb-0">
                  <button
                    type="button"
                    onClick={() => {
                      setCourseDashboardSubTab('master');
                      cancelEditCourse();
                    }}
                    className={`px-4 py-2 font-medium text-sm border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
                      courseDashboardSubTab === 'master'
                        ? 'border-amber-500 text-slate-900 dark:text-white font-semibold'
                        : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white'
                    }`}
                  >
                    <BookOpen className="w-4 h-4" />
                    Define Course Curriculum
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCourseDashboardSubTab('publish');
                      cancelEditMasterCourse();
                      // Auto-select first visible masterCourse if available
                      if (!selectedMasterId && visibleDashboardMasters.length > 0) {
                        setSelectedMasterId(visibleDashboardMasters[0].id);
                      }
                    }}
                    className={`px-4 py-2 font-medium text-sm border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
                      courseDashboardSubTab === 'publish'
                        ? 'border-amber-500 text-slate-900 dark:text-white font-semibold'
                        : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white'
                    }`}
                  >
                    <GraduationCap className="w-4 h-4" />
                    Publish Batch Classrooms
                  </button>
                </div>

                {courseDashboardSubTab === 'master' ? (
                  /* TAB 1: DEFINE MASTER CURRICULUM */
                  <form onSubmit={handleMasterCourseFormSubmit} className="space-y-6">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                      
                      {/* Left Column: Core Definition details */}
                      <div className="p-5 bg-transparent dark:bg-transparent border border-slate-200 dark:border-white/10 rounded-lg space-y-3.5">
                        <div className="border-b border-slate-200 dark:border-white/10 pb-2 mb-1.5">
                          <h4 className="text-sm font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5 font-sans">
                            {editingMasterCourse ? 'Edit Master Definition' : 'Add New Curriculum Template'}
                          </h4>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3 font-sans">
                          <div className="space-y-1 md:col-span-2">
                            <div className="flex justify-between items-center">
                              <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">Course Name</label>
                              <button
                                type="button"
                                onClick={handleAiGenerateCourse}
                                disabled={isAiGenerating}
                                className={`text-[10px] font-bold flex items-center gap-1 px-2 py-0.5 rounded border transition-all cursor-pointer bg-transparent ${
                                  isAiGenerating
                                    ? "border-slate-200 dark:border-white/10 text-slate-400 cursor-not-allowed"
                                    : "hover:bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400 hover:border-amber-500/50"
                                }`}
                                title="Generate description and syllabus milestone roadmap using Gemini"
                              >
                                <Sparkles className={`w-2.5 h-2.5 ${isAiGenerating ? 'animate-spin' : ''}`} />
                                {isAiGenerating ? 'Generating...' : 'Fill with Gemini AI'}
                              </button>
                            </div>
                            <input
                              type="text"
                              required
                              placeholder="e.g. Mechanical Engineering fundamentals"
                              value={newMasterName}
                              onChange={e => setNewMasterName(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-white/15 rounded-md bg-transparent dark:bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30"
                            />
                            {aiError && (
                              <p className="text-[11px] text-red-500 font-semibold font-sans mt-1 flex items-center gap-1 bg-transparent px-2 py-0.5 rounded border border-red-500/20">
                                <span>⚠️ {aiError}</span>
                              </p>
                            )}
                            {aiInfo && (
                              <p className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold font-sans mt-1 flex items-start gap-1 bg-transparent px-2 py-0.5 rounded border border-amber-500/20">
                                <span>{aiInfo}</span>
                              </p>
                            )}
                          </div>

                          <div className="space-y-1 col-span-1">
                            <div className="flex items-center justify-between mb-0.5">
                              <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">
                                Course Duration ({newMasterDurationUnit === 'weeks' ? 'Weeks' : 'Months'})
                              </label>
                              <div className="inline-flex rounded-md bg-transparent border border-slate-200 dark:border-white/10 p-0.5 text-[9px]">
                                <button
                                  type="button"
                                  onClick={() => setNewMasterDurationUnit('months')}
                                  className={`px-1.5 py-0.5 rounded-md font-semibold transition-all ${
                                    newMasterDurationUnit === 'months'
                                      ? 'bg-transparent border border-amber-500/40 text-amber-600 dark:text-amber-400'
                                      : 'text-slate-500 hover:text-slate-700'
                                  }`}
                                >
                                  Months
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setNewMasterDurationUnit('weeks')}
                                  className={`px-1.5 py-0.5 rounded-md font-semibold transition-all ${
                                    newMasterDurationUnit === 'weeks'
                                      ? 'bg-transparent border border-amber-500/40 text-amber-600 dark:text-amber-400'
                                      : 'text-slate-500 hover:text-slate-700'
                                  }`}
                                >
                                  Weeks
                                </button>
                              </div>
                            </div>
                            <input
                              type="number"
                              required
                              min="1"
                              max="36"
                              placeholder={newMasterDurationUnit === 'weeks' ? 'e.g. 24' : 'e.g. 6'}
                              value={newMasterDuration}
                              onChange={e => setNewMasterDuration(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-white/15 rounded-md bg-transparent dark:bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30"
                            />
                          </div>

                          <div className="space-y-1 col-span-1">
                            <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">
                              {newMasterPaymentMode === 'monthly' ? 'Monthly Payout Fee (INR / Mo)' : 'Standard Tuition Fee (INR)'}
                            </label>
                            <input
                              type="number"
                              required
                              min="0"
                              placeholder="e.g. 14999"
                              value={newMasterFee}
                              onChange={e => setNewMasterFee(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-white/15 rounded-md bg-transparent dark:bg-transparent focus:outline-none focus:ring-1 focus:ring-amber-500/30 font-semibold text-emerald-600 dark:text-emerald-400"
                            />
                          </div>

                          <div className="md:col-span-2 space-y-1.5">
                            <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">Default Payment Mode</label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <button
                                type="button"
                                onClick={() => setNewMasterPaymentMode('one-shot')}
                                className={`p-2.5 rounded-lg border text-left transition cursor-pointer bg-transparent dark:bg-transparent ${
                                  newMasterPaymentMode === 'one-shot'
                                    ? 'border-amber-500 text-slate-900 dark:text-white ring-1 ring-amber-500/40'
                                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-white/20'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 text-xs font-bold">
                                  <CreditCard className={`w-3.5 h-3.5 ${newMasterPaymentMode === 'one-shot' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`} />
                                  <span>One-Shot Payment</span>
                                </div>
                                <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">Single-time payment unlocks complete access</p>
                              </button>
                              <button
                                type="button"
                                onClick={() => setNewMasterPaymentMode('monthly')}
                                className={`p-2.5 rounded-lg border text-left transition cursor-pointer bg-transparent dark:bg-transparent ${
                                  newMasterPaymentMode === 'monthly'
                                    ? 'border-emerald-500 text-slate-900 dark:text-white ring-1 ring-emerald-500/40'
                                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-white/20'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 text-xs font-bold">
                                  <Repeat className={`w-3.5 h-3.5 ${newMasterPaymentMode === 'monthly' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`} />
                                  <span>Monthly Payout</span>
                                </div>
                                <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">Monthly subscription; student panel locks each month until paid</p>
                              </button>
                            </div>
                          </div>

                          <div className="md:col-span-2 border-t border-slate-200/70 dark:border-white/10 pt-3 mt-1 space-y-3">
                            <div className="flex items-center gap-2">
                              <input
                                id="newMasterTrialEnabled"
                                type="checkbox"
                                checked={newMasterTrialEnabled}
                                onChange={e => setNewMasterTrialEnabled(e.target.checked)}
                                className="rounded text-amber-500 focus:ring-amber-500/20 w-3.5 h-3.5 cursor-pointer"
                              />
                              <label htmlFor="newMasterTrialEnabled" className="text-xs font-bold text-slate-700 dark:text-zinc-300 cursor-pointer select-none">
                                Enable Free Trial Period for Enrolled Students
                              </label>
                            </div>
                            {newMasterTrialEnabled && (
                              <div className="grid grid-cols-2 gap-4 animate-fadeIn">
                                <div className="space-y-1">
                                  <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">Trial Duration (Days)</label>
                                  <input
                                    type="number"
                                    min="1"
                                    required
                                    value={newMasterTrialDays}
                                    onChange={e => setNewMasterTrialDays(e.target.value)}
                                    className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-white/15 rounded-md bg-transparent dark:bg-transparent text-slate-800 dark:text-white focus:outline-none"
                                  />
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Master Course Admission Exam Setting */}
                          <div className="md:col-span-2 border-t border-slate-200/70 dark:border-white/10 pt-3 mt-1 space-y-2.5">
                            <label className="text-xs font-bold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                              <FileText className="w-3.5 h-3.5 text-amber-500" />
                              Admission Exam Requirement
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <button
                                type="button"
                                onClick={() => setNewMasterRequiresExam(true)}
                                className={`p-2.5 rounded-lg border text-left transition cursor-pointer bg-transparent dark:bg-transparent ${
                                  newMasterRequiresExam
                                    ? 'border-amber-500 text-slate-900 dark:text-white ring-1 ring-amber-500/40'
                                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-white/20'
                                }`}
                              >
                                <div className="text-xs font-bold flex items-center justify-between">
                                  <span>Exam Required</span>
                                  {newMasterRequiresExam && <span className="text-[10px] text-amber-700 dark:text-amber-300 bg-transparent border border-amber-500/30 px-1.5 py-0.5 rounded">Selected</span>}
                                </div>
                                <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">Applicants take this course's admission exam</p>
                              </button>
                              <button
                                type="button"
                                onClick={() => setNewMasterRequiresExam(false)}
                                className={`p-2.5 rounded-lg border text-left transition cursor-pointer bg-transparent dark:bg-transparent ${
                                  !newMasterRequiresExam
                                    ? 'border-emerald-500 text-slate-900 dark:text-white ring-1 ring-emerald-500/40'
                                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-white/20'
                                }`}
                              >
                                <div className="text-xs font-bold flex items-center justify-between">
                                  <span>No Exam Needed</span>
                                  {!newMasterRequiresExam && <span className="text-[10px] text-emerald-700 dark:text-emerald-300 bg-transparent border border-emerald-500/30 px-1.5 py-0.5 rounded">Selected</span>}
                                </div>
                                <p className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">No entrance exam required for this course</p>
                              </button>
                            </div>
                            {newMasterRequiresExam && (
                              <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-transparent dark:bg-transparent border border-slate-200 dark:border-white/10">
                                <span className="text-[11px] text-slate-600 dark:text-zinc-300 font-medium">
                                  {newMasterAdmissionExam?.questions?.length
                                    ? `${newMasterAdmissionExam.examTitle || 'Custom Exam'} • ${newMasterAdmissionExam.questions.length} Qs (${newMasterAdmissionExam.passingScore ?? 25}% pass)`
                                    : 'Uses default placement exam unless customized'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setExamBuilderTarget('master')}
                                  className="px-3 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-bold flex items-center gap-1.5 transition cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" />
                                  {newMasterAdmissionExam?.questions?.length ? 'Edit Exam Questions' : 'Set Exam Questions'}
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="md:col-span-2 border-t border-slate-100 dark:border-white/5 pt-3 mt-1">
                            <CoursePrerequisiteEditor
                              level={newMasterLevel}
                              onLevelChange={setNewMasterLevel}
                              prerequisiteCourses={newMasterPrereqCourses}
                              onPrerequisiteCoursesChange={setNewMasterPrereqCourses}
                              prerequisiteQualification={newMasterPrereqQual}
                              onPrerequisiteQualificationChange={setNewMasterPrereqQual}
                              prerequisiteNotes={newMasterPrereqNotes}
                              onPrerequisiteNotesChange={setNewMasterPrereqNotes}
                              availableCourseNames={Array.from(
                                new Set([...masterCourses.map(m => m.name), ...courses.map(c => c.name)])
                              ).filter(n => n.toLowerCase() !== newMasterName.trim().toLowerCase())}
                            />
                          </div>

                          {/* Master Course Instructor Assignment */}
                          <div className="md:col-span-2 border-t border-slate-200/70 dark:border-white/10 pt-3 mt-1 space-y-2">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-bold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                                <UserCheck className="w-3.5 h-3.5 text-amber-500" />
                                Assign Instructors to Curriculum
                              </label>
                              {isAdminOrSubAdmin && newMasterAssignedInstructorIds.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setNewMasterAssignedInstructorIds([])}
                                  className="text-[10.5px] font-semibold text-rose-500 hover:text-rose-600 cursor-pointer"
                                >
                                  Clear
                                </button>
                              )}
                            </div>
                            {isAdminOrSubAdmin ? (
                              instructors.length === 0 ? (
                                <p className="text-[11px] text-slate-500 dark:text-zinc-400">No instructors registered.</p>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {instructors.map(ins => {
                                    const selected = newMasterAssignedInstructorIds.includes(ins.id);
                                    return (
                                      <button
                                        key={ins.id}
                                        type="button"
                                        onClick={() =>
                                          setNewMasterAssignedInstructorIds(prev =>
                                            prev.includes(ins.id) ? prev.filter(id => id !== ins.id) : [...prev, ins.id]
                                          )
                                        }
                                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border flex items-center gap-1 transition cursor-pointer bg-transparent dark:bg-transparent ${
                                          selected
                                            ? 'border-amber-500 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/30'
                                            : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-white/20'
                                        }`}
                                      >
                                        {selected && <Check className="w-3 h-3 text-amber-600 dark:text-amber-400" />}
                                        <span>{ins.name}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-transparent text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[11px] font-semibold">
                                <UserCheck className="w-3.5 h-3.5" />
                                Automatically assigned to you ({currentUser.name})
                              </span>
                            )}
                          </div>

                          <div className="space-y-1 md:col-span-2">
                            <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">Course Description</label>
                            <textarea
                              placeholder="Provide a comprehensive syllabus overview..."
                              value={newMasterDesc}
                              rows={2}
                              required
                              onChange={e => setNewMasterDesc(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-white/15 rounded-md bg-transparent dark:bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30 resize-y min-h-[64px]"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Right Column: Roadmap Progression Track */}
                      <div className="space-y-3.5 bg-transparent dark:bg-transparent border border-slate-200 dark:border-white/10 p-5 rounded-lg">
                        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-2 mb-1.5 font-sans">
                          <span className="text-sm font-semibold text-slate-800 dark:text-zinc-200">
                            {masterRoadmap.length || 0}-{newMasterDurationUnit === 'weeks' ? 'Week' : 'Month'} Course Roadmap
                          </span>
                          <span className="text-xs bg-transparent border border-amber-500/30 text-amber-700 dark:text-amber-400 px-3.5 py-0.5 rounded font-semibold">
                            Active Preview
                          </span>
                        </div>

                        {masterRoadmap.length === 0 ? (
                          <div className="flex flex-col items-center justify-center py-12 px-4 text-center border border-dashed border-slate-300 dark:border-white/15 rounded-lg bg-transparent dark:bg-transparent">
                            <GitBranch className="w-8 h-8 text-slate-300 dark:text-zinc-600 mb-2" />
                            <p className="text-sm text-slate-500 dark:text-zinc-400 max-w-xs font-normal leading-relaxed font-sans">
                              Syllabus milestones generate automatically. Specify Course Name and Duration, or use Gemini to outline high-quality targets.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-4 max-h-[320px] overflow-y-auto pl-1 pr-3 py-1.5 bg-transparent dark:bg-transparent border border-slate-200 dark:border-white/10 rounded-md scrollbar-thin">
                            {masterRoadmap.map((milestone) => (
                              <div key={milestone.month} className="p-4 bg-transparent dark:bg-transparent border border-slate-200 dark:border-white/10 rounded-md space-y-2.5 font-sans">
                                <div className="flex items-center justify-between">
                                  <span className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                                    {newMasterDurationUnit === 'weeks' ? 'Week' : 'Month'} {milestone.month} Course Theme
                                  </span>
                                </div>
                                <input
                                  type="text"
                                  placeholder={`${newMasterDurationUnit === 'weeks' ? 'Week' : 'Month'} ${milestone.month} Target Theme`}
                                  value={milestone.title}
                                  onChange={e => {
                                    const newVal = e.target.value;
                                    setMasterRoadmap(prev => prev.map(p => p.month === milestone.month ? { ...p, title: newVal } : p));
                                  }}
                                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-white/15 rounded-md bg-transparent dark:bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30 font-medium"
                                />
                                <textarea
                                  placeholder={`Milestone Objectives for ${newMasterDurationUnit === 'weeks' ? 'Week' : 'Month'} ${milestone.month}`}
                                  rows={2}
                                  value={milestone.description}
                                  onChange={e => {
                                    const newVal = e.target.value;
                                    setMasterRoadmap(prev => prev.map(p => p.month === milestone.month ? { ...p, description: newVal } : p));
                                  }}
                                  className="w-full px-3 py-2 text-sm border border-slate-300 dark:border-white/15 rounded-md bg-transparent dark:bg-transparent text-slate-700 dark:text-zinc-300 focus:outline-none focus:ring-1 focus:ring-amber-500/30 leading-relaxed resize-y min-h-[50px]"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Unified Footer Controls */}
                    <div className="flex justify-end gap-2.5 border-t border-slate-200/70 dark:border-white/10 pt-4 font-sans">
                      {editingMasterCourse && (
                        <button
                          type="button"
                          onClick={cancelEditMasterCourse}
                          className="px-4 py-2 bg-transparent hover:bg-slate-200/40 dark:bg-transparent dark:hover:bg-white/10 border border-slate-200 dark:border-white/15 text-slate-700 dark:text-zinc-300 rounded-md text-sm font-medium transition cursor-pointer"
                        >
                          Cancel Edit
                        </button>
                      )}
                      <button
                        type="submit"
                        className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-md text-sm font-bold transition cursor-pointer"
                      >
                        {editingMasterCourse ? 'Save Definition' : 'Save Curriculum'}
                      </button>
                    </div>
                  </form>
                ) : (
                  /* TAB 2: PUBLISH BATCH WITH CHOSEN MASTER COURSE */
                  <form onSubmit={handlePublishBatchFormSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                      
                      {/* Left Column: Select Master Course & write batch */}
                      <div className="p-5 bg-transparent dark:bg-transparent border border-slate-200 dark:border-white/10 rounded-lg animate-fade-in space-y-3.5">
                        <div className="border-b border-slate-200 dark:border-white/10 pb-2 mb-1.5">
                          <h4 className="text-sm font-bold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5 font-sans">
                            Publish Custom Batch
                          </h4>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 gap-y-3 font-sans">
                          <div className="space-y-1 md:col-span-2">
                            <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">Select Core Course Curriculum</label>
                            <select
                              required
                              value={selectedMasterId}
                              onChange={e => setSelectedMasterId(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-white/15 rounded-md bg-transparent dark:bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30 font-medium"
                            >
                              <option value="">-- Choose Curriculum --</option>
                              {visibleDashboardMasters.map(m => (
                                <option key={m.id} value={m.id}>
                                  {m.name} ({m.durationMonths || 6} {m.durationUnit === 'weeks' ? 'Weeks' : 'Months'} Template)
                                </option>
                              ))}
                            </select>
                            {visibleDashboardMasters.length === 0 && (
                              <p className="text-xs text-red-500 font-semibold mt-1 bg-transparent border border-red-500/20 p-2 rounded">
                                {currentUser.role === 'instructor'
                                  ? 'No curriculum templates assigned to you yet. Define a new curriculum in Tab 1 (auto-assigned to you) or ask an admin to assign one.'
                                  : 'No course templates in curriculum bank. Define one in Tab 1 first!'}
                              </p>
                            )}
                          </div>

                          <div className="space-y-1 md:col-span-2">
                            <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">Write Batch Name / Number</label>
                            <input
                              type="text"
                              required
                              placeholder="e.g. Batch A, stb_02, Evening March"
                              value={customBatchName}
                              onChange={e => setCustomBatchName(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-white/15 rounded-md bg-transparent dark:bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30 font-mono"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">Course Start Date</label>
                            <input
                              type="date"
                              required
                              value={publishBatchDate}
                              onChange={e => setPublishBatchDate(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-white/15 rounded-md bg-transparent dark:bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">Admission Last Date</label>
                            <input
                              type="date"
                              required
                              value={publishAdmissionLastDate}
                              onChange={e => setPublishAdmissionLastDate(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-white/15 rounded-md bg-transparent dark:bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30"
                            />
                          </div>

                          <div className="md:col-span-2 space-y-1.5 pt-1">
                            <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block font-sans">
                              Payment Mode
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <button
                                type="button"
                                onClick={() => setPublishPaymentMode('one-shot')}
                                className={`p-3 rounded-lg border text-left transition cursor-pointer bg-transparent dark:bg-transparent ${
                                  publishPaymentMode === 'one-shot'
                                    ? 'border-amber-500 text-slate-900 dark:text-white ring-1 ring-amber-500/40'
                                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-white/20'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="flex items-center gap-1.5 text-xs font-bold">
                                    <CreditCard className={`w-3.5 h-3.5 ${publishPaymentMode === 'one-shot' ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`} />
                                    One-Shot Payment
                                  </span>
                                  {publishPaymentMode === 'one-shot' && (
                                    <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-transparent border border-amber-500/30 px-1.5 py-0.5 rounded">Selected</span>
                                  )}
                                </div>
                                <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1 leading-snug">
                                  Single-time payment unlocks full course access.
                                </p>
                              </button>

                              <button
                                type="button"
                                onClick={() => setPublishPaymentMode('monthly')}
                                className={`p-3 rounded-lg border text-left transition cursor-pointer bg-transparent dark:bg-transparent ${
                                  publishPaymentMode === 'monthly'
                                    ? 'border-emerald-500 text-slate-900 dark:text-white ring-1 ring-emerald-500/40'
                                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-white/20'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="flex items-center gap-1.5 text-xs font-bold">
                                    <Repeat className={`w-3.5 h-3.5 ${publishPaymentMode === 'monthly' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`} />
                                    Monthly Payout
                                  </span>
                                  {publishPaymentMode === 'monthly' && (
                                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-transparent border border-emerald-500/30 px-1.5 py-0.5 rounded">Selected</span>
                                  )}
                                </div>
                                <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1 leading-snug">
                                  Monthly subscription; panel locks every month until paid.
                                </p>
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1 animate-fadeIn">
                            <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block font-sans">
                              {publishPaymentMode === 'monthly' ? 'Monthly Payout Fee (INR / Month)' : 'Batch Enrollment Fee (INR)'}
                            </label>
                            <input
                              type="number"
                              required
                              min="0"
                              placeholder={publishPaymentMode === 'monthly' ? 'e.g. 1999' : 'e.g. 14999'}
                              value={publishFee}
                              onChange={e => setPublishFee(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-white/15 rounded-md bg-transparent dark:bg-transparent focus:outline-none focus:ring-1 focus:ring-amber-500/30 font-semibold text-emerald-600 dark:text-emerald-400"
                            />
                            <p className="text-[10px] text-slate-400 dark:text-zinc-500">
                              {publishPaymentMode === 'monthly'
                                ? 'Charged every month; student panel auto-locks on due date.'
                                : 'One-time enrollment fee; permanent access once paid.'}
                            </p>
                          </div>

                          <div className="space-y-1 col-span-1">
                            <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">Batch Status</label>
                            <select
                              value={publishStatus}
                              onChange={e => setPublishStatus(e.target.value as any)}
                              className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-white/15 rounded-md bg-transparent dark:bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30"
                            >
                              <option value="upcoming">Upcoming (Accepting Applications)</option>
                              <option value="ongoing">Ongoing (Current Active Class)</option>
                              <option value="completed">Completed (Archived Batch)</option>
                            </select>
                          </div>

                          <div className="md:col-span-2 border-t border-slate-200/70 dark:border-white/10 pt-3 mt-1 space-y-3">
                            <div className="flex items-center gap-2">
                              <input
                                id="publishTrialEnabled"
                                type="checkbox"
                                checked={publishTrialEnabled}
                                onChange={e => setPublishTrialEnabled(e.target.checked)}
                                className="rounded text-amber-500 focus:ring-amber-500/20 w-3.5 h-3.5 cursor-pointer"
                              />
                              <label htmlFor="publishTrialEnabled" className="text-xs font-bold text-slate-700 dark:text-zinc-300 cursor-pointer select-none">
                                Enable Free Trial Period for Enrolled Students
                              </label>
                            </div>
                            {publishTrialEnabled && (
                              <div className="grid grid-cols-2 gap-4 animate-fadeIn">
                                <div className="space-y-1">
                                  <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">Trial Duration (Days)</label>
                                  <input
                                    type="number"
                                    min="1"
                                    required
                                    value={publishTrialDays}
                                    onChange={e => setPublishTrialDays(e.target.value)}
                                    className="w-full px-3 py-1.5 text-xs border border-slate-300 dark:border-white/15 rounded-md bg-transparent dark:bg-transparent text-slate-800 dark:text-white focus:outline-none"
                                  />
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Publish Custom Batch: Admission Exam Option & Custom Question Editor */}
                          <div className="md:col-span-2 border-t border-slate-200/70 dark:border-white/10 pt-3 mt-1 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <label className="text-xs font-bold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                                <FileText className="w-3.5 h-3.5 text-amber-500" />
                                Admission Exam Option
                              </label>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded bg-transparent border ${
                                publishRequiresExam
                                  ? 'border-amber-500/30 text-amber-700 dark:text-amber-300'
                                  : 'border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                              }`}>
                                {publishRequiresExam ? 'Exam Enabled' : 'No Exam Required'}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              <button
                                type="button"
                                onClick={() => setPublishRequiresExam(true)}
                                className={`p-3 rounded-lg border text-left transition cursor-pointer bg-transparent dark:bg-transparent ${
                                  publishRequiresExam
                                    ? 'border-amber-500 text-slate-900 dark:text-white ring-1 ring-amber-500/40'
                                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-white/20'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="flex items-center gap-1.5 text-xs font-bold">
                                    <FileText className={`w-3.5 h-3.5 ${publishRequiresExam ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'}`} />
                                    Exam Required
                                  </span>
                                  {publishRequiresExam && (
                                    <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-transparent border border-amber-500/30 px-1.5 py-0.5 rounded">Selected</span>
                                  )}
                                </div>
                                <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1 leading-snug">
                                  Students take custom admission questions for this batch.
                                </p>
                              </button>

                              <button
                                type="button"
                                onClick={() => setPublishRequiresExam(false)}
                                className={`p-3 rounded-lg border text-left transition cursor-pointer bg-transparent dark:bg-transparent ${
                                  !publishRequiresExam
                                    ? 'border-emerald-500 text-slate-900 dark:text-white ring-1 ring-emerald-500/40'
                                    : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-white/20'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="flex items-center gap-1.5 text-xs font-bold">
                                    <ShieldCheck className={`w-3.5 h-3.5 ${!publishRequiresExam ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`} />
                                    No Exam Needed
                                  </span>
                                  {!publishRequiresExam && (
                                    <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-transparent border border-emerald-500/30 px-1.5 py-0.5 rounded">Selected</span>
                                  )}
                                </div>
                                <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-1 leading-snug">
                                  Direct admission without any entrance exam.
                                </p>
                              </button>
                            </div>

                            {publishRequiresExam && (
                              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-transparent dark:bg-transparent border border-slate-200 dark:border-white/10">
                                <div className="text-xs">
                                  <span className="font-bold text-slate-800 dark:text-zinc-200 block">
                                    {publishAdmissionExam?.questions?.length
                                      ? `${publishAdmissionExam.examTitle || 'Custom Exam'} (${publishAdmissionExam.questions.length} Question${publishAdmissionExam.questions.length === 1 ? '' : 's'} • Pass ${publishAdmissionExam.passingScore ?? 25}%)`
                                      : 'Default Placement Exam (4 Questions • Pass 25%)'}
                                  </span>
                                  <span className="text-[10px] text-slate-500 dark:text-zinc-400">
                                    {publishAdmissionExam?.questions?.length
                                      ? (publishAdmissionExam.includeSpeakingSection ? 'Includes MCQs + Spoken section' : 'Custom Multiple-Choice Questions')
                                      : 'Set custom questions tailored for this specific course'}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setExamBuilderTarget('publish')}
                                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer shrink-0"
                                >
                                  <Pencil className="w-3 h-3" />
                                  {publishAdmissionExam?.questions?.length ? 'Edit Exam Questions' : 'Set / Edit Exam Questions'}
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="md:col-span-2 border-t border-slate-100 dark:border-white/5 pt-3 mt-1">
                            <CoursePrerequisiteEditor
                              level={publishLevel}
                              onLevelChange={setPublishLevel}
                              prerequisiteCourses={publishPrereqCourses}
                              onPrerequisiteCoursesChange={setPublishPrereqCourses}
                              prerequisiteQualification={publishPrereqQual}
                              onPrerequisiteQualificationChange={setPublishPrereqQual}
                              prerequisiteNotes={publishPrereqNotes}
                              onPrerequisiteNotesChange={setPublishPrereqNotes}
                              availableCourseNames={Array.from(
                                new Set([...masterCourses.map(m => m.name), ...courses.map(c => c.name)])
                              ).filter(n => n.toLowerCase() !== (masterCourses.find(m => m.id === selectedMasterId)?.name || '').trim().toLowerCase())}
                            />
                          </div>

                          {/* Assign Instructors to Published Batch */}
                          <div className="md:col-span-2 border-t border-slate-200/70 dark:border-white/10 pt-3 mt-1 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <label className="text-xs font-bold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                                <UserCheck className="w-3.5 h-3.5 text-amber-500" />
                                Assign Course Batch to Instructors
                              </label>
                              {isAdminOrSubAdmin && publishAssignedInstructorIds.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setPublishAssignedInstructorIds([])}
                                  className="text-[10.5px] font-semibold text-rose-500 hover:text-rose-600 cursor-pointer"
                                >
                                  Clear All
                                </button>
                              )}
                            </div>
                            {isAdminOrSubAdmin ? (
                              instructors.length === 0 ? (
                                <p className="text-[11px] text-slate-500 dark:text-zinc-400">No instructors registered yet.</p>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {instructors.map(ins => {
                                    const selected = publishAssignedInstructorIds.includes(ins.id);
                                    return (
                                      <button
                                        key={ins.id}
                                        type="button"
                                        onClick={() =>
                                          setPublishAssignedInstructorIds(prev =>
                                            prev.includes(ins.id) ? prev.filter(id => id !== ins.id) : [...prev, ins.id]
                                          )
                                        }
                                        className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border flex items-center gap-1 transition cursor-pointer bg-transparent dark:bg-transparent ${
                                          selected
                                            ? 'border-amber-500 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/30'
                                            : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-white/20'
                                        }`}
                                      >
                                        {selected && <Check className="w-3 h-3 text-amber-600 dark:text-amber-400" />}
                                        <span>{ins.name}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-transparent text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 text-[11px] font-semibold">
                                <UserCheck className="w-3.5 h-3.5" />
                                Automatically assigned to you ({currentUser.name}) upon publishing
                              </span>
                            )}
                          </div>

                          {/* Cover Image Upload & Selection for New Published Batch */}
                          <div className="space-y-2.5 col-span-1 md:col-span-2 bg-transparent dark:bg-transparent p-4 rounded-xl border border-slate-200/80 dark:border-white/10 mt-2">
                            <label className="text-xs font-bold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                              <ImageIcon className="w-4 h-4 text-emerald-500" /> Course Cover Image Showcase
                            </label>
                            
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-start">
                              <div className="md:col-span-2 space-y-2.5">
                                {/* Local file selector */}
                                <div className="border border-dashed border-slate-300 dark:border-white/15 rounded-xl p-2.5 bg-transparent dark:bg-transparent text-center hover:border-slate-400 dark:hover:border-white/25 transition relative group">
                                  <input 
                                    type="file" 
                                    accept="image/*"
                                    onChange={async (e) => {
                                      const file = e.target.files?.[0];
                                      if (file) {
                                        try {
                                          const resizedBase64 = await resizeAndProcessImage(file);
                                          setPublishImageUrl(resizedBase64);
                                        } catch (err) {
                                          console.error(err);
                                        }
                                      }
                                    }}
                                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer z-10"
                                  />
                                  <Upload className="w-4 h-4 text-slate-400 dark:text-zinc-500 mx-auto mb-1 group-hover:scale-110 transition-transform" />
                                  <span className="text-[10px] text-slate-600 dark:text-zinc-400 font-medium block">
                                    Click to Upload Local Cover Image
                                  </span>
                                  <span className="text-[9px] text-slate-400 dark:text-zinc-500 block leading-none">
                                    Compressed for fast Firestore sync
                                  </span>
                                </div>

                                {/* Paste Cover URL */}
                                <div className="space-y-0.5">
                                  <span className="text-[9px] font-semibold text-slate-500 dark:text-zinc-400">Or Paste Image URL</span>
                                  <input 
                                    type="text"
                                    placeholder="https://images.unsplash.com/... or base64"
                                    value={publishImageUrl}
                                    onChange={(e) => setPublishImageUrl(e.target.value)}
                                    className="w-full px-2 py-1 text-xs border border-slate-200 dark:border-white/10 rounded bg-transparent dark:bg-transparent text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30"
                                  />
                                </div>
                              </div>

                              {/* Realtime Image preview */}
                              <div className="space-y-1">
                                <span className="text-[9px] font-semibold text-slate-500 dark:text-zinc-400 block">Cover Preview</span>
                                <div className="relative aspect-video rounded-lg overflow-hidden border border-slate-200 dark:border-white/10 bg-transparent dark:bg-transparent flex items-center justify-center">
                                  {publishImageUrl ? (
                                    <>
                                      <img src={publishImageUrl} alt="Cover Preview" className="w-full h-full object-cover" />
                                      <button
                                        type="button"
                                        onClick={() => setPublishImageUrl('')}
                                        className="absolute top-1 right-1 p-0.5 bg-red-600 text-white rounded-full hover:bg-red-700 transition cursor-pointer z-20 shadow"
                                        title="Remove Cover Image"
                                      >
                                        <X className="w-2.5 h-2.5" />
                                      </button>
                                    </>
                                  ) : (
                                    <div className="text-center p-1.5">
                                      <BookOpen className="w-4 h-4 text-slate-300 dark:text-zinc-700 mx-auto mb-1" />
                                      <span className="text-[8px] text-slate-400 dark:text-zinc-500 block leading-tight">No Cover Selected. Uses category template default.</span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>

                            {/* Preset covers selector */}
                            <div className="space-y-1 pt-1.5 border-t border-slate-200/40 dark:border-white/10">
                              <span className="text-[9px] font-semibold text-slate-500 dark:text-zinc-400 block">Choose a Premium Preset Cover:</span>
                              <div className="flex flex-wrap gap-1">
                                {PRESET_COURSE_IMAGES.map((preset) => (
                                  <button
                                    key={preset.name}
                                    type="button"
                                    onClick={() => setPublishImageUrl(preset.url)}
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-semibold border transition cursor-pointer bg-transparent dark:bg-transparent ${
                                      publishImageUrl === preset.url
                                        ? 'border-amber-500 text-amber-700 dark:text-amber-400 ring-1 ring-amber-500/30'
                                        : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-white/10 dark:text-zinc-400'
                                    }`}
                                  >
                                    {preset.name}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Right Column: Selected template preview */}
                      <div className="space-y-3.5 bg-transparent dark:bg-transparent border border-slate-200 dark:border-white/10 p-5 rounded-lg font-sans">
                        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-2 mb-1.5">
                          <span className="text-sm font-bold text-slate-800 dark:text-zinc-200">Linked Curriculum Syllabus Preview</span>
                          <span className="text-xs bg-transparent border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 px-3.5 py-0.5 rounded font-semibold">
                            Linked Template
                          </span>
                        </div>

                        {!selectedMasterId ? (
                          <div className="p-8 text-center text-sm text-slate-400 dark:text-zinc-500 border border-dashed border-slate-300 dark:border-white/15 rounded-lg bg-transparent dark:bg-transparent">
                            Select a core course to preview its linked duration, curriculum, and target milestones.
                          </div>
                        ) : (() => {
                          const linked = masterCourses.find(m => m.id === selectedMasterId);
                          if (!linked) return null;
                          return (
                            <div className="space-y-4 animate-fade-in font-sans">
                              <div>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <h5 className="text-sm font-bold text-slate-800 dark:text-zinc-200">{linked.name}</h5>
                                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold border bg-transparent dark:bg-transparent ${
                                    publishPaymentMode === 'monthly'
                                      ? 'text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                                      : 'text-amber-700 dark:text-amber-400 border-amber-500/30'
                                  }`}>
                                    {publishPaymentMode === 'monthly' ? (
                                      <>
                                        <Repeat className="w-3 h-3" />
                                        Monthly Payout • ₹{(Number(publishFee) || 0).toLocaleString('en-IN')}/mo
                                      </>
                                    ) : (
                                      <>
                                        <CreditCard className="w-3 h-3" />
                                        One-Shot • ₹{(Number(publishFee) || 0).toLocaleString('en-IN')}
                                      </>
                                    )}
                                  </span>
                                </div>
                                <p className="text-sm text-slate-500 dark:text-zinc-400 leading-relaxed mt-1 whitespace-pre-wrap break-words">{linked.description}</p>
                              </div>

                              {/* Linked Admission Exam Summary */}
                              <div className="p-3 rounded-lg bg-transparent dark:bg-transparent border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  {publishRequiresExam ? (
                                    <FileText className="w-4 h-4 text-amber-500 shrink-0" />
                                  ) : (
                                    <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                                  )}
                                  <div className="text-xs">
                                    <span className="font-bold text-slate-800 dark:text-zinc-200 block">
                                      {publishRequiresExam
                                        ? (publishAdmissionExam?.questions?.length
                                            ? `Admission Exam: ${publishAdmissionExam.questions.length} Custom Questions (${publishAdmissionExam.passingScore ?? 25}% pass)`
                                            : 'Admission Exam: Default Placement Test (4 Questions)')
                                        : 'Admission Exam: Not Required (Direct Enrollment)'}
                                    </span>
                                  </div>
                                </div>
                                {publishRequiresExam && (
                                  <button
                                    type="button"
                                    onClick={() => setExamBuilderTarget('publish')}
                                    className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                                  >
                                    Edit Questions
                                  </button>
                                )}
                              </div>

                              <div className="border-t border-slate-200 dark:border-white/10 pt-4">
                                {(() => {
                                  const isWeeks = linked.durationUnit === 'weeks';
                                  const unitLabel = isWeeks ? 'Weeks' : 'Months';
                                  const singleUnitLabel = isWeeks ? 'Week' : 'Month';
                                  return (
                                    <>
                                      <h6 className="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-2">Milestone Roadmap ({linked.durationMonths || 6} {unitLabel})</h6>
                                      <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                                        {linked.roadmap && linked.roadmap.length > 0 ? (
                                          linked.roadmap.map(rm => (
                                            <div key={rm.month} className="p-3 bg-transparent dark:bg-transparent rounded border border-slate-200 dark:border-white/10">
                                              <div className="text-sm font-bold text-slate-800 dark:text-zinc-200">
                                                {rm.title.toLowerCase().startsWith("month") || rm.title.toLowerCase().startsWith("week") ? rm.title : `${singleUnitLabel} ${rm.month}: ${rm.title}`}
                                              </div>
                                              <div className="text-xs text-slate-600 dark:text-zinc-400 mt-1 leading-snug whitespace-pre-wrap break-words">{rm.description}</div>
                                            </div>
                                          ))
                                        ) : (
                                          <div className="text-sm text-slate-400 italic">No milestones defined in template.</div>
                                        )}
                                      </div>
                                    </>
                                  );
                                })()}
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Unified Footer Controls */}
                    <div className="flex justify-end gap-2.5 border-t border-slate-200/70 dark:border-white/10 pt-4 font-sans">
                      <button
                        type="button"
                        onClick={() => {
                          cancelEditCourse();
                          setShowCourseDashboard(false);
                        }}
                        className="px-4 py-2 bg-transparent hover:bg-slate-200/40 dark:bg-transparent dark:hover:bg-white/10 border border-slate-200 dark:border-white/15 text-slate-700 dark:text-zinc-300 rounded-md text-sm font-medium transition cursor-pointer"
                      >
                        Close Dashboard
                      </button>
                      <button
                        type="submit"
                        disabled={!selectedMasterId}
                        className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-md text-sm font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Publish Course Batch
                      </button>
                    </div>
                  </form>
                )}
                            {/* COURSE BATCHES AND INVENTORY PANEL */}
                <div className="border-t border-slate-200 dark:border-white/10 pt-6 mt-6 font-sans">
                  {/* Consolidated Batches Console */}
                  <div className="space-y-4 font-sans">
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 border-b border-slate-200 dark:border-white/10 pb-4">
                      <div>
                        <h4 className="text-base font-bold text-slate-900 dark:text-zinc-100">
                          {currentUser.role === 'instructor' ? 'Your Assigned Course Batches' : 'Published Course Batches'}
                        </h4>
                        <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
                          {currentUser.role === 'instructor'
                            ? 'Courses assigned to you or published by you.'
                            : 'Manage active or upcoming course cohorts and assign instructors.'}
                        </p>
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto font-sans">
                        {isAdminOrSubAdmin && (
                          <select
                            value={courseInstructorFilter}
                            onChange={e => setCourseInstructorFilter(e.target.value)}
                            className="px-3 py-1.5 text-sm bg-transparent dark:bg-transparent border border-slate-300 dark:border-white/15 rounded-md text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30"
                          >
                            <option value="all">All Instructors</option>
                            <option value="unassigned">Unassigned Only</option>
                            {instructors.map(ins => (
                              <option key={ins.id} value={ins.id}>
                                {ins.name}
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="relative w-full sm:w-64">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 dark:text-zinc-500" />
                          <input
                            type="text"
                            value={courseSearchQuery}
                            onChange={e => setCourseSearchQuery(e.target.value)}
                            placeholder="Filter batches..."
                            className="w-full pl-9 pr-3 py-1.5 text-sm bg-transparent dark:bg-transparent border border-slate-300 dark:border-white/15 rounded-md text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-amber-500/30"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Tabbed filters for Table selection */}
                    <div className="flex border-b border-slate-200 dark:border-white/10 pb-0">
                      <button
                        type="button"
                        onClick={() => setCourseDashboardTab('all')}
                        className={`px-4 py-2 text-sm font-medium border-b-2 transition cursor-pointer ${
                          courseDashboardTab === 'all'
                            ? 'border-amber-500 text-slate-900 dark:text-white font-semibold'
                            : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-300'
                        }`}
                      >
                        All Batches ({visibleDashboardCourses.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setCourseDashboardTab('ongoing')}
                        className={`px-4 py-2 text-sm font-medium border-b-2 transition cursor-pointer ${
                          courseDashboardTab === 'ongoing'
                            ? 'border-amber-500 text-slate-900 dark:text-white font-semibold'
                            : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-300'
                        }`}
                      >
                        Ongoing ({visibleDashboardCourses.filter(c => c.status === 'ongoing').length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setCourseDashboardTab('upcoming')}
                        className={`px-4 py-2 text-sm font-medium border-b-2 transition cursor-pointer ${
                          courseDashboardTab === 'upcoming'
                            ? 'border-amber-500 text-slate-900 dark:text-white font-semibold'
                            : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-300'
                        }`}
                      >
                        Upcoming Admissions ({visibleDashboardCourses.filter(c => c.status === 'upcoming').length})
                      </button>
                    </div>

                    {/* Table View */}
                    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-white/10 bg-transparent dark:bg-transparent">
                      <table className="w-full text-left border-collapse min-w-[820px]">
                        <thead>
                          <tr className="bg-transparent dark:bg-transparent border-b border-slate-200 dark:border-white/10 text-sm font-medium text-slate-600 dark:text-zinc-400">
                            <th className="px-4 py-3">Course Batch / Name</th>
                            <th className="px-4 py-3">Batch Code</th>
                            <th className="px-4 py-3">Payment Mode</th>
                            <th className="px-4 py-3">Assigned Instructors</th>
                            <th className="px-4 py-3 text-center">Status</th>
                            <th className="px-4 py-3 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(() => {
                            const filteredRows = visibleDashboardCourses
                              .filter(c => {
                                if (courseDashboardTab === 'all') return true;
                                return c.status === courseDashboardTab;
                              })
                              .filter(c => {
                                if (!isAdminOrSubAdmin || courseInstructorFilter === 'all') return true;
                                const assignedIds = Array.isArray(c.assignedInstructorIds)
                                  ? c.assignedInstructorIds
                                  : c.createdByInstructorId
                                    ? [c.createdByInstructorId]
                                    : [];
                                if (courseInstructorFilter === 'unassigned') return assignedIds.length === 0;
                                return assignedIds.includes(courseInstructorFilter);
                              })
                              .filter(c => {
                                if (!courseSearchQuery) return true;
                                const q = courseSearchQuery.toLowerCase();
                                return (
                                  c.name.toLowerCase().includes(q) ||
                                  (c.code || '').toLowerCase().includes(q) ||
                                  (c.batchNumber || '').toLowerCase().includes(q) ||
                                  (c.description || '').toLowerCase().includes(q)
                                );
                              });

                            if (filteredRows.length === 0) {
                              return (
                                <tr>
                                  <td colSpan={6} className="py-12 text-center text-slate-400 dark:text-zinc-500">
                                    <div className="flex flex-col items-center justify-center space-y-2">
                                      <div className="w-10 h-10 rounded-full bg-transparent border border-slate-200 dark:border-white/10 flex items-center justify-center">
                                        <GraduationCap className="w-5 h-5 text-slate-400" />
                                      </div>
                                      <span className="text-sm">
                                        {currentUser.role === 'instructor' && visibleDashboardCourses.length === 0
                                          ? 'No courses assigned to you yet. Publish a new course or ask an admin to assign one.'
                                          : 'No batches match the active filter.'}
                                      </span>
                                    </div>
                                  </td>
                                </tr>
                              );
                            }

                            return filteredRows.map(classRow => {
                              const rowIsMonthly = classRow.paymentMode === 'monthly';
                              const rowAssignedIds = Array.isArray(classRow.assignedInstructorIds)
                                ? classRow.assignedInstructorIds
                                : classRow.createdByInstructorId
                                  ? [classRow.createdByInstructorId]
                                  : [];
                              const rowAssignedNames = getInstructorNames(classRow.assignedInstructorIds, classRow.createdByInstructorId);
                              const isAssignOpen = assignPopoverCourseId === classRow.id;

                              return (
                                <tr key={classRow.id} className="border-b border-slate-200 dark:border-white/10 hover:bg-slate-50/10 dark:hover:bg-white/[0.02] text-sm transition-all">
                                  <td className="px-4 py-3.5">
                                    <div>
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span className="font-semibold text-slate-800 dark:text-zinc-200 leading-tight">{classRow.name}</span>
                                        {(classRow.level === 'advanced' || (classRow.prerequisiteCourses && classRow.prerequisiteCourses.length > 0) || classRow.prerequisiteQualification) && (
                                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-transparent text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                                            {classRow.level === 'advanced' ? 'Advanced' : classRow.level || 'Prereqs'}
                                          </span>
                                        )}
                                      </div>
                                      <span className="text-xs text-slate-500 dark:text-zinc-400 block mt-1 line-clamp-1 max-w-md">{classRow.description || 'No custom description attached.'}</span>
                                      {((classRow.prerequisiteCourses && classRow.prerequisiteCourses.length > 0) || classRow.prerequisiteQualification) && (
                                        <span className="text-[10.5px] text-indigo-600 dark:text-indigo-400 font-semibold block mt-0.5">
                                          Prereq: {[...(classRow.prerequisiteCourses || []), classRow.prerequisiteQualification].filter(Boolean).join(' • ')}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3.5">
                                    <div className="flex flex-col items-start gap-1">
                                      <span className="text-xs text-slate-700 dark:text-zinc-300 bg-transparent px-2 py-0.5 rounded border border-slate-200 dark:border-white/10">
                                        {classRow.code || 'COURS-STB'}
                                      </span>
                                      <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                                        Batch {classRow.batchNumber || 'stb_001'}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="px-4 py-3.5">
                                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold border bg-transparent dark:bg-transparent ${
                                      rowIsMonthly
                                        ? 'text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                                        : 'text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-white/10'
                                    }`}>
                                      {rowIsMonthly ? (
                                        <>
                                          <Repeat className="w-3 h-3" />
                                          Monthly (₹{(classRow.fee ?? 14999).toLocaleString('en-IN')}/mo)
                                        </>
                                      ) : (
                                        <>
                                          <CreditCard className="w-3 h-3" />
                                          One-Shot (₹{(classRow.fee ?? 14999).toLocaleString('en-IN')})
                                        </>
                                      )}
                                    </span>
                                    <span className={`block mt-1 text-[10.5px] font-semibold ${
                                      classRow.requiresAdmissionExam === false
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : 'text-amber-600 dark:text-amber-400'
                                    }`}>
                                      {classRow.requiresAdmissionExam === false
                                        ? 'No Admission Exam'
                                        : classRow.admissionExam?.questions?.length
                                          ? `Exam: ${classRow.admissionExam.questions.length} Custom Qs (${classRow.admissionExam.passingScore ?? 25}% pass)`
                                          : 'Exam: Default Placement'}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3.5 relative">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {rowAssignedNames.length === 0 ? (
                                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-transparent text-slate-500 dark:text-zinc-400 border border-slate-200 dark:border-white/10">
                                          Unassigned
                                        </span>
                                      ) : (
                                        rowAssignedNames.map(name => (
                                          <span
                                            key={name}
                                            className="px-2 py-0.5 rounded text-[11px] font-semibold bg-transparent text-emerald-700 dark:text-emerald-400 border border-emerald-500/30"
                                          >
                                            {currentUser.role === 'instructor' && name === currentUser.name ? 'Assigned to you' : name}
                                          </span>
                                        ))
                                      )}
                                      {isAdminOrSubAdmin && onUpdateCourse && (
                                        <button
                                          type="button"
                                          onClick={() => setAssignPopoverCourseId(isAssignOpen ? null : classRow.id)}
                                          className="px-2 py-0.5 rounded text-[11px] font-bold bg-transparent hover:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center gap-1 cursor-pointer transition"
                                        >
                                          <UserCheck className="w-3 h-3" />
                                          <span>Assign</span>
                                          <ChevronDown className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                    {isAdminOrSubAdmin && onUpdateCourse && isAssignOpen && (
                                      <>
                                        <div className="fixed inset-0 z-30" onClick={() => setAssignPopoverCourseId(null)} />
                                        <div className="absolute left-4 top-full mt-1 w-60 bg-white dark:bg-[#0B0C10] border border-slate-200 dark:border-white/15 rounded-xl shadow-xl p-2.5 z-40 space-y-1.5">
                                          <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/10 pb-1.5 mb-1">
                                            <span className="text-[11px] font-bold text-slate-700 dark:text-zinc-200">Assign Instructors</span>
                                            <button
                                              type="button"
                                              onClick={() => setAssignPopoverCourseId(null)}
                                              className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                                            >
                                              <X className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                          {instructors.length === 0 ? (
                                            <p className="text-[11px] text-slate-500 py-2 text-center">No instructors available.</p>
                                          ) : (
                                            <div className="max-h-48 overflow-y-auto space-y-1">
                                              {instructors.map(ins => {
                                                const checked = rowAssignedIds.includes(ins.id);
                                                return (
                                                  <button
                                                    key={ins.id}
                                                    type="button"
                                                    onClick={() => {
                                                      const nextIds = checked
                                                        ? rowAssignedIds.filter(id => id !== ins.id)
                                                        : [...rowAssignedIds, ins.id];
                                                      onUpdateCourse({
                                                        ...classRow,
                                                        assignedInstructorIds: nextIds
                                                      });
                                                    }}
                                                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition ${
                                                      checked
                                                        ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold'
                                                        : 'hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-zinc-300'
                                                    }`}
                                                  >
                                                    <span className="truncate">{ins.name}</span>
                                                    {checked && <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />}
                                                  </button>
                                                );
                                              })}
                                            </div>
                                          )}
                                        </div>
                                      </>
                                    )}
                                  </td>
                                  <td className="px-4 py-3.5 text-center">
                                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold capitalize bg-transparent border ${
                                      classRow.status === 'ongoing'
                                        ? 'text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                                        : classRow.status === 'upcoming'
                                          ? 'text-amber-700 dark:text-amber-400 border-amber-500/30'
                                          : 'border-slate-200 dark:border-white/10 text-zinc-500'
                                    }`}>
                                      {classRow.status}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3.5 text-right">
                                    <div className="flex justify-end gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          startEditCourse(classRow);
                                        }}
                                        className="p-1.5 bg-transparent border border-slate-200/70 dark:border-white/10 hover:bg-slate-100/40 dark:hover:bg-white/10 rounded text-amber-700 dark:text-amber-400 transition cursor-pointer"
                                        title="Configure curriculum parameters"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                      {onDeleteCourse && (
                                        <button
                                          type="button"
                                          onClick={() => setCourseToDelete(classRow)}
                                          className="p-1.5 bg-transparent border border-slate-200/70 dark:border-white/10 hover:bg-rose-500/10 rounded text-rose-500 transition cursor-pointer"
                                          title="Decommission Batch"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            });
                          })()}
                        </tbody>
                      </table>
                    </div>

                    {/* Master Blueprint Catalog */}
                    <div className="pt-6 border-t border-slate-200/70 dark:border-white/10 space-y-4">
                      <div className="flex justify-between items-center">
                        <div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                            <BookOpen className="w-4 h-4 text-amber-500" />
                            Curriculum Blueprints Bank ({visibleDashboardMasters.length})
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                            {currentUser.role === 'instructor'
                              ? 'Curriculum blueprints assigned to or created by you.'
                              : 'Master definitions bank representing established academic syllabus templates.'}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {visibleDashboardMasters
                          .filter(m => {
                            if (!courseSearchQuery) return true;
                            const q = courseSearchQuery.toLowerCase();
                            return m.name.toLowerCase().includes(q) || (m.description || '').toLowerCase().includes(q);
                          })
                          .map(master => {
                            const masterAssignedIds = Array.isArray(master.assignedInstructorIds)
                              ? master.assignedInstructorIds
                              : master.createdByInstructorId
                                ? [master.createdByInstructorId]
                                : [];
                            const masterAssignedNames = getInstructorNames(master.assignedInstructorIds, master.createdByInstructorId);
                            const isMasterAssignOpen = assignPopoverMasterId === master.id;

                            return (
                              <div key={master.id} className="p-4 bg-transparent dark:bg-transparent border border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 rounded-2xl flex flex-col justify-between space-y-3 transition-all duration-200 relative">
                                <div className="flex justify-between items-start gap-4">
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <h5 className="text-xs font-bold text-slate-800 dark:text-zinc-200 leading-snug">{master.name}</h5>
                                      {(master.level === 'advanced' || (master.prerequisiteCourses && master.prerequisiteCourses.length > 0) || master.prerequisiteQualification) && (
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-transparent text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
                                          {master.level === 'advanced' ? 'Advanced' : master.level || 'Prereqs'}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-slate-500 dark:text-zinc-400 font-medium mt-1">
                                      {master.durationMonths || 6} {master.durationUnit === 'weeks' ? 'Weeks' : 'Months'} Duration •{' '}
                                      <span className={master.requiresAdmissionExam === false ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-amber-600 dark:text-amber-400 font-semibold'}>
                                        {master.requiresAdmissionExam === false
                                          ? 'No Exam Needed'
                                          : master.admissionExam?.questions?.length
                                            ? `Exam (${master.admissionExam.questions.length} Qs)`
                                            : 'Default Exam'}
                                      </span>
                                    </p>
                                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1.5 leading-relaxed line-clamp-2">{master.description || 'No course template summary provided.'}</p>
                                    <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
                                      {masterAssignedNames.length === 0 ? (
                                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-transparent text-slate-500 dark:text-zinc-400 border border-slate-200 dark:border-white/10">
                                          Unassigned Template
                                        </span>
                                      ) : (
                                        masterAssignedNames.map(name => (
                                          <span
                                            key={name}
                                            className="px-2 py-0.5 rounded text-[10px] font-semibold bg-transparent text-emerald-700 dark:text-emerald-400 border border-emerald-500/30"
                                          >
                                            {currentUser.role === 'instructor' && name === currentUser.name ? 'Assigned to you' : name}
                                          </span>
                                        ))
                                      )}
                                      {isAdminOrSubAdmin && onUpdateMasterCourse && (
                                        <button
                                          type="button"
                                          onClick={() => setAssignPopoverMasterId(isMasterAssignOpen ? null : master.id)}
                                          className="px-2 py-0.5 rounded text-[10px] font-bold bg-transparent hover:bg-amber-500/10 text-amber-700 dark:text-amber-300 border border-amber-500/30 flex items-center gap-1 cursor-pointer transition"
                                        >
                                          <UserCheck className="w-2.5 h-2.5" />
                                          <span>Assign</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => startEditMasterCourse(master)}
                                      className="p-1.5 bg-transparent border border-slate-200/70 dark:border-white/10 hover:bg-slate-100/40 dark:hover:bg-white/10 rounded-lg text-amber-600 dark:text-amber-400 transition cursor-pointer"
                                      title="Edit Template Description"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    {onDeleteMasterCourse && (
                                      <button
                                        type="button"
                                        onClick={() => setMasterToDelete(master)}
                                        className="p-1.5 bg-transparent border border-slate-200/70 dark:border-white/10 rounded-lg text-rose-500 hover:bg-rose-500/10 dark:hover:bg-red-500/15 transition cursor-pointer"
                                        title="Delete from curriculum bank"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                                {isAdminOrSubAdmin && onUpdateMasterCourse && isMasterAssignOpen && (
                                  <div className="pt-2.5 border-t border-slate-200 dark:border-white/10 space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[10.5px] font-bold text-slate-600 dark:text-zinc-300">Assign Curriculum Instructors</span>
                                      <button
                                        type="button"
                                        onClick={() => setAssignPopoverMasterId(null)}
                                        className="text-[10.5px] font-semibold text-amber-600 dark:text-amber-400 cursor-pointer"
                                      >
                                        Done
                                      </button>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                      {instructors.map(ins => {
                                        const checked = masterAssignedIds.includes(ins.id);
                                        return (
                                          <button
                                            key={ins.id}
                                            type="button"
                                            onClick={() => {
                                              const nextIds = checked
                                                ? masterAssignedIds.filter(id => id !== ins.id)
                                                : [...masterAssignedIds, ins.id];
                                              onUpdateMasterCourse({
                                                ...master,
                                                assignedInstructorIds: nextIds
                                              });
                                            }}
                                            className={`px-2 py-1 rounded-md text-[10.5px] font-semibold border flex items-center gap-1 cursor-pointer transition bg-transparent dark:bg-transparent ${
                                              checked
                                                ? 'border-amber-500 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/30'
                                                : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-zinc-400'
                                            }`}
                                          >
                                            {checked && <Check className="w-2.5 h-2.5 text-amber-600 dark:text-amber-400" />}
                                            <span>{ins.name}</span>
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        {visibleDashboardMasters.length === 0 && (
                          <div className="col-span-full py-8 text-center text-xs text-slate-400 dark:text-zinc-500 border border-dashed border-slate-200 dark:border-white/10 rounded-2xl">
                            {currentUser.role === 'instructor'
                              ? 'No curriculum blueprints assigned to you yet. Click "Define Course Curriculum" to create your own.'
                              : 'No base master courses configured. Click the first tab to register.'}
                          </div>
                        )}
                      </div>
                    </div>

                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>



        {/* Dynamic Class Creator Form */}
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
                className="p-5 rounded-2xl bg-transparent dark:bg-transparent border border-slate-200/80 dark:border-white/10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-end"
              >
                {editingSchedule && (
                  <div className="col-span-full flex items-center justify-between border-b border-slate-200/50 dark:border-white/10 pb-2.5 mb-2">
                    <div className="flex items-center">
                      <h3 className="text-xs font-bold text-slate-800 dark:text-zinc-200">
                        Editing Scheduled Session: <span className="text-amber-600 dark:text-amber-400 font-mono text-[11.5px]">{editingSchedule.title}</span>
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={cancelEditSchedule}
                      className="text-[10.5px] font-semibold text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white transition cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  </div>
                )}
                <div className="space-y-1.5 md:col-span-3">
                  <label className="text-xs font-semibold text-slate-600 dark:text-zinc-300 block font-sans">Session Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Einstein Theory of Relativity"
                    value={title}
                    onChange={e => setTitle(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-transparent dark:bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-zinc-300 block font-sans">Lecturer / Instructor</label>
                  <select
                    value={instructorId}
                    onChange={e => setInstructorId(e.target.value)}
                    required
                    disabled={currentUser.role === 'instructor'}
                    className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-transparent dark:bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/20 disabled:opacity-70 disabled:cursor-not-allowed"
                  >
                    <option value="">Select Instructor</option>
                    {instructors.map(ins => (
                      <option key={ins.id} value={ins.id}>
                        {ins.name} ({ins.specialization})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-zinc-300 block font-sans">Date</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={e => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-transparent dark:bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-zinc-300 block font-sans">Time</label>
                  <input
                    type="time"
                    required
                    value={time}
                    onChange={e => setTime(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-transparent dark:bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-zinc-300 block font-sans">Duration (min)</label>
                  <input
                    type="number"
                    required
                    min={15}
                    value={duration}
                    onChange={e => setDuration(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-transparent dark:bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-zinc-300 block font-sans">Max Students Capacity</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={maxStudents}
                    onChange={e => setMaxStudents(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-transparent dark:bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-zinc-300 block font-sans">Target Student Course</label>
                  <select
                    value={classCourse}
                    onChange={e => {
                      const val = e.target.value;
                      setClassCourse(val);
                      setClassBatch('All'); // Reset batch selection when class/course changes
                    }}
                    className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-transparent dark:bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  >
                    {currentUser.role === 'instructor' ? (
                      uniqueActiveCourseNames.length === 0 ? (
                        <option value="">No Assigned Courses</option>
                      ) : null
                    ) : (
                      <option value="All">All Courses</option>
                    )}
                    {uniqueActiveCourseNames.map(courseName => (
                      <option key={courseName} value={courseName}>{courseName}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-600 dark:text-zinc-300 block font-sans">Target Student Batch</label>
                  <select
                    value={classBatch}
                    onChange={e => setClassBatch(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-transparent dark:bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  >
                    {classCourse === 'All' ? (
                      <>
                        <option value="All">All Batches</option>
                        {Array.from(new Set(visibleDashboardCourses.map(c => c.batchNumber).filter(Boolean))).map(batchNumber => (
                          <option key={batchNumber} value={batchNumber}>{batchNumber}</option>
                        ))}
                      </>
                    ) : (
                      availableBatchesForSelectedCourse.map(batchNumber => (
                        <option key={batchNumber} value={batchNumber}>
                          {batchNumber === 'All' ? 'All Batches of Course' : `Batch ${batchNumber}`}
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="space-y-1.5 lg:col-span-2 md:col-span-2">
                  <label className="text-xs font-semibold text-slate-600 dark:text-zinc-300 block font-sans">Meeting Platform / Classroom Type</label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setMeetingType('own_classroom')}
                      className={`py-2 px-3 text-xs font-semibold rounded-xl border transition-all cursor-pointer text-center ${
                        meetingType === 'own_classroom'
                          ? 'bg-transparent text-amber-600 dark:text-amber-400 border-amber-500/60 font-bold shadow-sm ring-1 ring-amber-500/30'
                          : 'bg-transparent text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                    >
                      Our Own Classroom (Video & Whiteboard)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMeetingType('google_meet');
                        setHasMeetToken(Boolean(getMeetAccessToken()));
                      }}
                      className={`py-2 px-3 text-xs font-semibold rounded-xl border transition-all cursor-pointer text-center ${
                        meetingType === 'google_meet'
                          ? 'bg-transparent text-emerald-600 dark:text-emerald-400 border-emerald-500/60 font-bold shadow-sm ring-1 ring-emerald-500/30'
                          : 'bg-transparent text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                    >
                      Google Meet (Auto-Create Space)
                    </button>
                    <button
                      type="button"
                      onClick={() => setMeetingType('external_link')}
                      className={`py-2 px-3 text-xs font-semibold rounded-xl border transition-all cursor-pointer text-center ${
                        meetingType === 'external_link'
                          ? 'bg-transparent text-amber-600 dark:text-amber-400 border-amber-500/60 font-bold shadow-sm ring-1 ring-amber-500/30'
                          : 'bg-transparent text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                    >
                      Other Meeting Link (External URL or Room)
                    </button>
                  </div>
                </div>

                {meetingType === 'google_meet' ? (
                  <div className="space-y-3 lg:col-span-2 md:col-span-2 p-4 rounded-2xl border border-emerald-500/20 bg-transparent dark:bg-transparent">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                          <Video className="w-3.5 h-3.5 text-emerald-500" /> Google Meet Room Configuration
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          Generate a live Google Meet space directly or paste an existing meet.google.com link.
                        </p>
                      </div>
                      {!hasMeetToken && !getMeetAccessToken() ? (
                        <GoogleSignInButton
                          onClick={handleConnectGoogleForSchedule}
                          loading={isConnectingGoogle}
                          className="h-9 px-3.5 text-xs"
                        />
                      ) : (
                        <div className="flex items-center gap-2">
                          <select
                            value={meetAccessType}
                            onChange={e => setMeetAccessType(e.target.value as MeetAccessType)}
                            className="px-2.5 py-1.5 text-[11px] border border-slate-200 dark:border-white/10 rounded-lg bg-transparent dark:bg-transparent text-slate-800 dark:text-white"
                          >
                            <option value="OPEN">Access: Open</option>
                            <option value="TRUSTED">Access: Trusted</option>
                            <option value="RESTRICTED">Access: Restricted</option>
                          </select>
                          <button
                            type="button"
                            onClick={handleGenerateMeetLink}
                            disabled={isGeneratingMeet}
                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-lg text-[11px] font-bold transition flex items-center gap-1.5 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            {isGeneratingMeet ? 'Generating...' : 'Generate Google Meet Link'}
                          </button>
                        </div>
                      )}
                    </div>

                    {meetGenError && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                        {meetGenError}
                      </p>
                    )}

                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
                        Google Meet URL
                      </label>
                      <input
                        type="url"
                        required
                        placeholder="https://meet.google.com/abc-defg-hij"
                        value={meetingLink}
                        onChange={e => {
                          setMeetingLink(e.target.value);
                          setLocation(e.target.value ? `Google Meet (${e.target.value.split('/').pop()})` : '');
                        }}
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-200 dark:border-white/10 rounded-xl bg-transparent dark:bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>
                  </div>
                ) : meetingType === 'external_link' ? (
                  <div className="space-y-1.5 lg:col-span-2 md:col-span-2">
                    <label className="text-xs font-semibold text-slate-600 dark:text-zinc-300 block font-sans">Meeting Link or Location</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. https://meet.google.com/abc-defg-hij or Lab Room 101"
                      value={meetingLink || location}
                      onChange={e => {
                        setMeetingLink(e.target.value);
                        setLocation(e.target.value);
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-transparent dark:bg-transparent text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5 lg:col-span-2 md:col-span-2">
                    <label className="text-xs font-semibold text-slate-600 dark:text-zinc-300 block font-sans">Classroom Location</label>
                    <input
                      type="text"
                      disabled
                      value="Learnora Integrated Live Classroom"
                      className="w-full px-3 py-2 text-xs border border-slate-200/80 dark:border-white/10 rounded-xl bg-transparent text-slate-500 dark:text-zinc-500 cursor-not-allowed"
                    />
                  </div>
                )}

                 <div className="md:col-span-2 lg:col-span-2 flex justify-end gap-2.5 pt-2">
                  <button
                    type="submit"
                    className="flex-1 py-2 bg-amber-500 hover:bg-amber-600 text-amber-950 rounded-xl text-xs font-bold shadow transition cursor-pointer"
                  >
                    {editingSchedule ? 'Save Lecture Changes' : 'Publish to Classroom Calendar'}
                  </button>
                  {editingSchedule && (
                    <button
                      type="button"
                      onClick={cancelEditSchedule}
                      className="px-4 py-2 bg-transparent hover:bg-slate-200/40 dark:bg-transparent dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-white rounded-xl text-xs font-bold transition cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>

        {!showAddForm && !showCourseDashboard && (
          <>
            {/* Sending / Receiving Tab buttons mimicking Resend.com layout */}
            <div className="flex items-center gap-4 mb-5 border-b border-zinc-100 dark:border-white/5 pb-2.5 font-sans select-none animate-fade-in">
          <button
            type="button"
            onClick={() => setStatusFilter('completed')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              statusFilter === 'completed'
                ? 'bg-[#f4f4f5] dark:bg-white/[0.08] text-slate-900 dark:text-zinc-100 font-bold'
                : 'text-slate-500 hover:text-slate-850 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            Completed Classes
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-4 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-[#f4f4f5] dark:bg-white/[0.08] text-slate-900 dark:text-zinc-100 font-bold'
                : 'text-slate-500 hover:text-slate-850 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            All Sessions History
          </button>
        </div>

        {/* Universal Filter Toolbar mimicking Resend.com layout */}
        <div className="flex flex-nowrap items-center gap-2 mb-6 font-sans overflow-x-auto pb-1">
          <div className="relative min-w-[140px] flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search schedules..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-200/40 dark:border-white/5 bg-[#f4f4f5]/60 dark:bg-zinc-900/40 rounded-xl text-slate-900 dark:text-gray-150 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          {/* Subject Filter */}
          <select
            value={subjectFilter}
            onChange={e => setSubjectFilter(e.target.value)}
            className="shrink-0 max-w-[130px] truncate px-2.5 py-2 text-xs bg-[#f4f4f5]/60 dark:bg-zinc-900/40 border border-slate-200/40 dark:border-white/5 rounded-xl text-slate-650 dark:text-zinc-300 focus:outline-none focus:ring-2 focus:ring-amber-500/20 cursor-pointer font-medium font-sans"
          >
            <option value="all">All Subjects</option>
            <option value="Physics">Physics</option>
            <option value="Mathematics">Mathematics</option>
            <option value="Coding">Coding</option>
            <option value="Logic">Logic</option>
            <option value="Biology">Biology</option>
          </select>

          {/* Instructor Filter (Admins/Sub-Admins only) */}
          {['admin', 'sub-admin'].includes(currentUser.role) && (
            <select
              value={instructorFilter}
              onChange={e => setInstructorFilter(e.target.value)}
              className="shrink-0 max-w-[140px] truncate px-2.5 py-2 text-xs bg-[#f4f4f5]/60 dark:bg-zinc-900/40 border border-slate-200/40 dark:border-white/5 rounded-xl text-slate-650 dark:text-zinc-300 focus:outline-none focus:ring-2 focus:ring-amber-500/20 cursor-pointer font-medium font-sans"
            >
              <option value="all">All Lecturers</option>
              {instructors.map(ins => (
                <option key={ins.id} value={ins.id}>
                  {ins.name}
                </option>
              ))}
            </select>
          )}

          {/* Fine status selection */}
          <select
            value={statusFilter}
            onChange={e => setStatusFilter(e.target.value as 'all' | 'completed' | 'cancelled')}
            className="shrink-0 max-w-[125px] truncate px-2.5 py-2 text-xs bg-[#f4f4f5]/60 dark:bg-zinc-900/40 border border-slate-200/40 dark:border-white/5 rounded-xl text-slate-650 dark:text-zinc-300 focus:outline-none focus:ring-2 focus:ring-amber-500/20 cursor-pointer font-medium font-sans"
          >
            <option value="all">Any Status</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          {/* Course Filter */}
          <select
            value={courseFilter}
            onChange={e => {
              setCourseFilter(e.target.value);
              setBatchFilter('all'); // Reset batch filter when changing active course filters
            }}
            className="shrink-0 max-w-[165px] truncate px-2.5 py-2 text-xs bg-[#f4f4f5]/60 dark:bg-zinc-900/40 border border-slate-200/40 dark:border-white/5 rounded-xl text-slate-650 dark:text-zinc-300 focus:outline-none focus:ring-2 focus:ring-amber-500/20 cursor-pointer font-medium font-sans"
          >
            <option value="all">All Active Courses</option>
            {Array.from(new Set(visibleDashboardCourses.filter(c => c.status !== 'completed').map(c => c.name))).map(courseName => (
              <option key={courseName} value={courseName}>{courseName}</option>
            ))}
          </select>

          {/* Batch Filter */}
          <select
            value={batchFilter}
            onChange={e => setBatchFilter(e.target.value)}
            className="shrink-0 max-w-[125px] truncate px-2.5 py-2 text-xs bg-[#f4f4f5]/60 dark:bg-zinc-900/40 border border-slate-200/40 dark:border-white/5 rounded-xl text-slate-650 dark:text-zinc-300 focus:outline-none focus:ring-2 focus:ring-amber-500/20 cursor-pointer font-medium font-sans"
          >
            <option value="all">All Batches</option>
            {courseFilter === 'all' ? (
              Array.from(new Set(visibleDashboardCourses.map(c => c.batchNumber).filter(Boolean))).map(batchNumber => (
                <option key={batchNumber} value={batchNumber}>Batch {batchNumber}</option>
              ))
            ) : (
              Array.from(new Set(visibleDashboardCourses.filter(c => c.name === courseFilter).map(c => c.batchNumber).filter(Boolean))).map(batchNumber => (
                <option key={batchNumber} value={batchNumber}>Batch {batchNumber}</option>
              ))
            )}
          </select>

          {/* Export data button replicating the download button */}
          <button
            type="button"
            onClick={() => {
              const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(filteredSchedules, null, 2));
              const downloadAnchor = document.createElement('a');
              downloadAnchor.setAttribute('href', dataStr);
              downloadAnchor.setAttribute('download', 'class_schedule_export.json');
              document.body.appendChild(downloadAnchor);
              downloadAnchor.click();
              downloadAnchor.remove();
            }}
            className="shrink-0 p-2 bg-[#f4f4f5]/60 dark:bg-zinc-900/40 border border-slate-200/40 dark:border-white/5 rounded-xl text-slate-500 hover:text-slate-800 dark:text-gray-400 dark:hover:text-white transition cursor-pointer flex items-center justify-center"
            title="Export Current Timetable"
          >
            <Download className="w-4 h-4" />
          </button>
        </div>

        {/* Schedules Grid / List styled like Vercel Deployments layout */}
        <div className="space-y-3 animate-fade-in font-sans">
          {filteredSchedules.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-400 font-sans border border-dashed border-slate-200 dark:border-white/5 rounded-2xl bg-slate-50/50 dark:bg-[#070708]/50">
              No active classes found matching the parameters.
            </div>
          ) : (
            <div className="border border-slate-200/60 dark:border-white/5 rounded-xl bg-white dark:bg-[#070708] overflow-hidden divide-y divide-slate-100 dark:divide-white/5 shadow-xs">
              {filteredSchedules.map(cl => {
                const fullCapacity = cl.enrolledStudentIds.length >= cl.maxStudents;
                const isUserEnrolledVal = isEnrolled(cl);
                const classStart = new Date(`${cl.date}T${cl.time}`);
                const now = new Date();
                const timeDiffMinutes = (classStart.getTime() - now.getTime()) / (1000 * 60);
                const isTimeOver = -timeDiffMinutes > Number(cl.duration);

                return (
                  <div
                    key={cl.id}
                    className="flex flex-col md:flex-row md:items-center justify-between gap-1.5 md:gap-4 px-3 py-2.5 md:px-5 md:py-4 hover:bg-slate-50/50 dark:hover:bg-white/[0.01] transition duration-150 text-xs group"
                  >
                    {/* Line 1 on mobile: Title, status, tags, instructor, and mobile avatars inline */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0 flex-1 md:mr-4">
                      {(() => {
                        const displayStatus = (cl.status === 'scheduled' && isTimeOver) ? 'completed' : cl.status;
                        return (
                          <>
                            <span className={`font-bold text-slate-950 dark:text-white text-[13px] md:text-[14px] truncate max-w-full ${displayStatus === 'completed' ? 'opacity-65 line-through decoration-slate-400/55' : ''}`} title={cl.title}>
                              {cl.title}
                            </span>

                            <span className={`text-[10.5px] md:text-[11px] font-semibold whitespace-nowrap py-0.5 bg-transparent ${
                              displayStatus === 'scheduled'
                                ? 'text-slate-500 dark:text-zinc-400'
                                : displayStatus === 'completed'
                                  ? 'text-blue-600 dark:text-blue-400'
                                  : 'text-rose-600 dark:text-rose-400'
                            }`}>
                              {displayStatus === 'scheduled' ? 'Ready' : displayStatus === 'completed' ? 'Completed' : 'Cancelled'}
                            </span>
                          </>
                        );
                      })()}

                      {cl.course && cl.course !== 'All' ? (
                        <div className={`px-2 py-0.5 rounded-full text-[10px] font-semibold flex items-center border tracking-tight whitespace-nowrap ${
                          isUserEnrolledVal
                            ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-500/10'
                            : 'bg-slate-50 dark:bg-[#0c0c0e] text-slate-600 dark:text-zinc-300 border-slate-200 dark:border-white/10'
                        }`}>
                          {cl.course}
                          {isUserEnrolledVal && (
                            <span className="ml-1 text-[8.5px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">Enrolled</span>
                          )}
                        </div>
                      ) : isUserEnrolledVal ? (
                        <div className="px-2 py-0.5 rounded-full text-[10px] font-semibold flex items-center border tracking-tight whitespace-nowrap bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-500/10">
                          Enrolled
                        </div>
                      ) : null}

                      {cl.batch && cl.batch !== 'All' && (
                        <div className="px-2 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1 border border-purple-200/50 bg-purple-500/10 text-purple-600 dark:text-purple-400 dark:border-purple-500/10 tracking-tight whitespace-nowrap">
                          Batch: {cl.batch}
                        </div>
                      )}

                      {(cl.classNotes?.trim() || (cl.classNotesAttachments && cl.classNotesAttachments.length > 0)) && (
                        <div className="py-0.5 bg-transparent text-[10px] font-semibold flex items-center gap-1 text-emerald-700 dark:text-emerald-400 tracking-tight whitespace-nowrap">
                          <FileText className="w-3 h-3 shrink-0" /> Notes Posted
                        </div>
                      )}

                      <div className="flex items-center gap-1 text-[10.5px] md:text-[11px] text-slate-500 dark:text-zinc-400 font-medium whitespace-nowrap md:ml-auto">
                        <GitCommit className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
                        <span className="text-[10.5px] md:text-[11.5px]">{cl.instructorName || 'Unassigned'}</span>
                      </div>

                      {/* Mobile compact avatars inline with Line 1 so Line 2 stays one clean horizontal row */}
                      <div className="flex md:hidden items-center -space-x-1.5 ml-auto shrink-0">
                        <div
                          className="w-5 h-5 rounded-full border border-white dark:border-[#070708] bg-amber-500 text-white flex items-center justify-center font-bold text-[9px] uppercase shadow-xs select-none"
                          title={`Instructor: ${cl.instructorName}`}
                        >
                          {(cl.instructorName || 'U')[0]}
                        </div>
                        <div
                          className="w-5 h-5 rounded-full border border-white dark:border-[#070708] bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 flex items-center justify-center text-[9px] font-bold shadow-xs select-none"
                          title={`${cl.enrolledStudentIds.length} enrolled / max ${cl.maxStudents}`}
                        >
                          {cl.enrolledStudentIds.length}
                        </div>
                      </div>
                    </div>

                    {/* Line 2 on mobile: Date/Time on left, Actions on right */}
                    <div className="flex flex-wrap items-center justify-between md:justify-end gap-x-2 gap-y-1.5 w-full md:w-auto md:flex-shrink-0">
                      <div className="flex items-center gap-1.5 md:flex-col md:items-end md:gap-0 text-left md:text-right whitespace-nowrap shrink-0">
                        <span className="text-[10.5px] md:text-[11px] font-bold text-slate-700 dark:text-zinc-300 whitespace-nowrap">
                          {cl.date}
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-zinc-400 font-sans md:mt-0.5 flex items-center gap-0.5 md:gap-1 whitespace-nowrap">
                          <Clock className="w-2.5 h-2.5 md:w-3 md:h-3 shrink-0" />
                          {cl.time} ({cl.duration}m)
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {/* Desktop Instructor Avatar with letter initials + student counter bubble */}
                        <div className="hidden md:flex items-center -space-x-1.5 shrink-0">
                          <div 
                            className="w-6.5 h-6.5 rounded-full border border-white dark:border-[#070708] bg-amber-500 text-white flex items-center justify-center font-bold text-[10px] uppercase shadow-xs select-none"
                            title={`Instructor: ${cl.instructorName}`}
                          >
                            {(cl.instructorName || 'U')[0]}
                          </div>
                          <div 
                            className="w-6.5 h-6.5 rounded-full border border-white dark:border-[#070708] bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-400 flex items-center justify-center text-[10px] font-bold shadow-xs select-none"
                            title={`${cl.enrolledStudentIds.length} enrolled / max ${cl.maxStudents}`}
                          >
                            {cl.enrolledStudentIds.length}
                          </div>
                        </div>

                        {/* Vercel-style Actions */}
                        <div className="flex items-center gap-1.5 md:gap-2">
                          {cl.status === 'scheduled' && !isTimeOver && (
                            <div className="flex items-center gap-1.5 md:gap-2">
                              {((['admin', 'sub-admin'].includes(currentUser.role)) || (currentUser.role === 'instructor' && currentUser.id === cl.instructorId)) ? (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {cl.meetingType === 'own_classroom' ? (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (onJoinClassroom) onJoinClassroom(cl);
                                      }}
                                      className="px-2.5 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-[10.5px] font-bold transition flex items-center gap-1 cursor-pointer font-sans active:scale-95 shadow-sm whitespace-nowrap"
                                      title="Launch integrated video classroom"
                                    >
                                      <Video className="w-3.5 h-3.5" /> Host Class
                                    </button>
                                  ) : cl.meetingLink ? (
                                    <>
                                      <a
                                        href={cl.meetingLink.startsWith('http') ? cl.meetingLink : `https://${cl.meetingLink}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        onClick={(e) => e.stopPropagation()}
                                        className={`px-2.5 py-1.5 ${
                                          cl.meetingType === 'google_meet' || cl.meetingLink.includes('meet.google.com')
                                            ? 'bg-emerald-600 hover:bg-emerald-700'
                                            : 'bg-blue-500 hover:bg-blue-600'
                                        } text-white rounded-lg text-[10.5px] font-bold transition flex items-center gap-1 cursor-pointer font-sans active:scale-95 shadow-sm whitespace-nowrap`}
                                        title={cl.meetingType === 'google_meet' ? 'Start Google Meet conference' : 'Start external video conference link'}
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" /> {cl.meetingType === 'google_meet' || cl.meetingLink.includes('meet.google.com') ? 'Start Meet' : 'Start Link'}
                                      </a>
                                      {onInspectGoogleMeet && (cl.meetingType === 'google_meet' || cl.meetingLink.includes('meet.google.com')) && (
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            onInspectGoogleMeet(cl.meetSpaceName || cl.meetCode || cl.meetingLink || '');
                                          }}
                                          className="px-2 py-1.5 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 rounded-lg text-[10.5px] font-bold transition flex items-center gap-1 cursor-pointer font-sans whitespace-nowrap"
                                          title="Manage Google Meet Space Settings"
                                        >
                                          <Settings className="w-3 h-3" /> Meet Settings
                                        </button>
                                      )}
                                    </>
                                  ) : null}

                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      startEditSchedule(cl);
                                    }}
                                    className="px-2 py-1 bg-amber-500/10 hover:bg-amber-500/20 text-amber-600 dark:text-amber-400 rounded-lg text-[10.5px] font-bold transition flex items-center gap-1 cursor-pointer font-sans whitespace-nowrap"
                                    title="Edit session details"
                                  >
                                    <Pencil className="w-3 h-3" /> Edit
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onUpdateStatus(cl.id, 'completed');
                                    }}
                                    className="px-2 py-1 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 rounded-lg text-[10.5px] font-bold transition flex items-center gap-0.5 cursor-pointer font-sans whitespace-nowrap"
                                    title="Mark completed"
                                  >
                                    ✓ Done
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onUpdateStatus(cl.id, 'cancelled');
                                    }}
                                    className="px-2 py-1 bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 rounded-lg text-[10.5px] font-bold transition flex items-center gap-0.5 cursor-pointer font-sans whitespace-nowrap"
                                    title="Cancel session"
                                  >
                                    ✕ Cancel
                                  </button>
                                </div>
                              ) : currentUser.role === 'student' ? (
                                isTimeOver ? null : (
                                  <div className="flex items-center gap-1.5">
                                    {isUserEnrolledVal && (
                                      cl.meetingType === 'own_classroom' ? (
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            if (onJoinClassroom) onJoinClassroom(cl);
                                          }}
                                          className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-lg text-[11px] font-bold transition active:scale-95 cursor-pointer flex items-center gap-1 shadow-sm whitespace-nowrap"
                                        >
                                          <Video className="w-3.5 h-3.5 animate-pulse" /> Join Live Classroom
                                        </button>
                                      ) : cl.meetingLink ? (
                                        <a
                                          href={cl.meetingLink.startsWith('http') ? cl.meetingLink : `https://${cl.meetingLink}`}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={(e) => e.stopPropagation()}
                                          className={`px-3 py-1.5 ${
                                            cl.meetingType === 'google_meet' || cl.meetingLink.includes('meet.google.com')
                                              ? 'bg-emerald-600 hover:bg-emerald-700'
                                              : 'bg-blue-500 hover:bg-blue-600'
                                          } text-white rounded-lg text-[11px] font-bold transition active:scale-95 cursor-pointer flex items-center gap-1 shadow-sm whitespace-nowrap`}
                                        >
                                          <ExternalLink className="w-3.5 h-3.5" /> {cl.meetingType === 'google_meet' || cl.meetingLink.includes('meet.google.com') ? 'Join Google Meet' : 'Open Class Link'}
                                        </a>
                                      ) : null
                                    )}

                                    <button
                                      onClick={(e) => {
                                        if (isUserEnrolledVal) return;
                                        e.stopPropagation();
                                        onSelfEnroll(cl.id);
                                      }}
                                      disabled={isUserEnrolledVal || fullCapacity}
                                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                                        isUserEnrolledVal
                                          ? 'bg-slate-100 dark:bg-white/5 text-slate-400 dark:text-zinc-500 cursor-default'
                                          : fullCapacity
                                            ? 'bg-slate-100 text-slate-400 cursor-not-allowed dark:bg-white/5'
                                            : 'bg-amber-500 hover:bg-amber-600 text-amber-950 active:scale-95'
                                      }`}
                                    >
                                      {isUserEnrolledVal ? 'Enrolled ✓' : fullCapacity ? 'Full' : 'Enroll & Join'}
                                    </button>
                                  </div>
                                )
                              ) : null}
                            </div>
                          )}

                          {(cl.status === 'completed' || (cl.status === 'scheduled' && isTimeOver)) && (
                            <div className="flex items-center gap-1.5 md:gap-2 whitespace-nowrap">
                              <span className="hidden md:inline-block px-1.5 py-1 bg-transparent text-blue-600 dark:text-blue-400 text-[10px] font-bold uppercase tracking-wider select-none whitespace-nowrap">
                                Completed
                              </span>

                              {['admin', 'sub-admin'].includes(currentUser.role) || (currentUser.role === 'instructor' && currentUser.id === cl.instructorId) ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setNotesModalClass(cl);
                                    }}
                                    className={`px-1 md:px-1.5 py-1 bg-transparent rounded-lg text-[10px] md:text-[10.5px] font-bold transition flex items-center gap-1 cursor-pointer font-sans whitespace-nowrap shrink-0 ${
                                      cl.classNotes?.trim() || (cl.classNotesAttachments && cl.classNotesAttachments.length > 0)
                                        ? 'text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300'
                                        : 'text-slate-900 hover:text-slate-700 dark:text-white dark:hover:text-slate-200'
                                    }`}
                                    title="Add or edit post-class notes for students"
                                  >
                                    <FileText className="w-3 h-3 md:w-3.5 md:h-3.5 shrink-0" />
                                    {cl.classNotes?.trim() || (cl.classNotesAttachments && cl.classNotesAttachments.length > 0) ? 'Edit Notes' : 'Add Notes'}
                                  </button>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedAttendanceClassId(cl.id);
                                    }}
                                    className="px-1 md:px-1.5 py-1 bg-transparent text-indigo-600 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 rounded-lg text-[10px] md:text-[10.5px] font-bold transition flex items-center gap-1 cursor-pointer font-sans whitespace-nowrap shrink-0"
                                    title="Manage attendance records for this completed session"
                                  >
                                    <Users className="w-3 h-3 md:w-3.5 md:h-3.5 shrink-0" /> Attendance Sheet
                                  </button>
                                </>
                              ) : currentUser.role === 'student' ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setNotesModalClass(cl);
                                    }}
                                    className="px-2 py-1 bg-slate-900 hover:bg-slate-800 text-white dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 rounded-lg text-[10px] md:text-[10.5px] font-bold transition flex items-center gap-1 cursor-pointer font-sans whitespace-nowrap shrink-0"
                                    title="Open class workspace and instructor notes"
                                  >
                                    <BookOpen className="w-3 h-3 md:w-3.5 md:h-3.5 shrink-0" /> View Notes
                                  </button>
                                  {(() => {
                                    const record = (progressRecords || []).find(r => r.studentId === currentUser.id && r.classId === cl.id);
                                    if (record) {
                                      if (record.attendanceStatus === 'present') {
                                        return (
                                          <span className="px-1.5 py-1 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 rounded-md text-[10px] font-bold border border-emerald-500/15 dark:border-emerald-500/10 uppercase tracking-wider whitespace-nowrap">
                                            ✓ Present
                                          </span>
                                        );
                                      } else if (record.attendanceStatus === 'absent') {
                                        return (
                                          <span className="px-1.5 py-1 bg-rose-500/10 text-rose-600 dark:text-rose-400 rounded-md text-[10px] font-bold border border-rose-500/15 dark:border-rose-500/10 uppercase tracking-wider whitespace-nowrap">
                                            ❌ Absent
                                          </span>
                                        );
                                      } else {
                                        return (
                                          <span className="px-1.5 py-1 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-md text-[10px] font-bold border border-amber-500/15 dark:border-amber-500/10 uppercase tracking-wider whitespace-nowrap">
                                            ⚪ Excused
                                          </span>
                                        );
                                      }
                                    } else {
                                      return (
                                        <span className="px-1.5 py-1 bg-rose-500/10 text-rose-600 dark:text-rose-400 rounded-md text-[10px] font-bold border border-rose-500/15 dark:border-rose-500/10 uppercase tracking-wider whitespace-nowrap">
                                          ❌ Absent
                                        </span>
                                      );
                                    }
                                  })()}
                                </>
                              ) : null}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
          </>
        )}
      </div>

      <AnimatePresence>
        {courseToDelete && (
          <motion.div
            key="schedule-delete-course-modal"
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          >
            <motion.div
              {...MODAL_SPRING_MOTION}
              className="w-full max-w-sm bg-white dark:bg-[#070708] border border-slate-200/80 dark:border-white/10 rounded-3xl p-6 shadow-2xl space-y-4"
            >
              <h3 className="text-base font-sans font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-500" /> Decommission Course?
              </h3>
              <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed">
                Are you sure you want to decommission and delete <span className="font-bold text-slate-900 dark:text-white">{courseToDelete.name}</span>? This will remove it from admission listings.
              </p>
              <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-white/5">
                <button
                  onClick={() => setCourseToDelete(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-body/50 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (onDeleteCourse) onDeleteCourse(courseToDelete.id);
                    setCourseToDelete(null);
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-500 hover:bg-rose-600 rounded-xl transition cursor-pointer"
                >
                  Confirm Delete
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {batchToDelete && (
          <motion.div
            key="schedule-delete-batch-modal"
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          >
            <motion.div
              {...MODAL_SPRING_MOTION}
              className="w-full max-w-sm bg-white dark:bg-[#070708] border border-slate-200/80 dark:border-white/10 rounded-3xl p-6 shadow-2xl space-y-4"
            >
              <h3 className="text-base font-sans font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-500" /> Delete Batch?
              </h3>
              <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed">
                Are you sure you want to unregister and decommission <span className="font-bold text-slate-900 dark:text-white">{batchToDelete.name}</span>?
              </p>
               <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-white/5">
                <button
                  onClick={() => setBatchToDelete(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-body/50 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (onDeleteBatch) onDeleteBatch(batchToDelete.id);
                    setBatchToDelete(null);
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-500 hover:bg-rose-600 rounded-xl transition cursor-pointer"
                >
                  Confirm Delete
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {masterToDelete && (
          <motion.div
            key="schedule-delete-master-modal"
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          >
            <motion.div
              {...MODAL_SPRING_MOTION}
              className="w-full max-w-sm bg-white dark:bg-[#070708] border border-slate-200/80 dark:border-white/10 rounded-3xl p-6 shadow-2xl space-y-4"
            >
              <h3 className="text-base font-sans font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-red-500" /> Delete Curriculum Template?
              </h3>
              <p className="text-xs text-slate-600 dark:text-gray-400 leading-relaxed">
                Are you sure you want to delete the base course curriculum template for <span className="font-bold text-slate-900 dark:text-white">{masterToDelete.name}</span>? This will remove it from the Curriculum Bank.
              </p>
               <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-white/5 font-sans">
                <button
                  type="button"
                  onClick={() => setMasterToDelete(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-body/50 rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onDeleteMasterCourse) onDeleteMasterCourse(masterToDelete.id);
                    setMasterToDelete(null);
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-500 hover:bg-rose-600 rounded-xl transition cursor-pointer"
                >
                  Confirm Delete
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Attendance Management Modal */}
      {typeof document !== 'undefined' && createPortal(
      <AnimatePresence>
        {selectedAttendanceClassId && (() => {
          const cl = schedules.find(s => s.id === selectedAttendanceClassId);
          if (!cl) return null;

          const attendanceStudentsList = students.filter(u => {
            const isExplicitlyEnrolled = cl.enrolledStudentIds?.includes(u.id);
            const isMyCourse = cl.course && u.course && cl.course.toLowerCase() === u.course.toLowerCase();
            const isAllCourse = !cl.course || cl.course === 'All';
            const matchesCourse = isMyCourse || isAllCourse || isExplicitlyEnrolled;

            const isMyBatch = cl.batch && u.batch && cl.batch.toLowerCase() === u.batch.toLowerCase();
            const isAllBatch = !cl.batch || cl.batch === 'All';
            const matchesBatch = isMyBatch || isAllBatch || isExplicitlyEnrolled;

            return matchesCourse && matchesBatch;
          });

          const filteredAttendanceStudents = attendanceStudentsList.filter(s => 
            s.name.toLowerCase().includes(attendanceSearchQuery.toLowerCase()) || 
            (s.email || '').toLowerCase().includes(attendanceSearchQuery.toLowerCase()) ||
            (s.batch || '').toLowerCase().includes(attendanceSearchQuery.toLowerCase())
          );

          // Calculate stats
          const totalPresent = Object.values(localAttendance).filter(v => v === 'present').length;
          const totalAbsent = Object.values(localAttendance).filter(v => v === 'absent').length;
          const totalExcused = Object.values(localAttendance).filter(v => v === 'excused').length;

          return (
            <motion.div
              key={cl.id}
              {...MODAL_BACKDROP_MOTION}
              className="fixed inset-0 z-[120] flex items-center justify-center p-2.5 sm:p-4 bg-black/60 backdrop-blur-xs env-modal-container overflow-y-auto font-sans"
            >
              <motion.div
                {...MODAL_SPRING_MOTION}
                className="w-full max-w-2xl bg-white dark:bg-[#070708] border border-slate-200/80 dark:border-white/10 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col my-auto max-h-[88dvh] sm:max-h-[85vh]"
              >
              {/* Modal Header */}
              <div className="p-3.5 sm:p-6 border-b border-slate-100 dark:border-white/5 bg-transparent">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">Roll Call Attendance</span>
                    <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                      {cl.title}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-slate-500 dark:text-zinc-400 mt-1 font-normal not-italic leading-relaxed">
                      Syllabus Topic: <span className="font-medium text-slate-700 dark:text-zinc-300">{cl.subject}</span> • Target Course: <span className="font-medium text-slate-700 dark:text-zinc-300">{cl.course || 'All'}</span> • Batch: <span className="font-medium text-slate-700 dark:text-zinc-300">{cl.batch || 'All'}</span>
                    </p>
                  </div>
                  <button 
                    onClick={() => setSelectedAttendanceClassId(null)}
                    className="p-1.5 bg-transparent hover:bg-transparent rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 transition shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Stats row */}
                <div className="grid grid-cols-4 divide-x divide-slate-100 dark:divide-white/5 mt-3 sm:mt-4 bg-transparent py-2 px-1 sm:p-3 rounded-xl sm:rounded-2xl border border-slate-200/50 dark:border-white/5">
                  <div className="text-center px-1">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">Total</p>
                    <p className="text-sm font-semibold text-slate-800 dark:text-zinc-200 mt-0.5">{attendanceStudentsList.length}</p>
                  </div>
                  <div className="text-center px-1">
                    <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">Present</p>
                    <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">{totalPresent}</p>
                  </div>
                  <div className="text-center px-1">
                    <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">Absent</p>
                    <p className="text-sm font-semibold text-rose-600 dark:text-rose-400 mt-0.5">{totalAbsent}</p>
                  </div>
                  <div className="text-center px-1">
                    <p className="text-[11px] font-medium text-amber-600 dark:text-amber-400">Excused</p>
                    <p className="text-sm font-semibold text-amber-600 dark:text-amber-400 mt-0.5">{totalExcused}</p>
                  </div>
                </div>
              </div>

              {/* Attendance Search bar */}
              <div className="px-3.5 py-2.5 sm:px-6 sm:py-3 border-b border-slate-100 dark:border-white/5 bg-transparent">
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Search className="w-3.5 h-3.5" />
                  </span>
                  <input
                    type="text"
                    value={attendanceSearchQuery}
                    onChange={(e) => setAttendanceSearchQuery(e.target.value)}
                    placeholder="Search enrolled students..."
                    className="w-full pl-9 pr-4 py-1.5 text-xs font-normal text-slate-900 bg-transparent focus:bg-transparent dark:text-white dark:bg-transparent border border-slate-200 dark:border-zinc-800 focus:outline-none focus:ring-1 focus:ring-indigo-500 rounded-xl transition duration-150"
                  />
                </div>
              </div>

              {/* Student Roster List */}
              <div className="flex-1 overflow-y-auto p-3.5 sm:p-6 space-y-2.5 sm:space-y-3 bg-transparent">
                {filteredAttendanceStudents.length === 0 ? (
                  <div className="text-center py-8 text-slate-400">
                    <Users className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-xs font-normal">No active students found matching search filters.</p>
                  </div>
                ) : (
                  filteredAttendanceStudents.map((st) => {
                    const currentStatus = localAttendance[st.id] || 'absent';
                    const hasJoinedActiveSession = (progressRecords || []).some(
                      r => r.studentId === st.id && r.classId === selectedAttendanceClassId && r.attendanceStatus === 'present'
                    );

                    return (
                      <div 
                        key={st.id} 
                        className="flex items-start justify-between gap-2.5 sm:gap-4 p-3 bg-transparent rounded-xl sm:rounded-2xl border border-slate-200/60 dark:border-zinc-800/60 transition duration-150 animate-fadeIn"
                      >
                        {/* Student metadata */}
                        <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
                          <div className="w-8 h-8 shrink-0 rounded-full bg-[#1e1e24] dark:bg-zinc-800 border border-slate-200 dark:border-white/10 flex items-center justify-center font-semibold text-xs text-white uppercase shadow-xs">
                            {st.name[0]}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center flex-wrap gap-x-1.5 gap-y-0.5">
                              <span className="text-[13px] font-medium text-slate-900 dark:text-zinc-100 truncate">{st.name}</span>
                              {hasJoinedActiveSession && (
                                <span className="px-1 py-0.5 bg-transparent text-emerald-600 dark:text-emerald-400 rounded-md text-[10px] font-medium whitespace-nowrap">
                                  Joined Live Link
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 font-normal leading-snug mt-0.5">
                              Batch: <span className="text-slate-700 dark:text-zinc-300">{st.batch || 'N/A'}</span> • Course: <span className="text-slate-700 dark:text-zinc-300">{st.course || 'N/A'}</span>
                            </p>
                          </div>
                        </div>

                        {/* Top-right dynamic status selector */}
                        <div className="relative shrink-0 self-start">
                          <select
                            aria-label={`Attendance status for ${st.name}`}
                            value={currentStatus}
                            onChange={(e) =>
                              setLocalAttendance(prev => ({
                                ...prev,
                                [st.id]: e.target.value as 'present' | 'absent' | 'excused',
                              }))
                            }
                            className={`appearance-none bg-transparent pr-4 pl-1 py-0.5 text-xs font-medium rounded-md cursor-pointer focus:outline-none text-right ${
                              currentStatus === 'present'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : currentStatus === 'absent'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-amber-600 dark:text-amber-400'
                            }`}
                          >
                            <option value="present" className="text-emerald-600 bg-white dark:bg-zinc-900">Present</option>
                            <option value="absent" className="text-rose-600 bg-white dark:bg-zinc-900">Absent</option>
                            <option value="excused" className="text-amber-600 bg-white dark:bg-zinc-900">Excused</option>
                          </select>
                          <ChevronDown
                            className={`w-3 h-3 pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 ${
                              currentStatus === 'present'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : currentStatus === 'absent'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-amber-600 dark:text-amber-400'
                            }`}
                          />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Modal footer */}
              <div className="px-3.5 py-3 sm:px-6 sm:py-4 border-t border-slate-100 dark:border-white/5 bg-transparent flex items-center justify-end gap-2.5 sm:gap-3 font-sans">
                <button
                  type="button"
                  onClick={() => setSelectedAttendanceClassId(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 bg-transparent hover:text-slate-900 dark:hover:text-white rounded-xl transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onSaveClassAttendance) {
                      onSaveClassAttendance(
                        selectedAttendanceClassId,
                        Object.entries(localAttendance).map(([studId, status]) => ({ studentId: studId, status: status as 'present' | 'absent' | 'excused' }))
                      );
                    }
                    setSelectedAttendanceClassId(null);
                  }}
                  className="flex-1 sm:flex-initial px-4 sm:px-5 py-2 text-xs font-medium text-white bg-indigo-600 hover:bg-indigo-700 active:scale-95 shadow-md shadow-indigo-600/10 rounded-xl transition cursor-pointer whitespace-nowrap"
                >
                  Save Attendance Sheet
                </button>
              </div>
            </motion.div>
          </motion.div>
        );
      })()}
      </AnimatePresence>,
      document.body
      )}

      <AnimatePresence>
        {notesModalClass && (() => {
          const liveNotesClass = schedules.find(s => s.id === notesModalClass.id) || notesModalClass;
          return (
            <ClassNotesModal
              schedule={liveNotesClass}
              currentUser={currentUser}
              mode={
                ['admin', 'sub-admin'].includes(currentUser.role) ||
                (currentUser.role === 'instructor' && currentUser.id === liveNotesClass.instructorId)
                  ? 'edit'
                  : 'view'
              }
              onClose={() => setNotesModalClass(null)}
              onSaveNotes={(updatedClass) => {
                if (onSaveClassNotes) {
                  onSaveClassNotes(updatedClass);
                } else if (onUpdateClass) {
                  onUpdateClass(updatedClass);
                }
              }}
              onOpenClassroom={(targetClass) => {
                if (onJoinClassroom) onJoinClassroom(targetClass);
              }}
            />
          );
        })()}
      </AnimatePresence>

      <AdmissionExamBuilderModal
        isOpen={examBuilderTarget !== null}
        onClose={() => setExamBuilderTarget(null)}
        courseName={
          examBuilderTarget === 'master'
            ? newMasterName
            : examBuilderTarget === 'publish'
              ? masterCourses.find(m => m.id === selectedMasterId)?.name || customBatchName
              : newCourseName
        }
        initialConfig={
          examBuilderTarget === 'master'
            ? newMasterAdmissionExam
            : examBuilderTarget === 'publish'
              ? publishAdmissionExam
              : newCourseAdmissionExam
        }
        onSave={(config) => {
          if (examBuilderTarget === 'master') {
            setNewMasterAdmissionExam(config);
            setNewMasterRequiresExam(true);
          } else if (examBuilderTarget === 'publish') {
            setPublishAdmissionExam(config);
            setPublishRequiresExam(true);
          } else if (examBuilderTarget === 'course') {
            setNewCourseAdmissionExam(config);
            setNewCourseRequiresExam(true);
          }
        }}
      />

    </div>
  );
}
