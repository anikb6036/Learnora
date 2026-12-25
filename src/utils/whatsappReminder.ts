/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ClassSchedule, UserAccount, WhatsAppReminderConfig } from '../types';

export const DEFAULT_WHATSAPP_MESSAGE_TEMPLATE =
  'Hello {{studentName}}, reminder from Learnora: your class "{{classTitle}}" starts on {{date}} at {{time}} ({{duration}} min) with {{instructorName}}. Location: {{location}}.{{meetingLinkLine}}{{noteLine}}';

export const DEFAULT_WHATSAPP_CONFIG: WhatsAppReminderConfig = {
  enabled: false,
  leadMinutes: 30,
  includeMeetingLink: true,
  defaultCountryCode: '+91',
  messageTemplate: DEFAULT_WHATSAPP_MESSAGE_TEMPLATE,
};

/**
 * Resolves enrolled students for a scheduled class using the same rules as ScheduleManager attendance.
 */
export const resolveEnrolledStudentsForClass = (
  cl: ClassSchedule,
  students: UserAccount[]
): UserAccount[] => {
  return students.filter((u) => {
    const isExplicitlyEnrolled = cl.enrolledStudentIds?.includes(u.id);
    const isMyCourse =
      Boolean(cl.course && u.course && cl.course.toLowerCase() === u.course.toLowerCase());
    const isAllCourse = !cl.course || cl.course === 'All';
    const matchesCourse = isMyCourse || isAllCourse || isExplicitlyEnrolled;

    const isMyBatch =
      Boolean(cl.batch && u.batch && cl.batch.toLowerCase() === u.batch.toLowerCase());
    const isAllBatch = !cl.batch || cl.batch === 'All';
    const matchesBatch = isMyBatch || isAllBatch || isExplicitlyEnrolled;

    return matchesCourse && matchesBatch;
  });
};

/**
 * Client-side preview formatter for phone numbers (strict validation also runs on the server).
 */
export const formatPreviewPhone = (
  rawPhone: string | undefined,
  defaultCountryCode = '+91'
): string | null => {
  if (!rawPhone) return null;
  const trimmed = rawPhone.trim();
  if (!trimmed) return null;
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return null;

  let candidate = '';
  if (trimmed.startsWith('+')) {
    candidate = `+${digits}`;
  } else if (digits.length === 10) {
    const ccDigits = defaultCountryCode.replace(/\D/g, '') || '91';
    candidate = `+${ccDigits}${digits}`;
  } else if (digits.length >= 11 && digits.length <= 15) {
    candidate = `+${digits}`;
  } else {
    return null;
  }

  return /^\+[1-9]\d{7,14}$/.test(candidate) ? candidate : null;
};

export const maskPhoneForDisplay = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  if (digits.length <= 4) return phone;
  return `${phone.startsWith('+') ? '+' : ''}${'•'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
};

export const renderWhatsAppPreviewText = (
  template: string,
  sample: {
    studentName: string;
    classTitle: string;
    subject: string;
    date: string;
    time: string;
    duration: number;
    instructorName: string;
    location: string;
    meetingLink?: string;
    note?: string;
  },
  includeMeetingLink: boolean
): string => {
  const safeLink =
    includeMeetingLink && sample.meetingLink && /^https?:\/\//i.test(sample.meetingLink.trim())
      ? sample.meetingLink.trim()
      : '';
  const meetingLinkLine = safeLink ? `\nJoin link: ${safeLink}` : '';
  const noteLine = sample.note && sample.note.trim() ? `\nNote: ${sample.note.trim()}` : '';

  return (template || DEFAULT_WHATSAPP_MESSAGE_TEMPLATE)
    .replace(/\{\{studentName\}\}/g, sample.studentName)
    .replace(/\{\{classTitle\}\}/g, sample.classTitle)
    .replace(/\{\{subject\}\}/g, sample.subject)
    .replace(/\{\{date\}\}/g, sample.date)
    .replace(/\{\{time\}\}/g, sample.time)
    .replace(/\{\{duration\}\}/g, String(sample.duration))
    .replace(/\{\{instructorName\}\}/g, sample.instructorName)
    .replace(/\{\{location\}\}/g, sample.location)
    .replace(/\{\{meetingLink\}\}/g, safeLink)
    .replace(/\{\{meetingLinkLine\}\}/g, meetingLinkLine)
    .replace(/\{\{noteLine\}\}/g, noteLine)
    .replace(/\{\{note\}\}/g, sample.note?.trim() || '');
};

export const buildServerScheduleSyncPayload = (
  schedules: ClassSchedule[],
  students: UserAccount[],
  config: WhatsAppReminderConfig
) => {
  const activeSchedules = schedules
    .filter((s) => s.status === 'scheduled' && Boolean(s.date) && Boolean(s.time))
    .slice(0, 100)
    .map((cl) => {
      const recipients = resolveEnrolledStudentsForClass(cl, students)
        .filter((st) => Boolean(st.phone && st.phone.trim()))
        .slice(0, 50)
        .map((st) => ({
          studentId: st.id,
          name: st.name,
          phone: st.phone || '',
        }));

      return {
        id: cl.id,
        title: cl.title,
        subject: cl.subject,
        date: cl.date,
        time: cl.time,
        duration: Number(cl.duration) || 60,
        instructorName: cl.instructorName,
        location: cl.location,
        meetingLink: cl.meetingLink || '',
        status: cl.status,
        recipients,
      };
    });

  return {
    config: {
      enabled: Boolean(config.enabled),
      leadMinutes: Number(config.leadMinutes) || 30,
      includeMeetingLink: Boolean(config.includeMeetingLink),
      defaultCountryCode: config.defaultCountryCode || '+91',
      messageTemplate: config.messageTemplate || DEFAULT_WHATSAPP_MESSAGE_TEMPLATE,
    },
    timezoneOffsetMinutes: new Date().getTimezoneOffset(),
    schedules: activeSchedules,
  };
};
