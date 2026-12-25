/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { UserAccount, ClassSchedule, StudentBatch, Course, MasterCourse, ProgressRecord, PaymentMode, AdmissionExamConfig, CourseLevel, WhatsAppReminderConfig } from '../types';
import { Calendar, Clock, MapPin, Users, Plus, CheckCircle, Ban, Filter, Search, User, Trash2, GraduationCap, Sparkles, Pencil, Download, BookOpen, GitBranch, GitCommit, X, Image as ImageIcon, Upload, Video, ExternalLink, Settings, CreditCard, Repeat, FileText, Award, ShieldCheck, Check, UserCheck, ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { MODAL_BACKDROP_MOTION, MODAL_SPRING_MOTION } from '../utils/modalMotion';
import { authFetch } from '../utils/authFetch';
import GoogleSignInButton from './GoogleSignInButton';
import ClassNotesModal from './ClassNotesModal';
import AdmissionExamBuilderModal from './AdmissionExamBuilderModal';
import CoursePrerequisiteEditor from './CoursePrerequisiteEditor';
import WhatsAppRemindersPanel from './WhatsAppRemindersPanel';
import { DEFAULT_WHATSAPP_CONFIG } from '../utils/whatsappReminder';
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
  whatsappConfig?: WhatsAppReminderConfig;
  onUpdateWhatsappConfig?: (next: WhatsAppReminderConfig) => void;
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
  whatsappConfig: propsWhatsappConfig,
  onUpdateWhatsappConfig,
}: ScheduleManagerProps) {
  const isAdminOrSubAdmin = ['admin', 'sub-admin'].includes(currentUser.role);
  const [localWhatsappConfig, setLocalWhatsappConfig] = useState<WhatsAppReminderConfig>(DEFAULT_WHATSAPP_CONFIG);
  const activeWhatsappConfig = propsWhatsappConfig || localWhatsappConfig;
  const handleSaveWhatsappConfig = (next: WhatsAppReminderConfig) => {
    if (onUpdateWhatsappConfig) {
      onUpdateWhatsappConfig(next);
    } else {
      setLocalWhatsappConfig(next);
    }
  };
  const [showWhatsAppPanel, setShowWhatsAppPanel] = useState(false);
  const [whatsAppInitialTab, setWhatsAppInitialTab] = useState<'settings' | 'send' | 'logs'>('settings');
  const [whatsAppTargetClassId, setWhatsAppTargetClassId] = useState<string | null>(null);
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
  const [newCourseAdmissionFeeEnabled, setNewCourseAdmissionFeeEnabled] = useState(false);
  const [newCourseAdmissionFee, setNewCourseAdmissionFee] = useState('0');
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
  const [newMasterAdmissionFeeEnabled, setNewMasterAdmissionFeeEnabled] = useState(false);
  const [newMasterAdmissionFee, setNewMasterAdmissionFee] = useState('0');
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
  const [publishAdmissionFeeEnabled, setPublishAdmissionFeeEnabled] = useState(false);
  const [publishAdmissionFee, setPublishAdmissionFee] = useState('0');
  const [publishPaymentMode, setPublishPaymentMode] = useState<PaymentMode>('one-shot');
  const [showPublishAdmissionModal, setShowPublishAdmissionModal] = useState(false);
  const [modalAdmissionError, setModalAdmissionError] = useState('');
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
        const hasAdmFee = Boolean(matched.admissionFeeEnabled && (matched.admissionFee || 0) > 0);
        setPublishAdmissionFeeEnabled(hasAdmFee);
        setPublishAdmissionFee(hasAdmFee ? String(matched.admissionFee) : '0');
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
      setPublishAdmissionFeeEnabled(false);
      setPublishAdmissionFee('0');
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
          admissionFeeEnabled: newCourseAdmissionFeeEnabled && Number(newCourseAdmissionFee) > 0,
          admissionFee: newCourseAdmissionFeeEnabled && Number(newCourseAdmissionFee) > 0 ? Math.round(Number(newCourseAdmissionFee)) : 0,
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
          admissionFeeEnabled: newCourseAdmissionFeeEnabled && Number(newCourseAdmissionFee) > 0,
          admissionFee: newCourseAdmissionFeeEnabled && Number(newCourseAdmissionFee) > 0 ? Math.round(Number(newCourseAdmissionFee)) : 0,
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
    setNewCourseAdmissionFeeEnabled(false);
    setNewCourseAdmissionFee('0');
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
    setNewCourseAdmissionFeeEnabled(Boolean(course.admissionFeeEnabled && (course.admissionFee || 0) > 0));
    setNewCourseAdmissionFee(course.admissionFee ? String(course.admissionFee) : '0');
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
    setNewCourseAdmissionFeeEnabled(false);
    setNewCourseAdmissionFee('0');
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
          admissionFeeEnabled: newMasterAdmissionFeeEnabled && Number(newMasterAdmissionFee) > 0,
          admissionFee: newMasterAdmissionFeeEnabled && Number(newMasterAdmissionFee) > 0 ? Math.round(Number(newMasterAdmissionFee)) : 0,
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
          admissionFeeEnabled: newMasterAdmissionFeeEnabled && Number(newMasterAdmissionFee) > 0,
          admissionFee: newMasterAdmissionFeeEnabled && Number(newMasterAdmissionFee) > 0 ? Math.round(Number(newMasterAdmissionFee)) : 0,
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
    setNewMasterAdmissionFeeEnabled(false);
    setNewMasterAdmissionFee('0');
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
    setNewMasterAdmissionFeeEnabled(Boolean(master.admissionFeeEnabled && (master.admissionFee || 0) > 0));
    setNewMasterAdmissionFee(master.admissionFee ? String(master.admissionFee) : '0');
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
    setNewMasterAdmissionFeeEnabled(false);
    setNewMasterAdmissionFee('0');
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
    setModalAdmissionError('');
    setShowPublishAdmissionModal(true);
  };

  const executePublishBatch = (admEnabled: boolean, admAmountInput: string) => {
    if (!selectedMasterId) return;

    const matchedMaster = visibleDashboardMasters.find(m => m.id === selectedMasterId) || masterCourses.find(m => m.id === selectedMasterId);
    if (!matchedMaster) return;

    const parsedPublishFee = Number(publishFee);
    const finalPublishFee = Number.isFinite(parsedPublishFee) && parsedPublishFee >= 0
      ? Math.round(parsedPublishFee)
      : (matchedMaster.fee || 14999);
    const parsedAdmFee = Number(admAmountInput);
    const finalAdmissionFee = admEnabled && Number.isFinite(parsedAdmFee) && parsedAdmFee > 0
      ? Math.round(parsedAdmFee)
      : 0;
    const finalAdmissionFeeEnabled = finalAdmissionFee > 0;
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
        admissionFeeEnabled: finalAdmissionFeeEnabled,
        admissionFee: finalAdmissionFee,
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

    setShowPublishAdmissionModal(false);
    setModalAdmissionError('');
    setSelectedMasterId('');
    setCustomBatchName('');
    setPublishStatus('upcoming');
    setPublishFee('14999');
    setPublishAdmissionFeeEnabled(false);
    setPublishAdmissionFee('0');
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

                  {/* Separate Admission Fee section */}
                  <div className="col-span-2 border-t border-slate-100 dark:border-white/5 pt-3.5 mt-0.5 space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <label className="text-xs font-bold text-slate-700 dark:text-zinc-300">Admission Fee</label>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Separate from {newCoursePaymentMode === 'monthly' ? 'monthly tuition' : 'course fee'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          setNewCourseAdmissionFeeEnabled(false);
                          setNewCourseAdmissionFee('0');
                        }}
                        className={`p-2.5 rounded-lg border text-left transition cursor-pointer flex items-start gap-2.5 ${
                          !newCourseAdmissionFeeEnabled
                            ? 'border-slate-900 dark:border-white bg-[#F7F6F2] dark:bg-white/[0.06]'
                            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#050507] hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-3.5 h-3.5 rounded-full border shrink-0 flex items-center justify-center ${
                            !newCourseAdmissionFeeEnabled
                              ? 'border-slate-900 dark:border-white'
                              : 'border-slate-300 dark:border-zinc-600'
                          }`}
                        >
                          {!newCourseAdmissionFeeEnabled && (
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-900 dark:bg-white" />
                          )}
                        </span>
                        <div>
                          <span className="text-xs font-semibold text-slate-900 dark:text-white block">Free admission</span>
                          <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 block mt-0.5">
                            No joining fee; students start directly on the {newCoursePaymentMode === 'monthly' ? 'monthly fee' : 'course fee'}.
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setNewCourseAdmissionFeeEnabled(true);
                          if (!newCourseAdmissionFee || Number(newCourseAdmissionFee) <= 0) {
                            setNewCourseAdmissionFee('500');
                          }
                        }}
                        className={`p-2.5 rounded-lg border text-left transition cursor-pointer flex items-start gap-2.5 ${
                          newCourseAdmissionFeeEnabled
                            ? 'border-[#5D1E21] dark:border-rose-400 bg-[#F7F6F2] dark:bg-white/[0.06]'
                            : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#050507] hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-3.5 h-3.5 rounded-full border shrink-0 flex items-center justify-center ${
                            newCourseAdmissionFeeEnabled
                              ? 'border-[#5D1E21] dark:border-rose-400'
                              : 'border-slate-300 dark:border-zinc-600'
                          }`}
                        >
                          {newCourseAdmissionFeeEnabled && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#5D1E21] dark:bg-rose-400" />
                          )}
                        </span>
                        <div>
                          <span className="text-xs font-semibold text-slate-900 dark:text-white block">Add admission fee</span>
                          <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 block mt-0.5">
                            One-time joining fee paid first, then {newCoursePaymentMode === 'monthly' ? 'monthly fee from month 2' : 'remaining course fee'}.
                          </span>
                        </div>
                      </button>
                    </div>

                    {newCourseAdmissionFeeEnabled && (
                      <div className="pt-1 space-y-1">
                        <label className="text-xs font-semibold text-slate-600 dark:text-zinc-400 block">
                          One-time admission fee (INR)
                        </label>
                        <input
                          type="number"
                          min="1"
                          required
                          value={newCourseAdmissionFee}
                          onChange={e => setNewCourseAdmissionFee(e.target.value)}
                          placeholder="e.g. 500"
                          className="w-full sm:w-56 px-3 py-2 text-sm border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#050507] text-slate-900 dark:text-white font-semibold focus:outline-none focus:ring-1 focus:ring-[#5D1E21]/40"
                        />
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          {newCoursePaymentMode === 'monthly'
                            ? `Students pay ₹${Number(newCourseAdmissionFee || 0).toLocaleString('en-IN')} at admission, then ₹${Number(newCourseFee || 0).toLocaleString('en-IN')}/month starting next month.`
                            : `Students pay ₹${Number(newCourseAdmissionFee || 0).toLocaleString('en-IN')} at admission, separate from the ₹${Number(newCourseFee || 0).toLocaleString('en-IN')} course fee.`}
                        </p>
                      </div>
                    )}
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

                  <div className="col-span-2 border-t border-slate-100 dark:border-white/5 pt-3 mt-1 space-y-3">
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

      <div className="bg-white dark:bg-[#09090b] rounded-md border border-slate-200 dark:border-white/10 overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 dark:border-white/10 bg-[#F7F6F2] dark:bg-white/[0.02] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-[22px] font-bold text-slate-900 dark:text-white leading-snug font-[Georgia,'Times_New_Roman',serif]">
              {showAddForm
                ? 'Schedule New Live Class'
                : showCourseDashboard
                ? 'Courses Publish Dashboard'
                : 'Class Sessions & History'}
            </h1>
            <p className="text-[13px] text-slate-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
              {showAddForm
                ? 'Set up a live session, assign an instructor, and select the target student batch.'
                : showCourseDashboard
                ? 'Create reusable course templates, open new batches for admission, and assign instructors.'
                : 'Manage class workflows, coordinate instructor sessions, and review past sessions.'}
            </p>
          </div>
          {showCourseDashboard ? (
            <button
              type="button"
              onClick={() => {
                cancelEditCourse();
                cancelEditMasterCourse();
                setShowCourseDashboard(false);
              }}
              className="text-[13px] font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:underline cursor-pointer whitespace-nowrap self-start sm:self-center"
            >
              Close publisher
            </button>
          ) : !showAddForm && ['admin', 'sub-admin', 'instructor'].includes(currentUser.role) ? (
            <button
              type="button"
              onClick={() => {
                setWhatsAppInitialTab('settings');
                setWhatsAppTargetClassId(null);
                setShowWhatsAppPanel((prev) => !prev);
              }}
              className="text-[13px] font-medium text-[#5D1E21] dark:text-zinc-200 hover:underline cursor-pointer whitespace-nowrap self-start sm:self-center"
            >
              {showWhatsAppPanel ? 'Hide WhatsApp reminders' : 'WhatsApp reminders'}
            </button>
          ) : null}
        </div>

        <div className="p-6">
        {showWhatsAppPanel && !showCourseDashboard && !showAddForm && ['admin', 'sub-admin', 'instructor'].includes(currentUser.role) && (
          <WhatsAppRemindersPanel
            schedules={schedules}
            students={students}
            config={activeWhatsappConfig}
            onSaveConfig={handleSaveWhatsappConfig}
            initialTab={whatsAppInitialTab}
            initialClassId={whatsAppTargetClassId}
            onClose={() => setShowWhatsAppPanel(false)}
          />
        )}
        {/* Dynamic Courses Publish Dashboard */}
        <AnimatePresence>
          {showCourseDashboard && (['admin', 'sub-admin'].includes(currentUser.role) || (currentUser.role === 'instructor' && currentUser.canPublishCourses !== false)) && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden mb-8"
            >
              <div className="space-y-6">
                {/* Underline Tabs */}
                <div
                  role="tablist"
                  aria-label="Course publishing steps"
                  className="flex flex-wrap items-center gap-6 border-b border-slate-200 dark:border-white/10"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={courseDashboardSubTab === 'master'}
                    onClick={() => {
                      setCourseDashboardSubTab('master');
                      cancelEditCourse();
                    }}
                    className={`pb-2.5 -mb-px text-[14px] border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                      courseDashboardSubTab === 'master'
                        ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white font-semibold'
                        : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 font-medium'
                    }`}
                  >
                    Course Curriculum
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={courseDashboardSubTab === 'publish'}
                    onClick={() => {
                      setCourseDashboardSubTab('publish');
                      cancelEditMasterCourse();
                      if (!selectedMasterId && visibleDashboardMasters.length > 0) {
                        setSelectedMasterId(visibleDashboardMasters[0].id);
                      }
                    }}
                    className={`pb-2.5 -mb-px text-[14px] border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                      courseDashboardSubTab === 'publish'
                        ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white font-semibold'
                        : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 font-medium'
                    }`}
                  >
                    Publish a Batch
                  </button>
                </div>

                {courseDashboardSubTab === 'master' ? (
                  /* TAB 1: DEFINE MASTER CURRICULUM */
                  <form onSubmit={handleMasterCourseFormSubmit} className="space-y-6">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                      {/* Left Column: Core Definition details */}
                      <div className="lg:col-span-7 space-y-5">
                        <div className="border-b border-slate-200 dark:border-white/10 pb-2.5">
                          <h2 className="text-[17px] font-bold text-slate-900 dark:text-white font-[Georgia,'Times_New_Roman',serif]">
                            {editingMasterCourse ? 'Edit Course Template' : 'New Course Template'}
                          </h2>
                          <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5">
                            {currentUser.role === 'instructor'
                              ? 'Templates you create are automatically assigned to your account.'
                              : 'Save a reusable syllabus that you can publish into one or more batches.'}
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
                          <div className="space-y-1.5 sm:col-span-2">
                            <div className="flex justify-between items-baseline gap-2">
                              <label className="text-[13px] font-semibold text-slate-700 dark:text-zinc-300">
                                Course name
                              </label>
                              <button
                                type="button"
                                onClick={handleAiGenerateCourse}
                                disabled={isAiGenerating}
                                className={`text-[12px] font-medium cursor-pointer hover:underline ${
                                  isAiGenerating
                                    ? 'text-slate-400 cursor-not-allowed no-underline'
                                    : 'text-[#1B365D] dark:text-sky-400'
                                }`}
                                title="Draft a description and syllabus outline from the course name"
                              >
                                {isAiGenerating ? 'Drafting syllabus...' : 'Auto-draft syllabus'}
                              </button>
                            </div>
                            <input
                              type="text"
                              required
                              placeholder="e.g. Basic Computer & Office Applications"
                              value={newMasterName}
                              onChange={e => setNewMasterName(e.target.value)}
                              className="w-full h-10 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                            />
                            {aiError && (
                              <p className="text-[12px] text-rose-700 dark:text-rose-400 mt-1">
                                {aiError}
                              </p>
                            )}
                            {aiInfo && (
                              <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1">
                                {aiInfo}
                              </p>
                            )}
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <label className="text-[13px] font-semibold text-slate-700 dark:text-zinc-300">
                                Duration ({newMasterDurationUnit === 'weeks' ? 'weeks' : 'months'})
                              </label>
                              <div className="inline-flex items-center gap-2 text-[12px]">
                                <button
                                  type="button"
                                  onClick={() => setNewMasterDurationUnit('months')}
                                  className={`cursor-pointer ${
                                    newMasterDurationUnit === 'months'
                                      ? 'font-semibold text-slate-900 dark:text-white underline underline-offset-4'
                                      : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                                  }`}
                                >
                                  Months
                                </button>
                                <span className="text-slate-300 dark:text-zinc-600">/</span>
                                <button
                                  type="button"
                                  onClick={() => setNewMasterDurationUnit('weeks')}
                                  className={`cursor-pointer ${
                                    newMasterDurationUnit === 'weeks'
                                      ? 'font-semibold text-slate-900 dark:text-white underline underline-offset-4'
                                      : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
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
                              className="w-full h-10 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[13px] font-semibold text-slate-700 dark:text-zinc-300 block">
                              {newMasterPaymentMode === 'monthly' ? 'Monthly fee (INR)' : 'Standard fee (INR)'}
                            </label>
                            <input
                              type="number"
                              required
                              min="0"
                              placeholder="e.g. 14999"
                              value={newMasterFee}
                              onChange={e => setNewMasterFee(e.target.value)}
                              className="w-full h-10 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white font-semibold tabular-nums focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                            />
                          </div>

                          <div className="sm:col-span-2 space-y-2">
                            <label className="text-[13px] font-semibold text-slate-700 dark:text-zinc-300 block">
                              Default payment plan
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <button
                                type="button"
                                onClick={() => setNewMasterPaymentMode('one-shot')}
                                className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                                  newMasterPaymentMode === 'one-shot'
                                    ? 'border-slate-900 dark:border-white bg-[#F7F6F2] dark:bg-white/[0.04]'
                                    : 'border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                                }`}
                              >
                                <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-white">
                                  <span
                                    aria-hidden="true"
                                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                      newMasterPaymentMode === 'one-shot'
                                        ? 'border-slate-900 dark:border-white'
                                        : 'border-slate-400 dark:border-zinc-500'
                                    }`}
                                  >
                                    {newMasterPaymentMode === 'one-shot' && (
                                      <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white" />
                                    )}
                                  </span>
                                  One-time fee
                                </div>
                                <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 pl-5 leading-snug">
                                  Paid once for full access to the course.
                                </p>
                              </button>

                              <button
                                type="button"
                                onClick={() => setNewMasterPaymentMode('monthly')}
                                className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                                  newMasterPaymentMode === 'monthly'
                                    ? 'border-slate-900 dark:border-white bg-[#F7F6F2] dark:bg-white/[0.04]'
                                    : 'border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                                }`}
                              >
                                <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-white">
                                  <span
                                    aria-hidden="true"
                                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                      newMasterPaymentMode === 'monthly'
                                        ? 'border-slate-900 dark:border-white'
                                        : 'border-slate-400 dark:border-zinc-500'
                                    }`}
                                  >
                                    {newMasterPaymentMode === 'monthly' && (
                                      <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white" />
                                    )}
                                  </span>
                                  Monthly fee
                                </div>
                                <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 pl-5 leading-snug">
                                  Billed each month; access pauses until paid.
                                </p>
                              </button>
                            </div>
                          </div>

                          {/* Default Admission Fee (Separate from Monthly / Course Fee) */}
                          <div className="sm:col-span-2 border-t border-slate-200 dark:border-white/10 pt-4 space-y-2.5">
                            <label className="text-[13px] font-semibold text-slate-800 dark:text-zinc-200 block">
                              Admission fee
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <button
                                type="button"
                                onClick={() => setNewMasterAdmissionFeeEnabled(false)}
                                className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                                  !newMasterAdmissionFeeEnabled
                                    ? 'border-slate-900 dark:border-white bg-[#F7F6F2] dark:bg-white/[0.04]'
                                    : 'border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                                }`}
                              >
                                <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-white">
                                  <span
                                    aria-hidden="true"
                                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                      !newMasterAdmissionFeeEnabled
                                        ? 'border-slate-900 dark:border-white'
                                        : 'border-slate-400 dark:border-zinc-500'
                                    }`}
                                  >
                                    {!newMasterAdmissionFeeEnabled && (
                                      <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white" />
                                    )}
                                  </span>
                                  Free admission
                                </div>
                                <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 pl-5 leading-snug">
                                  No upfront admission fee when students join.
                                </p>
                              </button>

                              <button
                                type="button"
                                onClick={() => setNewMasterAdmissionFeeEnabled(true)}
                                className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                                  newMasterAdmissionFeeEnabled
                                    ? 'border-slate-900 dark:border-white bg-[#F7F6F2] dark:bg-white/[0.04]'
                                    : 'border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                                }`}
                              >
                                <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-white">
                                  <span
                                    aria-hidden="true"
                                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                      newMasterAdmissionFeeEnabled
                                        ? 'border-slate-900 dark:border-white'
                                        : 'border-slate-400 dark:border-zinc-500'
                                    }`}
                                  >
                                    {newMasterAdmissionFeeEnabled && (
                                      <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white" />
                                    )}
                                  </span>
                                  Add admission fee
                                </div>
                                <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 pl-5 leading-snug">
                                  One-time joining fee separate from the {newMasterPaymentMode === 'monthly' ? 'monthly' : 'course'} fee.
                                </p>
                              </button>
                            </div>
                            {newMasterAdmissionFeeEnabled && (
                              <div className="max-w-[240px] space-y-1 pt-1">
                                <label className="text-[12px] font-semibold text-slate-600 dark:text-zinc-400 block">
                                  Admission fee (INR)
                                </label>
                                <input
                                  type="number"
                                  min="1"
                                  required
                                  placeholder="e.g. 500"
                                  value={newMasterAdmissionFee}
                                  onChange={e => setNewMasterAdmissionFee(e.target.value)}
                                  className="w-full h-10 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white font-semibold tabular-nums focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                                />
                              </div>
                            )}
                          </div>

                          <div className="sm:col-span-2 border-t border-slate-200 dark:border-white/10 pt-4 space-y-3">
                            <label htmlFor="newMasterTrialEnabled" className="flex items-center gap-2.5 text-[13px] font-medium text-slate-800 dark:text-zinc-200 cursor-pointer select-none">
                              <input
                                id="newMasterTrialEnabled"
                                type="checkbox"
                                checked={newMasterTrialEnabled}
                                onChange={e => setNewMasterTrialEnabled(e.target.checked)}
                                className="rounded border-slate-300 text-slate-900 focus:ring-slate-500 w-4 h-4 cursor-pointer"
                              />
                              Offer a free trial period for new students
                            </label>
                            {newMasterTrialEnabled && (
                              <div className="max-w-[200px] space-y-1 pl-6">
                                <label className="text-[12px] font-semibold text-slate-600 dark:text-zinc-400 block">
                                  Trial length (days)
                                </label>
                                <input
                                  type="number"
                                  min="1"
                                  required
                                  value={newMasterTrialDays}
                                  onChange={e => setNewMasterTrialDays(e.target.value)}
                                  className="w-full h-9 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                                />
                              </div>
                            )}
                          </div>

                          {/* Master Course Admission Exam Setting */}
                          <div className="sm:col-span-2 border-t border-slate-200 dark:border-white/10 pt-4 space-y-2.5">
                            <label className="text-[13px] font-semibold text-slate-800 dark:text-zinc-200 block">
                              Admission exam
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <button
                                type="button"
                                onClick={() => setNewMasterRequiresExam(true)}
                                className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                                  newMasterRequiresExam
                                    ? 'border-slate-900 dark:border-white bg-[#F7F6F2] dark:bg-white/[0.04]'
                                    : 'border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                                }`}
                              >
                                <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-white">
                                  <span
                                    aria-hidden="true"
                                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                      newMasterRequiresExam ? 'border-slate-900 dark:border-white' : 'border-slate-400 dark:border-zinc-500'
                                    }`}
                                  >
                                    {newMasterRequiresExam && <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white" />}
                                  </span>
                                  Exam required
                                </div>
                                <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 pl-5 leading-snug">
                                  Applicants complete a placement exam.
                                </p>
                              </button>
                              <button
                                type="button"
                                onClick={() => setNewMasterRequiresExam(false)}
                                className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                                  !newMasterRequiresExam
                                    ? 'border-slate-900 dark:border-white bg-[#F7F6F2] dark:bg-white/[0.04]'
                                    : 'border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                                }`}
                              >
                                <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-white">
                                  <span
                                    aria-hidden="true"
                                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                      !newMasterRequiresExam ? 'border-slate-900 dark:border-white' : 'border-slate-400 dark:border-zinc-500'
                                    }`}
                                  >
                                    {!newMasterRequiresExam && <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white" />}
                                  </span>
                                  No exam needed
                                </div>
                                <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 pl-5 leading-snug">
                                  Students can apply directly.
                                </p>
                              </button>
                            </div>
                            {newMasterRequiresExam && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[13px]">
                                <span className="text-slate-600 dark:text-zinc-400">
                                  {newMasterAdmissionExam?.questions?.length
                                    ? `${newMasterAdmissionExam.examTitle || 'Custom exam'} — ${newMasterAdmissionExam.questions.length} questions (${newMasterAdmissionExam.passingScore ?? 25}% to pass)`
                                    : 'Using the default placement exam.'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setExamBuilderTarget('master')}
                                  className="font-medium text-[#1B365D] dark:text-sky-400 hover:underline cursor-pointer"
                                >
                                  {newMasterAdmissionExam?.questions?.length ? 'Edit questions' : 'Set exam questions'}
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="sm:col-span-2 border-t border-slate-200 dark:border-white/10 pt-4">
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
                          <div className="sm:col-span-2 border-t border-slate-200 dark:border-white/10 pt-4 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <label className="text-[13px] font-semibold text-slate-800 dark:text-zinc-200">
                                Assigned instructors
                              </label>
                              {isAdminOrSubAdmin && newMasterAssignedInstructorIds.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setNewMasterAssignedInstructorIds([])}
                                  className="text-[12px] font-medium text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                                >
                                  Clear all
                                </button>
                              )}
                            </div>
                            {isAdminOrSubAdmin ? (
                              instructors.length === 0 ? (
                                <p className="text-[12px] text-slate-500 dark:text-zinc-400">No instructors registered yet.</p>
                              ) : (
                                <div className="flex flex-wrap gap-2">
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
                                        className={`px-3 py-1 rounded-md text-[12px] border transition-colors cursor-pointer ${
                                          selected
                                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white font-medium'
                                            : 'bg-white dark:bg-[#0f0f12] border-slate-300 dark:border-white/15 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-white/5'
                                        }`}
                                      >
                                        {selected ? `✓ ${ins.name}` : ins.name}
                                      </button>
                                    );
                                  })}
                                </div>
                              )
                            ) : (
                              <p className="text-[13px] text-slate-600 dark:text-zinc-400">
                                Automatically assigned to {currentUser.name}.
                              </p>
                            )}
                          </div>

                          <div className="space-y-1.5 sm:col-span-2 border-t border-slate-200 dark:border-white/10 pt-4">
                            <label className="text-[13px] font-semibold text-slate-700 dark:text-zinc-300 block">
                              Course description
                            </label>
                            <textarea
                              placeholder="Write a clear summary of what students will learn..."
                              value={newMasterDesc}
                              rows={3}
                              required
                              onChange={e => setNewMasterDesc(e.target.value)}
                              className="w-full px-3 py-2 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-slate-500 dark:focus:border-white/40 resize-y min-h-[76px] leading-relaxed"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Right Column: Roadmap Progression Track */}
                      <div className="lg:col-span-5 border-t pt-6 lg:border-t-0 lg:pt-0 lg:border-l border-slate-200 dark:border-white/10 lg:pl-8 space-y-4">
                        <div className="border-b border-slate-200 dark:border-white/10 pb-2.5 flex items-baseline justify-between gap-2">
                          <h2 className="text-[17px] font-bold text-slate-900 dark:text-white font-[Georgia,'Times_New_Roman',serif]">
                            Syllabus Roadmap
                          </h2>
                          <span className="text-[12px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                            {masterRoadmap.length || 0} {newMasterDurationUnit === 'weeks' ? 'weeks' : 'months'}
                          </span>
                        </div>

                        {masterRoadmap.length === 0 ? (
                          <p className="text-[13px] text-slate-600 dark:text-zinc-400 leading-relaxed py-4">
                            Enter a course name and duration to build the {newMasterDurationUnit === 'weeks' ? 'weekly' : 'monthly'} syllabus outline here. You can also click &ldquo;Auto-draft syllabus&rdquo; to fill it in quickly.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-200 dark:divide-white/10 max-h-[540px] overflow-y-auto pr-1">
                            {masterRoadmap.map(milestone => (
                              <div key={milestone.month} className="py-4 first:pt-1 space-y-2">
                                <label className="text-[12px] font-semibold text-slate-600 dark:text-zinc-400 block tabular-nums">
                                  {newMasterDurationUnit === 'weeks' ? 'Week' : 'Month'} {milestone.month}
                                </label>
                                <input
                                  type="text"
                                  placeholder={`${newMasterDurationUnit === 'weeks' ? 'Week' : 'Month'} ${milestone.month} topic`}
                                  value={milestone.title}
                                  onChange={e => {
                                    const newVal = e.target.value;
                                    setMasterRoadmap(prev => prev.map(p => p.month === milestone.month ? { ...p, title: newVal } : p));
                                  }}
                                  className="w-full h-9 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white font-medium focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                                />
                                <textarea
                                  placeholder={`Topics covered in ${newMasterDurationUnit === 'weeks' ? 'week' : 'month'} ${milestone.month}`}
                                  rows={2}
                                  value={milestone.description}
                                  onChange={e => {
                                    const newVal = e.target.value;
                                    setMasterRoadmap(prev => prev.map(p => p.month === milestone.month ? { ...p, description: newVal } : p));
                                  }}
                                  className="w-full px-3 py-2 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-700 dark:text-zinc-300 focus:outline-none focus:border-slate-500 dark:focus:border-white/40 leading-relaxed resize-y min-h-[54px]"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Footer Controls */}
                    <div className="flex justify-end gap-3 border-t border-slate-200 dark:border-white/10 pt-5">
                      {editingMasterCourse && (
                        <button
                          type="button"
                          onClick={cancelEditMasterCourse}
                          className="px-4 py-2 border border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-zinc-300 rounded-md text-[13px] font-medium transition-colors cursor-pointer"
                        >
                          Cancel edit
                        </button>
                      )}
                      <button
                        type="submit"
                        className="px-5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 rounded-md text-[13px] font-semibold transition-colors cursor-pointer"
                      >
                        {editingMasterCourse ? 'Save Changes' : 'Save Template'}
                      </button>
                    </div>
                  </form>
                ) : (
                  /* TAB 2: PUBLISH BATCH WITH CHOSEN MASTER COURSE */
                  <form onSubmit={handlePublishBatchFormSubmit} className="space-y-6">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                      {/* Left Column: Batch Setup Form */}
                      <div className="lg:col-span-7 space-y-5">
                        <div className="border-b border-slate-200 dark:border-white/10 pb-2.5">
                          <h2 className="text-[17px] font-bold text-slate-900 dark:text-white font-[Georgia,'Times_New_Roman',serif]">
                            Batch Details
                          </h2>
                          <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5">
                            Pick a saved course template, set the schedule and fee, and open admissions.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-4">
                          <div className="space-y-1.5 sm:col-span-2">
                            <label className="text-[13px] font-semibold text-slate-700 dark:text-zinc-300 block">
                              Course template
                            </label>
                            <select
                              required
                              value={selectedMasterId}
                              onChange={e => setSelectedMasterId(e.target.value)}
                              className="w-full h-10 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white focus:outline-none focus:border-slate-500 dark:focus:border-white/40 cursor-pointer"
                            >
                              <option value="">Select a course template</option>
                              {visibleDashboardMasters.map(m => (
                                <option key={m.id} value={m.id}>
                                  {m.name} ({m.durationMonths || 6} {m.durationUnit === 'weeks' ? 'weeks' : 'months'})
                                </option>
                              ))}
                            </select>
                            {visibleDashboardMasters.length === 0 && (
                              <p className="text-[12px] text-rose-700 dark:text-rose-400 mt-1">
                                {currentUser.role === 'instructor'
                                  ? 'No course templates are assigned to you yet. Create one in the Course Curriculum tab first.'
                                  : 'No course templates exist yet. Create one in the Course Curriculum tab first.'}
                              </p>
                            )}
                          </div>

                          <div className="space-y-1.5 sm:col-span-2">
                            <label className="text-[13px] font-semibold text-slate-700 dark:text-zinc-300 block">
                              Batch name or code
                            </label>
                            <input
                              type="text"
                              required
                              placeholder="e.g. Batch A, Evening March, BCC-02"
                              value={customBatchName}
                              onChange={e => setCustomBatchName(e.target.value)}
                              className="w-full h-10 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[13px] font-semibold text-slate-700 dark:text-zinc-300 block">
                              Start date
                            </label>
                            <input
                              type="date"
                              required
                              value={publishBatchDate}
                              onChange={e => setPublishBatchDate(e.target.value)}
                              className="w-full h-10 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[13px] font-semibold text-slate-700 dark:text-zinc-300 block">
                              Last date to apply
                            </label>
                            <input
                              type="date"
                              required
                              value={publishAdmissionLastDate}
                              onChange={e => setPublishAdmissionLastDate(e.target.value)}
                              className="w-full h-10 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                            />
                          </div>

                          <div className="sm:col-span-2 space-y-2 pt-1">
                            <label className="text-[13px] font-semibold text-slate-700 dark:text-zinc-300 block">
                              Payment plan
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <button
                                type="button"
                                onClick={() => setPublishPaymentMode('one-shot')}
                                className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                                  publishPaymentMode === 'one-shot'
                                    ? 'border-slate-900 dark:border-white bg-[#F7F6F2] dark:bg-white/[0.04]'
                                    : 'border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                                }`}
                              >
                                <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-white">
                                  <span
                                    aria-hidden="true"
                                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                      publishPaymentMode === 'one-shot'
                                        ? 'border-slate-900 dark:border-white'
                                        : 'border-slate-400 dark:border-zinc-500'
                                    }`}
                                  >
                                    {publishPaymentMode === 'one-shot' && (
                                      <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white" />
                                    )}
                                  </span>
                                  One-time fee
                                </div>
                                <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 pl-5 leading-snug">
                                  Single payment unlocks full access to this batch.
                                </p>
                              </button>

                              <button
                                type="button"
                                onClick={() => setPublishPaymentMode('monthly')}
                                className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                                  publishPaymentMode === 'monthly'
                                    ? 'border-slate-900 dark:border-white bg-[#F7F6F2] dark:bg-white/[0.04]'
                                    : 'border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                                }`}
                              >
                                <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-white">
                                  <span
                                    aria-hidden="true"
                                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                      publishPaymentMode === 'monthly'
                                        ? 'border-slate-900 dark:border-white'
                                        : 'border-slate-400 dark:border-zinc-500'
                                    }`}
                                  >
                                    {publishPaymentMode === 'monthly' && (
                                      <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white" />
                                    )}
                                  </span>
                                  Monthly fee
                                </div>
                                <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 pl-5 leading-snug">
                                  Charged monthly; access pauses when a payment is due.
                                </p>
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[13px] font-semibold text-slate-700 dark:text-zinc-300 block">
                              {publishPaymentMode === 'monthly' ? 'Monthly fee (INR)' : 'Enrollment fee (INR)'}
                            </label>
                            <input
                              type="number"
                              required
                              min="0"
                              placeholder={publishPaymentMode === 'monthly' ? 'e.g. 1999' : 'e.g. 14999'}
                              value={publishFee}
                              onChange={e => setPublishFee(e.target.value)}
                              className="w-full h-10 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white font-semibold tabular-nums focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                            />
                            <p className="text-[12px] text-slate-500 dark:text-zinc-400">
                              {publishPaymentMode === 'monthly'
                                ? 'Billed every month from the enrollment date.'
                                : 'Paid once for the full duration of the batch.'}
                            </p>
                          </div>

                          <div className="space-y-1.5">
                            <label className="text-[13px] font-semibold text-slate-700 dark:text-zinc-300 block">
                              Batch status
                            </label>
                            <select
                              value={publishStatus}
                              onChange={e => setPublishStatus(e.target.value as any)}
                              className="w-full h-10 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white focus:outline-none focus:border-slate-500 dark:focus:border-white/40 cursor-pointer"
                            >
                              <option value="upcoming">Upcoming</option>
                              <option value="ongoing">Ongoing</option>
                              <option value="completed">Completed</option>
                            </select>
                            <p className="text-[12px] text-slate-500 dark:text-zinc-400">
                              {publishStatus === 'upcoming'
                                ? 'Open for new applications.'
                                : publishStatus === 'ongoing'
                                ? 'Classes are currently running.'
                                : 'Finished and archived.'}
                            </p>
                          </div>

                          {/* Admission Fee Section (separate from Monthly / Enrollment fee) */}
                          <div className="sm:col-span-2 border-t border-slate-200 dark:border-white/10 pt-4 space-y-2.5">
                            <label className="text-[13px] font-semibold text-slate-800 dark:text-zinc-200 block">
                              Admission fee
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <button
                                type="button"
                                onClick={() => setPublishAdmissionFeeEnabled(false)}
                                className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                                  !publishAdmissionFeeEnabled
                                    ? 'border-slate-900 dark:border-white bg-[#F7F6F2] dark:bg-white/[0.04]'
                                    : 'border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                                }`}
                              >
                                <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-white">
                                  <span
                                    aria-hidden="true"
                                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                      !publishAdmissionFeeEnabled
                                        ? 'border-slate-900 dark:border-white'
                                        : 'border-slate-400 dark:border-zinc-500'
                                    }`}
                                  >
                                    {!publishAdmissionFeeEnabled && (
                                      <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white" />
                                    )}
                                  </span>
                                  Free admission
                                </div>
                                <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 pl-5 leading-snug">
                                  Students pay only the {publishPaymentMode === 'monthly' ? 'monthly' : 'enrollment'} fee.
                                </p>
                              </button>

                              <button
                                type="button"
                                onClick={() => setPublishAdmissionFeeEnabled(true)}
                                className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                                  publishAdmissionFeeEnabled
                                    ? 'border-slate-900 dark:border-white bg-[#F7F6F2] dark:bg-white/[0.04]'
                                    : 'border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                                }`}
                              >
                                <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-white">
                                  <span
                                    aria-hidden="true"
                                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                      publishAdmissionFeeEnabled
                                        ? 'border-slate-900 dark:border-white'
                                        : 'border-slate-400 dark:border-zinc-500'
                                    }`}
                                  >
                                    {publishAdmissionFeeEnabled && (
                                      <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white" />
                                    )}
                                  </span>
                                  Add admission fee
                                </div>
                                <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 pl-5 leading-snug">
                                  Paid once at admission; then {publishPaymentMode === 'monthly' ? 'monthly fee applies from month 2.' : 'course fee follows.'}
                                </p>
                              </button>
                            </div>
                            {publishAdmissionFeeEnabled && (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 items-end">
                                <div className="space-y-1">
                                  <label className="text-[12px] font-semibold text-slate-600 dark:text-zinc-400 block">
                                    Admission fee (INR)
                                  </label>
                                  <input
                                    type="number"
                                    min="1"
                                    required
                                    placeholder="e.g. 500"
                                    value={publishAdmissionFee}
                                    onChange={e => setPublishAdmissionFee(e.target.value)}
                                    className="w-full h-10 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white font-semibold tabular-nums focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                                  />
                                </div>
                                <p className="text-[12px] text-slate-600 dark:text-zinc-400 pb-2 tabular-nums">
                                  {publishPaymentMode === 'monthly'
                                    ? `On admission: ₹${(Number(publishAdmissionFee) || 0).toLocaleString('en-IN')} · Thereafter: ₹${(Number(publishFee) || 0).toLocaleString('en-IN')}/mo`
                                    : `Admission: ₹${(Number(publishAdmissionFee) || 0).toLocaleString('en-IN')} · Course fee: ₹${(Number(publishFee) || 0).toLocaleString('en-IN')}`}
                                </p>
                              </div>
                            )}
                          </div>

                          <div className="sm:col-span-2 border-t border-slate-200 dark:border-white/10 pt-4 space-y-3">
                            <label htmlFor="publishTrialEnabled" className="flex items-center gap-2.5 text-[13px] font-medium text-slate-800 dark:text-zinc-200 cursor-pointer select-none">
                              <input
                                id="publishTrialEnabled"
                                type="checkbox"
                                checked={publishTrialEnabled}
                                onChange={e => setPublishTrialEnabled(e.target.checked)}
                                className="rounded border-slate-300 text-slate-900 focus:ring-slate-500 w-4 h-4 cursor-pointer"
                              />
                              Offer a free trial period for enrolled students
                            </label>
                            {publishTrialEnabled && (
                              <div className="max-w-[200px] space-y-1 pl-6">
                                <label className="text-[12px] font-semibold text-slate-600 dark:text-zinc-400 block">
                                  Trial length (days)
                                </label>
                                <input
                                  type="number"
                                  min="1"
                                  required
                                  value={publishTrialDays}
                                  onChange={e => setPublishTrialDays(e.target.value)}
                                  className="w-full h-9 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                                />
                              </div>
                            )}
                          </div>

                          {/* Admission Exam Setting */}
                          <div className="sm:col-span-2 border-t border-slate-200 dark:border-white/10 pt-4 space-y-2.5">
                            <label className="text-[13px] font-semibold text-slate-800 dark:text-zinc-200 block">
                              Admission exam
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <button
                                type="button"
                                onClick={() => setPublishRequiresExam(true)}
                                className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                                  publishRequiresExam
                                    ? 'border-slate-900 dark:border-white bg-[#F7F6F2] dark:bg-white/[0.04]'
                                    : 'border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                                }`}
                              >
                                <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-white">
                                  <span
                                    aria-hidden="true"
                                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                      publishRequiresExam ? 'border-slate-900 dark:border-white' : 'border-slate-400 dark:border-zinc-500'
                                    }`}
                                  >
                                    {publishRequiresExam && <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white" />}
                                  </span>
                                  Exam required
                                </div>
                                <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 pl-5 leading-snug">
                                  Applicants complete this batch&apos;s entrance exam.
                                </p>
                              </button>

                              <button
                                type="button"
                                onClick={() => setPublishRequiresExam(false)}
                                className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                                  !publishRequiresExam
                                    ? 'border-slate-900 dark:border-white bg-[#F7F6F2] dark:bg-white/[0.04]'
                                    : 'border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                                }`}
                              >
                                <div className="flex items-center gap-2 text-[13px] font-semibold text-slate-900 dark:text-white">
                                  <span
                                    aria-hidden="true"
                                    className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                                      !publishRequiresExam ? 'border-slate-900 dark:border-white' : 'border-slate-400 dark:border-zinc-500'
                                    }`}
                                  >
                                    {!publishRequiresExam && <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white" />}
                                  </span>
                                  No exam needed
                                </div>
                                <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 pl-5 leading-snug">
                                  Direct admission without an entrance test.
                                </p>
                              </button>
                            </div>

                            {publishRequiresExam && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[13px]">
                                <span className="text-slate-600 dark:text-zinc-400">
                                  {publishAdmissionExam?.questions?.length
                                    ? `${publishAdmissionExam.examTitle || 'Custom exam'} — ${publishAdmissionExam.questions.length} questions (${publishAdmissionExam.passingScore ?? 25}% to pass)`
                                    : 'Using the default placement exam (4 questions, 25% pass).'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setExamBuilderTarget('publish')}
                                  className="font-medium text-[#1B365D] dark:text-sky-400 hover:underline cursor-pointer"
                                >
                                  {publishAdmissionExam?.questions?.length ? 'Edit questions' : 'Customize exam'}
                                </button>
                              </div>
                            )}
                          </div>

                          <div className="sm:col-span-2 border-t border-slate-200 dark:border-white/10 pt-4">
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
                          <div className="sm:col-span-2 border-t border-slate-200 dark:border-white/10 pt-4 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <label className="text-[13px] font-semibold text-slate-800 dark:text-zinc-200">
                                Assigned instructors
                              </label>
                              {isAdminOrSubAdmin && publishAssignedInstructorIds.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setPublishAssignedInstructorIds([])}
                                  className="text-[12px] font-medium text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                                >
                                  Clear all
                                </button>
                              )}
                            </div>
                            {isAdminOrSubAdmin ? (
                              instructors.length === 0 ? (
                                <p className="text-[12px] text-slate-500 dark:text-zinc-400">No instructors registered yet.</p>
                              ) : (
                                <div className="flex flex-wrap gap-2">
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
                                        className={`px-3 py-1 rounded-md text-[12px] border transition-colors cursor-pointer ${
                                          selected
                                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white font-medium'
                                            : 'bg-white dark:bg-[#0f0f12] border-slate-300 dark:border-white/15 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-white/5'
                                        }`}
                                      >
                                        {selected ? `✓ ${ins.name}` : ins.name}
                                      </button>
                                    );
                                  })}
                                </div>
                              )
                            ) : (
                              <p className="text-[13px] text-slate-600 dark:text-zinc-400">
                                Automatically assigned to {currentUser.name} when published.
                              </p>
                            )}
                          </div>

                          {/* Cover Image Upload & Selection */}
                          <div className="sm:col-span-2 border-t border-slate-200 dark:border-white/10 pt-4 space-y-3">
                            <label className="text-[13px] font-semibold text-slate-800 dark:text-zinc-200 block">
                              Cover image (optional)
                            </label>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                              <div className="sm:col-span-2 space-y-2.5">
                                <div className="flex flex-wrap items-center gap-3">
                                  <label className="inline-flex items-center px-3.5 py-2 border border-slate-300 dark:border-white/15 bg-white dark:bg-[#0f0f12] hover:bg-slate-50 dark:hover:bg-white/5 text-slate-800 dark:text-zinc-200 rounded-md text-[13px] font-medium cursor-pointer transition-colors">
                                    Upload image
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
                                      className="sr-only"
                                    />
                                  </label>
                                  <span className="text-[12px] text-slate-500 dark:text-zinc-400">
                                    Resized automatically for fast loading.
                                  </span>
                                </div>

                                <input
                                  type="text"
                                  placeholder="Or paste an image URL"
                                  value={publishImageUrl}
                                  onChange={(e) => setPublishImageUrl(e.target.value)}
                                  className="w-full h-9 px-3 text-[13px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                                />

                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                                  <span className="text-slate-500 dark:text-zinc-400">Presets:</span>
                                  {PRESET_COURSE_IMAGES.map((preset) => (
                                    <button
                                      key={preset.name}
                                      type="button"
                                      onClick={() => setPublishImageUrl(preset.url)}
                                      className={`cursor-pointer hover:underline ${
                                        publishImageUrl === preset.url
                                          ? 'font-semibold text-slate-900 dark:text-white underline underline-offset-4'
                                          : 'text-[#1B365D] dark:text-sky-400'
                                      }`}
                                    >
                                      {preset.name}
                                    </button>
                                  ))}
                                </div>
                              </div>

                              <div className="space-y-1">
                                <div className="relative aspect-video rounded-md overflow-hidden border border-slate-200 dark:border-white/10 bg-[#FAF9F6] dark:bg-white/[0.02] flex items-center justify-center">
                                  {publishImageUrl ? (
                                    <img
                                      src={publishImageUrl}
                                      alt="Course cover preview"
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <span className="text-[12px] text-slate-400 dark:text-zinc-500 px-3 text-center">
                                      No cover selected
                                    </span>
                                  )}
                                </div>
                                {publishImageUrl && (
                                  <button
                                    type="button"
                                    onClick={() => setPublishImageUrl('')}
                                    className="text-[12px] text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                                  >
                                    Remove image
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Right Column: Selected Template Preview */}
                      <div className="lg:col-span-5 border-t pt-6 lg:border-t-0 lg:pt-0 lg:border-l border-slate-200 dark:border-white/10 lg:pl-8 space-y-4">
                        <div className="border-b border-slate-200 dark:border-white/10 pb-2.5">
                          <h2 className="text-[17px] font-bold text-slate-900 dark:text-white font-[Georgia,'Times_New_Roman',serif]">
                            Curriculum Preview
                          </h2>
                        </div>

                        {!selectedMasterId ? (
                          <p className="text-[13px] text-slate-600 dark:text-zinc-400 leading-relaxed py-4">
                            Choose a course template on the left to review its description, duration, fee structure, and syllabus milestones before publishing.
                          </p>
                        ) : (() => {
                          const linked = masterCourses.find(m => m.id === selectedMasterId);
                          if (!linked) return null;
                          const isWeeks = linked.durationUnit === 'weeks';
                          const unitLabel = isWeeks ? 'weeks' : 'months';
                          const singleUnitLabel = isWeeks ? 'Week' : 'Month';

                          return (
                            <div className="space-y-4">
                              <div>
                                <h3 className="text-[16px] font-bold text-slate-900 dark:text-white leading-snug">
                                  {linked.name}
                                </h3>
                                <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 tabular-nums">
                                  {linked.durationMonths || 6} {unitLabel} &middot;{' '}
                                  {publishAdmissionFeeEnabled && (Number(publishAdmissionFee) || 0) > 0
                                    ? `Admission ₹${(Number(publishAdmissionFee) || 0).toLocaleString('en-IN')}`
                                    : 'Free admission'}{' '}
                                  &middot;{' '}
                                  {publishPaymentMode === 'monthly'
                                    ? `₹${(Number(publishFee) || 0).toLocaleString('en-IN')}/month`
                                    : `₹${(Number(publishFee) || 0).toLocaleString('en-IN')} one-time`}
                                </p>
                                <p className="text-[13px] text-slate-600 dark:text-zinc-400 leading-relaxed mt-2 whitespace-pre-wrap break-words">
                                  {linked.description}
                                </p>
                              </div>

                              <div className="border-t border-slate-200 dark:border-white/10 pt-3 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                                <span className="text-slate-700 dark:text-zinc-300">
                                  {publishRequiresExam
                                    ? publishAdmissionExam?.questions?.length
                                      ? `Admission exam: ${publishAdmissionExam.questions.length} questions (${publishAdmissionExam.passingScore ?? 25}% pass)`
                                      : 'Admission exam: default placement test (4 questions)'
                                    : 'No admission exam required'}
                                </span>
                                {publishRequiresExam && (
                                  <button
                                    type="button"
                                    onClick={() => setExamBuilderTarget('publish')}
                                    className="font-medium text-[#1B365D] dark:text-sky-400 hover:underline cursor-pointer"
                                  >
                                    Edit questions
                                  </button>
                                )}
                              </div>

                              <div className="border-t border-slate-200 dark:border-white/10 pt-3.5">
                                <h4 className="text-[12px] font-semibold text-slate-600 dark:text-zinc-400 mb-2">
                                  Syllabus milestones
                                </h4>
                                <div className="divide-y divide-slate-200/80 dark:divide-white/10 max-h-[300px] overflow-y-auto pr-1">
                                  {linked.roadmap && linked.roadmap.length > 0 ? (
                                    linked.roadmap.map(rm => (
                                      <div key={rm.month} className="py-2.5 first:pt-0">
                                        <p className="text-[13px] font-semibold text-slate-800 dark:text-zinc-200">
                                          {rm.title.toLowerCase().startsWith('month') || rm.title.toLowerCase().startsWith('week')
                                            ? rm.title
                                            : `${singleUnitLabel} ${rm.month}: ${rm.title}`}
                                        </p>
                                        <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-0.5 leading-snug whitespace-pre-wrap break-words">
                                          {rm.description}
                                        </p>
                                      </div>
                                    ))
                                  ) : (
                                    <p className="text-[13px] text-slate-500 dark:text-zinc-500 py-2">
                                      No syllabus milestones added to this template yet.
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Footer Controls */}
                    <div className="flex justify-end gap-3 border-t border-slate-200 dark:border-white/10 pt-5">
                      <button
                        type="button"
                        onClick={() => {
                          cancelEditCourse();
                          setShowCourseDashboard(false);
                        }}
                        className="px-4 py-2 border border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-zinc-300 rounded-md text-[13px] font-medium transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={!selectedMasterId}
                        className="px-5 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 rounded-md text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Publish Batch
                      </button>
                    </div>
                  </form>
                )}

                {/* Published Course Batches Inventory */}
                <div className="border-t border-slate-200 dark:border-white/10 pt-8 space-y-5">
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-3">
                    <div>
                      <h2 className="text-[19px] font-bold text-slate-900 dark:text-white font-[Georgia,'Times_New_Roman',serif]">
                        {currentUser.role === 'instructor' ? 'Your Course Batches' : 'Published Course Batches'}
                      </h2>
                      <p className="text-[13px] text-slate-600 dark:text-zinc-400 mt-0.5">
                        {currentUser.role === 'instructor'
                          ? 'Batches assigned to you or published from your account.'
                          : 'Active, upcoming, and completed batches with instructor assignments.'}
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                      {isAdminOrSubAdmin && (
                        <select
                          aria-label="Filter batches by instructor"
                          value={courseInstructorFilter}
                          onChange={e => setCourseInstructorFilter(e.target.value)}
                          className="h-9 px-3 text-[13px] bg-white dark:bg-[#0f0f12] border border-slate-300 dark:border-white/15 rounded-md text-slate-700 dark:text-zinc-200 focus:outline-none focus:border-slate-500 dark:focus:border-white/40 cursor-pointer"
                        >
                          <option value="all">All instructors</option>
                          <option value="unassigned">Unassigned only</option>
                          {instructors.map(ins => (
                            <option key={ins.id} value={ins.id}>
                              {ins.name}
                            </option>
                          ))}
                        </select>
                      )}
                      <div className="relative w-full sm:w-60">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 pointer-events-none" />
                        <input
                          type="text"
                          value={courseSearchQuery}
                          onChange={e => setCourseSearchQuery(e.target.value)}
                          placeholder="Search batches"
                          className="w-full h-9 pl-9 pr-3 text-[13px] bg-white dark:bg-[#0f0f12] border border-slate-300 dark:border-white/15 rounded-md text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:border-slate-500 dark:focus:border-white/40"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Underline Filters for Batch Status */}
                  <div className="flex flex-wrap items-center gap-6 border-b border-slate-200 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setCourseDashboardTab('all')}
                      className={`pb-2.5 -mb-px text-[13px] border-b-2 transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                        courseDashboardTab === 'all'
                          ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white font-semibold'
                          : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 font-medium'
                      }`}
                    >
                      All ({visibleDashboardCourses.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCourseDashboardTab('ongoing')}
                      className={`pb-2.5 -mb-px text-[13px] border-b-2 transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                        courseDashboardTab === 'ongoing'
                          ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white font-semibold'
                          : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 font-medium'
                      }`}
                    >
                      Ongoing ({visibleDashboardCourses.filter(c => c.status === 'ongoing').length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setCourseDashboardTab('upcoming')}
                      className={`pb-2.5 -mb-px text-[13px] border-b-2 transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                        courseDashboardTab === 'upcoming'
                          ? 'border-slate-900 dark:border-white text-slate-900 dark:text-white font-semibold'
                          : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 font-medium'
                      }`}
                    >
                      Upcoming ({visibleDashboardCourses.filter(c => c.status === 'upcoming').length})
                    </button>
                  </div>

                  {/* Table View */}
                  <div className="border-t border-b border-slate-200 dark:border-white/10 -mx-6 overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[820px]">
                      <thead>
                        <tr className="bg-[#FAF9F6] dark:bg-white/[0.02] border-b border-slate-200 dark:border-white/10 text-[12px] font-semibold text-slate-600 dark:text-zinc-400">
                          <th className="pl-6 pr-4 py-3 font-semibold w-[30%]">Course &amp; Description</th>
                          <th className="px-4 py-3 font-semibold w-[14%]">Code &amp; Batch</th>
                          <th className="px-4 py-3 font-semibold w-[18%]">Fee &amp; Exam</th>
                          <th className="px-4 py-3 font-semibold w-[18%]">Instructors</th>
                          <th className="px-4 py-3 font-semibold w-[10%]">Status</th>
                          <th className="pl-4 pr-6 py-3 font-semibold text-right w-[10%]">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/80 dark:divide-white/10">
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
                                <td colSpan={6} className="px-6 py-10 text-center text-[13px] text-slate-500 dark:text-zinc-400">
                                  {currentUser.role === 'instructor' && visibleDashboardCourses.length === 0
                                    ? 'No batches are assigned to you yet.'
                                    : 'No course batches match the current search or filter.'}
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
                              <tr
                                key={classRow.id}
                                className="hover:bg-[#FAF9F6]/70 dark:hover:bg-white/[0.015] transition-colors align-top"
                              >
                                <td className="pl-6 pr-4 py-3.5">
                                  <p className="text-[14px] font-semibold text-slate-900 dark:text-white leading-snug">
                                    {classRow.name}
                                    {(classRow.level === 'advanced' || (classRow.prerequisiteCourses && classRow.prerequisiteCourses.length > 0) || classRow.prerequisiteQualification) && (
                                      <span className="ml-2 text-[11px] font-normal text-slate-500 dark:text-zinc-400">
                                        ({classRow.level === 'advanced' ? 'Advanced' : classRow.level || 'Prerequisites'})
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5 line-clamp-1 max-w-md">
                                    {classRow.description || 'No description added.'}
                                  </p>
                                  {((classRow.prerequisiteCourses && classRow.prerequisiteCourses.length > 0) || classRow.prerequisiteQualification) && (
                                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                      Requires: {[...(classRow.prerequisiteCourses || []), classRow.prerequisiteQualification].filter(Boolean).join(', ')}
                                    </p>
                                  )}
                                </td>

                                <td className="px-4 py-3.5 tabular-nums">
                                  <p className="text-[13px] font-mono text-slate-800 dark:text-zinc-200">
                                    {classRow.code || 'COURS-STB'}
                                  </p>
                                  <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                    Batch {classRow.batchNumber || 'stb_001'}
                                  </p>
                                </td>

                                <td className="px-4 py-3.5 tabular-nums">
                                  <p className="text-[13px] font-medium text-slate-800 dark:text-zinc-200">
                                    {rowIsMonthly
                                      ? `₹${(classRow.fee ?? 14999).toLocaleString('en-IN')}/mo`
                                      : `₹${(classRow.fee ?? 14999).toLocaleString('en-IN')} one-time`}
                                  </p>
                                  <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                                    {classRow.admissionFeeEnabled && (classRow.admissionFee || 0) > 0
                                      ? `Admission: ₹${Number(classRow.admissionFee).toLocaleString('en-IN')}`
                                      : 'Free admission'}
                                  </p>
                                  <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                    {classRow.requiresAdmissionExam === false
                                      ? 'No exam required'
                                      : classRow.admissionExam?.questions?.length
                                      ? `${classRow.admissionExam.questions.length} exam questions`
                                      : 'Default exam'}
                                  </p>
                                </td>

                                <td className="px-4 py-3.5 relative">
                                  <p className="text-[13px] text-slate-800 dark:text-zinc-200 leading-snug">
                                    {rowAssignedNames.length === 0
                                      ? 'Unassigned'
                                      : rowAssignedNames
                                          .map(name => (currentUser.role === 'instructor' && name === currentUser.name ? 'You' : name))
                                          .join(', ')}
                                  </p>
                                  {isAdminOrSubAdmin && onUpdateCourse && (
                                    <button
                                      type="button"
                                      onClick={() => setAssignPopoverCourseId(isAssignOpen ? null : classRow.id)}
                                      className="text-[12px] font-medium text-[#1B365D] dark:text-sky-400 hover:underline cursor-pointer mt-0.5"
                                    >
                                      Assign
                                    </button>
                                  )}
                                  {isAdminOrSubAdmin && onUpdateCourse && isAssignOpen && (
                                    <>
                                      <div className="fixed inset-0 z-30" onClick={() => setAssignPopoverCourseId(null)} />
                                      <div className="absolute left-4 top-full mt-1 w-60 bg-white dark:bg-[#111113] border border-slate-200 dark:border-white/15 rounded-md shadow-lg p-2.5 z-40 space-y-1.5">
                                        <div className="flex items-center justify-between border-b border-slate-200 dark:border-white/10 pb-1.5 mb-1">
                                          <span className="text-[12px] font-semibold text-slate-800 dark:text-zinc-200">Assign instructors</span>
                                          <button
                                            type="button"
                                            onClick={() => setAssignPopoverCourseId(null)}
                                            className="text-[12px] text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                                          >
                                            Done
                                          </button>
                                        </div>
                                        {instructors.length === 0 ? (
                                          <p className="text-[12px] text-slate-500 py-2 text-center">No instructors available.</p>
                                        ) : (
                                          <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5">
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
                                                      assignedInstructorIds: nextIds,
                                                    });
                                                  }}
                                                  className={`w-full text-left px-2 py-1.5 text-[12px] flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                                                    checked
                                                      ? 'font-semibold text-slate-900 dark:text-white bg-[#F7F6F2] dark:bg-white/[0.06]'
                                                      : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-white/5'
                                                  }`}
                                                >
                                                  <span className="truncate">{ins.name}</span>
                                                  {checked && <span className="text-[11px] shrink-0">✓</span>}
                                                </button>
                                              );
                                            })}
                                          </div>
                                        )}
                                      </div>
                                    </>
                                  )}
                                </td>

                                <td className="px-4 py-3.5 text-[13px] capitalize">
                                  <span
                                    className={`font-medium ${
                                      classRow.status === 'ongoing'
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : classRow.status === 'upcoming'
                                        ? 'text-amber-800 dark:text-amber-400'
                                        : 'text-slate-500 dark:text-zinc-400'
                                    }`}
                                  >
                                    {classRow.status}
                                  </span>
                                </td>

                                <td className="pl-4 pr-6 py-3.5 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-3 text-[12px]">
                                    <button
                                      type="button"
                                      onClick={() => startEditCourse(classRow)}
                                      className="font-medium text-slate-800 dark:text-zinc-200 hover:underline cursor-pointer"
                                      title="Edit batch details"
                                    >
                                      Edit
                                    </button>
                                    {onDeleteCourse && (
                                      <button
                                        type="button"
                                        onClick={() => setCourseToDelete(classRow)}
                                        className="font-medium text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                                        title="Delete batch"
                                      >
                                        Delete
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
                </div>

                {/* Course Templates List */}
                <div className="pt-4 space-y-4">
                  <div>
                    <h2 className="text-[19px] font-bold text-slate-900 dark:text-white font-[Georgia,'Times_New_Roman',serif]">
                      Course Templates ({visibleDashboardMasters.length})
                    </h2>
                    <p className="text-[13px] text-slate-600 dark:text-zinc-400 mt-0.5">
                      {currentUser.role === 'instructor'
                        ? 'Reusable syllabus templates assigned to or created by you.'
                        : 'Saved syllabus templates that can be published into new batches.'}
                    </p>
                  </div>

                  {visibleDashboardMasters.length === 0 ? (
                    <p className="text-[13px] text-slate-500 dark:text-zinc-400 py-4 border-t border-slate-200 dark:border-white/10">
                      {currentUser.role === 'instructor'
                        ? 'No course templates are assigned to you yet. Use the Course Curriculum tab to create one.'
                        : 'No course templates saved yet. Use the Course Curriculum tab to add your first one.'}
                    </p>
                  ) : (
                    <div className="border-t border-b border-slate-200 dark:border-white/10 divide-y divide-slate-200 dark:divide-white/10">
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
                            <div key={master.id} className="py-4 space-y-2.5">
                              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                  <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white leading-snug">
                                    {master.name}
                                    {(master.level === 'advanced' || (master.prerequisiteCourses && master.prerequisiteCourses.length > 0) || master.prerequisiteQualification) && (
                                      <span className="ml-2 text-[12px] font-normal text-slate-500 dark:text-zinc-400">
                                        ({master.level === 'advanced' ? 'Advanced' : master.level || 'Prerequisites'})
                                      </span>
                                    )}
                                  </h3>
                                  <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-0.5 tabular-nums">
                                    {master.durationMonths || 6} {master.durationUnit === 'weeks' ? 'weeks' : 'months'} &middot;{' '}
                                    {master.admissionFeeEnabled && (master.admissionFee || 0) > 0
                                      ? `Admission ₹${Number(master.admissionFee).toLocaleString('en-IN')}`
                                      : 'Free admission'}{' '}
                                    &middot;{' '}
                                    {master.paymentMode === 'monthly'
                                      ? `₹${(master.fee ?? 14999).toLocaleString('en-IN')}/mo`
                                      : `₹${(master.fee ?? 14999).toLocaleString('en-IN')} one-time`}{' '}
                                    &middot;{' '}
                                    {master.requiresAdmissionExam === false
                                      ? 'No exam required'
                                      : master.admissionExam?.questions?.length
                                      ? `${master.admissionExam.questions.length} exam questions`
                                      : 'Default exam'}{' '}
                                    &middot;{' '}
                                    {masterAssignedNames.length === 0
                                      ? 'Unassigned'
                                      : `Instructors: ${masterAssignedNames
                                          .map(name => (currentUser.role === 'instructor' && name === currentUser.name ? 'You' : name))
                                          .join(', ')}`}
                                  </p>
                                  <p className="text-[13px] text-slate-600 dark:text-zinc-400 mt-1 leading-relaxed line-clamp-2 max-w-3xl">
                                    {master.description || 'No description added.'}
                                  </p>
                                </div>

                                <div className="flex items-center gap-3 text-[12px] shrink-0 whitespace-nowrap">
                                  {isAdminOrSubAdmin && onUpdateMasterCourse && (
                                    <button
                                      type="button"
                                      onClick={() => setAssignPopoverMasterId(isMasterAssignOpen ? null : master.id)}
                                      className="font-medium text-[#1B365D] dark:text-sky-400 hover:underline cursor-pointer"
                                    >
                                      {isMasterAssignOpen ? 'Done' : 'Assign'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => startEditMasterCourse(master)}
                                    className="font-medium text-slate-800 dark:text-zinc-200 hover:underline cursor-pointer"
                                    title="Edit course template"
                                  >
                                    Edit
                                  </button>
                                  {onDeleteMasterCourse && (
                                    <button
                                      type="button"
                                      onClick={() => setMasterToDelete(master)}
                                      className="font-medium text-rose-700 dark:text-rose-400 hover:underline cursor-pointer"
                                      title="Delete course template"
                                    >
                                      Delete
                                    </button>
                                  )}
                                </div>
                              </div>

                              {isAdminOrSubAdmin && onUpdateMasterCourse && isMasterAssignOpen && (
                                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-white/5">
                                  <span className="text-[12px] text-slate-500 dark:text-zinc-400 mr-1">
                                    Select instructors:
                                  </span>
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
                                            assignedInstructorIds: nextIds,
                                          });
                                        }}
                                        className={`px-2.5 py-1 rounded-md text-[12px] border cursor-pointer transition-colors ${
                                          checked
                                            ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white font-medium'
                                            : 'bg-white dark:bg-[#0f0f12] border-slate-300 dark:border-white/15 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-white/5'
                                        }`}
                                      >
                                        {checked ? `✓ ${ins.name}` : ins.name}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}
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
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setWhatsAppInitialTab('send');
                                      setWhatsAppTargetClassId(cl.id);
                                      setShowWhatsAppPanel(true);
                                    }}
                                    className="px-2 py-1 text-[11px] font-medium text-[#5D1E21] dark:text-zinc-200 hover:underline transition cursor-pointer font-sans whitespace-nowrap"
                                    title="Send WhatsApp reminder to enrolled students"
                                  >
                                    Remind
                                  </button>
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

      <AnimatePresence>
        {showPublishAdmissionModal && (
          <motion.div
            key="publish-admission-fee-modal"
            {...MODAL_BACKDROP_MOTION}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
            onClick={() => setShowPublishAdmissionModal(false)}
          >
            <motion.div
              {...MODAL_SPRING_MOTION}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-md bg-white dark:bg-[#09090b] border border-slate-200 dark:border-white/10 rounded-md overflow-hidden"
            >
              <div className="px-6 py-4 bg-[#F7F6F2] dark:bg-white/[0.02] border-b border-slate-200 dark:border-white/10">
                <h3 className="text-[18px] font-bold text-slate-900 dark:text-white font-[Georgia,'Times_New_Roman',serif]">
                  Admission fee for this batch
                </h3>
                <p className="text-[12.5px] text-slate-600 dark:text-zinc-400 mt-0.5">
                  Choose whether new students pay a separate admission fee when joining.
                </p>
              </div>

              <div className="p-6 space-y-4">
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPublishAdmissionFeeEnabled(false);
                      setModalAdmissionError('');
                    }}
                    className={`w-full p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                      !publishAdmissionFeeEnabled
                        ? 'border-slate-900 dark:border-white bg-[#F7F6F2] dark:bg-white/[0.04]'
                        : 'border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[13.5px] font-semibold text-slate-900 dark:text-white">
                      <span
                        aria-hidden="true"
                        className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                          !publishAdmissionFeeEnabled
                            ? 'border-slate-900 dark:border-white'
                            : 'border-slate-400 dark:border-zinc-500'
                        }`}
                      >
                        {!publishAdmissionFeeEnabled && (
                          <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white" />
                        )}
                      </span>
                      Free admission
                    </div>
                    <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 pl-5">
                      No admission charge. Students pay ₹{(Number(publishFee) || 0).toLocaleString('en-IN')}
                      {publishPaymentMode === 'monthly' ? '/month starting on enrollment.' : ' once to unlock the batch.'}
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPublishAdmissionFeeEnabled(true);
                      if (!Number(publishAdmissionFee)) setPublishAdmissionFee('500');
                      setModalAdmissionError('');
                    }}
                    className={`w-full p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                      publishAdmissionFeeEnabled
                        ? 'border-slate-900 dark:border-white bg-[#F7F6F2] dark:bg-white/[0.04]'
                        : 'border-slate-300 dark:border-white/15 bg-white dark:bg-transparent hover:bg-slate-50 dark:hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[13.5px] font-semibold text-slate-900 dark:text-white">
                      <span
                        aria-hidden="true"
                        className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                          publishAdmissionFeeEnabled
                            ? 'border-slate-900 dark:border-white'
                            : 'border-slate-400 dark:border-zinc-500'
                        }`}
                      >
                        {publishAdmissionFeeEnabled && (
                          <span className="w-2 h-2 rounded-full bg-slate-900 dark:bg-white" />
                        )}
                      </span>
                      Add admission fee
                    </div>
                    <p className="text-[12px] text-slate-600 dark:text-zinc-400 mt-1 pl-5">
                      {publishPaymentMode === 'monthly'
                        ? `Separate from monthly fee (₹${(Number(publishFee) || 0).toLocaleString('en-IN')}/mo). Students pay admission fee first, then monthly thereafter.`
                        : `Separate from course fee (₹${(Number(publishFee) || 0).toLocaleString('en-IN')}).`}
                    </p>
                  </button>
                </div>

                {publishAdmissionFeeEnabled && (
                  <div className="space-y-1.5">
                    <label
                      htmlFor="modal-admission-fee-input"
                      className="text-[13px] font-semibold text-slate-700 dark:text-zinc-300 block"
                    >
                      Admission fee amount (INR)
                    </label>
                    <input
                      id="modal-admission-fee-input"
                      type="number"
                      min="1"
                      autoFocus
                      placeholder="e.g. 500"
                      value={publishAdmissionFee}
                      onChange={e => {
                        setPublishAdmissionFee(e.target.value);
                        setModalAdmissionError('');
                      }}
                      className="w-full h-10 px-3 text-[13.5px] border border-slate-300 dark:border-white/15 rounded-md bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white font-semibold tabular-nums focus:outline-none focus:border-slate-600 dark:focus:border-white/40"
                    />
                  </div>
                )}

                {modalAdmissionError && (
                  <p className="text-[12.5px] text-rose-700 dark:text-rose-400">{modalAdmissionError}</p>
                )}

                <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowPublishAdmissionModal(false);
                      setModalAdmissionError('');
                    }}
                    className="px-4 py-2 border border-slate-300 dark:border-white/15 rounded-md text-[13px] font-medium text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (publishAdmissionFeeEnabled && (!Number.isFinite(Number(publishAdmissionFee)) || Number(publishAdmissionFee) <= 0)) {
                        setModalAdmissionError('Enter a valid admission fee greater than ₹0, or choose Free admission.');
                        return;
                      }
                      executePublishBatch(publishAdmissionFeeEnabled, publishAdmissionFee);
                    }}
                    className="px-5 py-2 bg-[#5D1E21] hover:bg-[#49171A] text-white rounded-md text-[13px] font-semibold cursor-pointer"
                  >
                    Confirm &amp; Publish Batch
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
