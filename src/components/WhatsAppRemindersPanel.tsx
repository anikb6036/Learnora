/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useState } from 'react';
import { ClassSchedule, UserAccount, WhatsAppDeliveryLog, WhatsAppReminderConfig } from '../types';
import { authFetch } from '../utils/authFetch';
import {
  DEFAULT_WHATSAPP_MESSAGE_TEMPLATE,
  buildServerScheduleSyncPayload,
  formatPreviewPhone,
  maskPhoneForDisplay,
  renderWhatsAppPreviewText,
  resolveEnrolledStudentsForClass,
} from '../utils/whatsappReminder';

interface WhatsAppRemindersPanelProps {
  schedules: ClassSchedule[];
  students: UserAccount[];
  config: WhatsAppReminderConfig;
  onSaveConfig: (next: WhatsAppReminderConfig) => void;
  initialTab?: 'settings' | 'send' | 'logs';
  initialClassId?: string | null;
  onClose: () => void;
}

interface TwilioStatusResponse {
  configured: boolean;
  missingVars: string[];
  fromNumberMasked: string | null;
  templateConfigured: boolean;
  scheduler: {
    enabled: boolean;
    leadMinutes: number;
    trackedClasses: number;
    trackedRecipients: number;
    lastSyncedAt: string | null;
    sentCount: number;
  };
}

const PLACEHOLDER_TOKENS = [
  { token: '{{studentName}}', label: 'Student name' },
  { token: '{{classTitle}}', label: 'Class title' },
  { token: '{{date}}', label: 'Date' },
  { token: '{{time}}', label: 'Time' },
  { token: '{{duration}}', label: 'Duration' },
  { token: '{{instructorName}}', label: 'Instructor' },
  { token: '{{location}}', label: 'Location' },
  { token: '{{meetingLinkLine}}', label: 'Meeting link' },
  { token: '{{noteLine}}', label: 'Custom note' },
];

const LEAD_TIME_OPTIONS = [
  { value: 15, label: '15 minutes before class' },
  { value: 30, label: '30 minutes before class' },
  { value: 60, label: '1 hour before class' },
  { value: 120, label: '2 hours before class' },
  { value: 1440, label: '1 day before class' },
];

const formatTimestamp = (iso: string | null | undefined): string => {
  if (!iso) return 'Not synced yet';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
};

export default function WhatsAppRemindersPanel({
  schedules,
  students,
  config,
  onSaveConfig,
  initialTab = 'settings',
  initialClassId = null,
  onClose,
}: WhatsAppRemindersPanelProps) {
  const [activeTab, setActiveTab] = useState<'settings' | 'send' | 'logs'>(initialTab);
  const [status, setStatus] = useState<TwilioStatusResponse | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);

  // Settings draft state
  const [draftConfig, setDraftConfig] = useState<WhatsAppReminderConfig>(config);
  const [isSaving, setIsSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Test send state
  const [testPhone, setTestPhone] = useState('');
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Manual send tab state
  const upcomingSchedules = useMemo(
    () =>
      schedules
        .filter((cl) => cl.status === 'scheduled')
        .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`)),
    [schedules]
  );

  const [selectedClassId, setSelectedClassId] = useState<string>(() => {
    if (initialClassId && schedules.some((s) => s.id === initialClassId)) return initialClassId;
    return upcomingSchedules[0]?.id || '';
  });
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [customNote, setCustomNote] = useState('');
  const [isSendingBatch, setIsSendingBatch] = useState(false);
  const [batchFeedback, setBatchFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
    results?: WhatsAppDeliveryLog[];
  } | null>(null);

  // Logs tab state
  const [logs, setLogs] = useState<WhatsAppDeliveryLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  useEffect(() => {
    setDraftConfig(config);
  }, [config]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialClassId && schedules.some((s) => s.id === initialClassId)) {
      setSelectedClassId(initialClassId);
    }
  }, [initialClassId, schedules]);

  const selectedClass = useMemo(
    () => upcomingSchedules.find((s) => s.id === selectedClassId) || null,
    [upcomingSchedules, selectedClassId]
  );

  const enrolledStudents = useMemo(() => {
    if (!selectedClass) return [];
    return resolveEnrolledStudentsForClass(selectedClass, students);
  }, [selectedClass, students]);

  useEffect(() => {
    // Auto-select enrolled students that have a valid phone number when the class changes
    const validIds = enrolledStudents
      .filter((st) => Boolean(formatPreviewPhone(st.phone, draftConfig.defaultCountryCode)))
      .map((st) => st.id);
    setSelectedStudentIds(validIds);
    setBatchFeedback(null);
  }, [selectedClassId, enrolledStudents, draftConfig.defaultCountryCode]);

  const fetchStatus = async () => {
    setLoadingStatus(true);
    setStatusError(null);
    try {
      const res = await authFetch('/api/whatsapp/status');
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatusError(data?.error || 'Could not load Twilio status.');
        setStatus(null);
      } else {
        setStatus(data as TwilioStatusResponse);
      }
    } catch {
      setStatusError('Network error while checking Twilio configuration.');
      setStatus(null);
    } finally {
      setLoadingStatus(false);
    }
  };

  const fetchLogs = async () => {
    setLoadingLogs(true);
    try {
      const res = await authFetch('/api/whatsapp/logs');
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data?.logs)) {
        setLogs(data.logs);
      }
    } catch {
      // Keep previous logs visible
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    void fetchStatus();
    void fetchLogs();
  }, []);

  const handleSaveAndSync = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveFeedback(null);

    const nextConfig: WhatsAppReminderConfig = {
      ...draftConfig,
      defaultCountryCode: draftConfig.defaultCountryCode.trim() || '+91',
      messageTemplate: draftConfig.messageTemplate.trim() || DEFAULT_WHATSAPP_MESSAGE_TEMPLATE,
      updatedAt: new Date().toISOString(),
    };

    try {
      const payload = buildServerScheduleSyncPayload(schedules, students, nextConfig);
      const res = await authFetch('/api/whatsapp/sync-schedules', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSaveFeedback({
          type: 'error',
          text: data?.error || 'Failed to sync schedule with reminder service.',
        });
      } else {
        onSaveConfig(nextConfig);
        setSaveFeedback({
          type: 'success',
          text: nextConfig.enabled
            ? `Saved and synced ${data.trackedClasses} upcoming classes (${data.trackedRecipients} enrolled recipients).`
            : 'Settings saved. Automated reminders are currently paused.',
        });
        void fetchStatus();
      }
    } catch {
      setSaveFeedback({
        type: 'error',
        text: 'Unable to reach the server to sync reminders.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSendTest = async () => {
    setTestFeedback(null);
    if (!testPhone.trim()) {
      setTestFeedback({ type: 'error', text: 'Enter a phone number to send a test message.' });
      return;
    }
    setIsSendingTest(true);
    try {
      const res = await authFetch('/api/whatsapp/test', {
        method: 'POST',
        body: JSON.stringify({
          phone: testPhone.trim(),
          defaultCountryCode: draftConfig.defaultCountryCode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok) {
        setTestFeedback({
          type: 'error',
          text: data?.error || 'Test WhatsApp message could not be sent.',
        });
      } else {
        setTestFeedback({
          type: 'success',
          text: `Test message queued via Twilio (SID: ${data.sid}).`,
        });
      }
      void fetchLogs();
    } catch {
      setTestFeedback({ type: 'error', text: 'Network error while sending test message.' });
    } finally {
      setIsSendingTest(false);
    }
  };

  const handleToggleStudent = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSendBatchReminder = async () => {
    if (!selectedClass) {
      setBatchFeedback({ type: 'error', text: 'Choose an upcoming class first.' });
      return;
    }
    const recipients = enrolledStudents
      .filter((st) => selectedStudentIds.includes(st.id))
      .map((st) => ({
        studentId: st.id,
        name: st.name,
        phone: st.phone || '',
      }));

    if (recipients.length === 0) {
      setBatchFeedback({ type: 'error', text: 'Select at least one enrolled student.' });
      return;
    }

    setIsSendingBatch(true);
    setBatchFeedback(null);
    try {
      const res = await authFetch('/api/whatsapp/send-reminders', {
        method: 'POST',
        body: JSON.stringify({
          classInfo: {
            id: selectedClass.id,
            title: selectedClass.title,
            subject: selectedClass.subject,
            date: selectedClass.date,
            time: selectedClass.time,
            duration: selectedClass.duration,
            instructorName: selectedClass.instructorName,
            location: selectedClass.location,
            meetingLink: selectedClass.meetingLink || '',
          },
          recipients,
          customNote: customNote.trim(),
          messageTemplate: draftConfig.messageTemplate,
          includeMeetingLink: draftConfig.includeMeetingLink,
          defaultCountryCode: draftConfig.defaultCountryCode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBatchFeedback({
          type: 'error',
          text: data?.error || 'Could not dispatch WhatsApp reminders.',
        });
      } else {
        const sent = Number(data?.sent || 0);
        const failed = Number(data?.failed || 0);
        const skipped = Number(data?.skipped || 0);
        setBatchFeedback({
          type: failed > 0 && sent === 0 ? 'error' : sent > 0 ? 'success' : 'info',
          text: `Sent: ${sent} · Failed: ${failed} · Skipped: ${skipped}`,
          results: Array.isArray(data?.results) ? data.results : undefined,
        });
        void fetchLogs();
        void fetchStatus();
      }
    } catch {
      setBatchFeedback({
        type: 'error',
        text: 'Network error while dispatching WhatsApp reminders.',
      });
    } finally {
      setIsSendingBatch(false);
    }
  };

  const insertToken = (token: string) => {
    setDraftConfig((prev) => ({
      ...prev,
      messageTemplate: `${prev.messageTemplate}${prev.messageTemplate.endsWith(' ') || !prev.messageTemplate ? '' : ' '}${token}`,
    }));
  };

  const previewText = useMemo(() => {
    const sampleClass = selectedClass || upcomingSchedules[0];
    return renderWhatsAppPreviewText(
      draftConfig.messageTemplate,
      {
        studentName: 'Aarav Sharma',
        classTitle: sampleClass?.title || 'JavaScript Fundamentals',
        subject: sampleClass?.subject || 'Web Development',
        date: sampleClass?.date || '2026-12-28',
        time: sampleClass?.time || '18:00',
        duration: sampleClass?.duration || 60,
        instructorName: sampleClass?.instructorName || 'Anik Baidya',
        location: sampleClass?.location || 'Learnora Live Classroom',
        meetingLink: sampleClass?.meetingLink || 'https://meet.google.com/abc-defg-hij',
        note: customNote.trim() || 'Please bring your previous exercise.',
      },
      draftConfig.includeMeetingLink
    );
  }, [draftConfig.messageTemplate, draftConfig.includeMeetingLink, selectedClass, upcomingSchedules, customNote]);

  return (
    <div className="mb-8 border border-slate-200 dark:border-white/10 rounded-md overflow-hidden bg-white dark:bg-[#09090b]">
      {/* Header strip */}
      <div className="px-6 py-4 bg-[#F7F6F2] dark:bg-white/[0.02] border-b border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-[19px] font-bold text-slate-900 dark:text-white font-[Georgia,'Times_New_Roman',serif]">
            WhatsApp Class Reminders
          </h2>
          <p className="text-[13px] text-slate-600 dark:text-zinc-400 mt-0.5">
            Schedule automated reminders before class start or send instant alerts through Twilio.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-[13px] font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:underline cursor-pointer self-start sm:self-center whitespace-nowrap"
        >
          Close
        </button>
      </div>

      {/* Underline tabs */}
      <div className="px-6 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center gap-6 bg-white dark:bg-[#09090b]">
        {(
          [
            { id: 'settings', label: 'Automation & Settings' },
            { id: 'send', label: 'Send Now' },
            { id: 'logs', label: `Delivery Log (${logs.length})` },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                if (tab.id === 'logs') void fetchLogs();
              }}
              className={`py-3 text-[13.5px] font-medium border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'border-[#5D1E21] text-slate-900 dark:border-white dark:text-white'
                  : 'border-transparent text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="p-6">
        {/* Connection summary line */}
        <div className="pb-5 mb-6 border-b border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 text-[13px]">
          <div className="text-slate-700 dark:text-zinc-300">
            {loadingStatus ? (
              <span>Checking Twilio connection…</span>
            ) : statusError ? (
              <span className="text-rose-700 dark:text-rose-400">{statusError}</span>
            ) : status?.configured ? (
              <span>
                Twilio connected
                {status.fromNumberMasked ? ` · Sender ${status.fromNumberMasked}` : ''}
                {status.templateConfigured ? ' · Approved content template active' : ' · Direct message mode'}
              </span>
            ) : (
              <span>
                Twilio credentials required:{' '}
                <span className="font-mono text-[12px] text-[#5D1E21] dark:text-rose-300">
                  {(status?.missingVars || ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_WHATSAPP_FROM']).join(', ')}
                </span>{' '}
                in environment secrets.
              </span>
            )}
          </div>
          {status?.scheduler && (
            <span className="text-[12.5px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
              {status.scheduler.enabled ? `Auto active (${status.scheduler.leadMinutes} min prior)` : 'Auto paused'} ·{' '}
              {status.scheduler.trackedClasses} classes · Synced {formatTimestamp(status.scheduler.lastSyncedAt)}
            </span>
          )}
        </div>

        {/* SETTINGS TAB */}
        {activeTab === 'settings' && (
          <form onSubmit={handleSaveAndSync} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-5">
              <label className="flex items-start gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={draftConfig.enabled}
                  onChange={(e) => setDraftConfig((prev) => ({ ...prev, enabled: e.target.checked }))}
                  className="mt-1 h-4 w-4 rounded border-slate-300 accent-[#5D1E21] cursor-pointer"
                />
                <span>
                  <span className="block text-[14px] font-medium text-slate-900 dark:text-white">
                    Enable automated WhatsApp reminders
                  </span>
                  <span className="block text-[12.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                    The server checks upcoming classes every minute and messages enrolled students automatically once each class enters the lead window.
                  </span>
                </span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="wa-lead-time"
                    className="block text-[13px] font-medium text-slate-700 dark:text-zinc-300 mb-1.5"
                  >
                    Send reminder before start
                  </label>
                  <select
                    id="wa-lead-time"
                    value={draftConfig.leadMinutes}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({ ...prev, leadMinutes: Number(e.target.value) }))
                    }
                    className="w-full h-10 px-3 text-[13.5px] bg-white dark:bg-[#0f0f12] border border-slate-300 dark:border-white/15 rounded-md text-slate-900 dark:text-white focus:outline-none focus:border-[#5D1E21] dark:focus:border-white/40 cursor-pointer"
                  >
                    {LEAD_TIME_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="wa-country-code"
                    className="block text-[13px] font-medium text-slate-700 dark:text-zinc-300 mb-1.5"
                  >
                    Default country code
                  </label>
                  <input
                    id="wa-country-code"
                    type="text"
                    value={draftConfig.defaultCountryCode}
                    onChange={(e) =>
                      setDraftConfig((prev) => ({ ...prev, defaultCountryCode: e.target.value }))
                    }
                    placeholder="+91"
                    className="w-full h-10 px-3 text-[13.5px] bg-white dark:bg-[#0f0f12] border border-slate-300 dark:border-white/15 rounded-md text-slate-900 dark:text-white focus:outline-none focus:border-[#5D1E21] dark:focus:border-white/40 tabular-nums"
                  />
                  <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-1">
                    Applied to 10-digit student phone numbers without a country prefix.
                  </p>
                </div>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={draftConfig.includeMeetingLink}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({ ...prev, includeMeetingLink: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 accent-[#5D1E21] cursor-pointer"
                />
                <span className="text-[13.5px] text-slate-700 dark:text-zinc-300">
                  Include classroom or Google Meet link when available
                </span>
              </label>

              <div>
                <div className="flex items-baseline justify-between mb-1.5">
                  <label
                    htmlFor="wa-template"
                    className="text-[13px] font-medium text-slate-700 dark:text-zinc-300"
                  >
                    Message template
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftConfig((prev) => ({
                        ...prev,
                        messageTemplate: DEFAULT_WHATSAPP_MESSAGE_TEMPLATE,
                      }))
                    }
                    className="text-[12px] text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:underline cursor-pointer"
                  >
                    Reset default
                  </button>
                </div>
                <textarea
                  id="wa-template"
                  rows={4}
                  value={draftConfig.messageTemplate}
                  onChange={(e) =>
                    setDraftConfig((prev) => ({ ...prev, messageTemplate: e.target.value }))
                  }
                  className="w-full p-3 text-[13.5px] leading-relaxed bg-white dark:bg-[#0f0f12] border border-slate-300 dark:border-white/15 rounded-md text-slate-900 dark:text-white focus:outline-none focus:border-[#5D1E21] dark:focus:border-white/40"
                />
                <div className="flex flex-wrap gap-x-3 gap-y-1.5 mt-2">
                  <span className="text-[12px] text-slate-500 dark:text-zinc-400">Insert:</span>
                  {PLACEHOLDER_TOKENS.map((item) => (
                    <button
                      key={item.token}
                      type="button"
                      onClick={() => insertToken(item.token)}
                      className="text-[12px] text-slate-700 dark:text-zinc-300 hover:text-[#5D1E21] dark:hover:text-white underline decoration-slate-300 dark:decoration-white/25 cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {saveFeedback && (
                <p
                  className={`text-[13px] ${
                    saveFeedback.type === 'success'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {saveFeedback.text}
                </p>
              )}

              <div className="pt-1 flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 bg-[#5D1E21] hover:bg-[#49171A] disabled:opacity-60 text-white text-[13.5px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isSaving ? 'Saving & syncing…' : 'Save settings & sync schedule'}
                </button>
              </div>
            </div>

            {/* Right column: Preview + Test message */}
            <div className="lg:col-span-5 lg:border-l lg:border-slate-200 dark:lg:border-white/10 lg:pl-8 space-y-6">
              <div>
                <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white mb-2">
                  Sample WhatsApp preview
                </h3>
                <p className="text-[13.5px] text-slate-700 dark:text-zinc-300 whitespace-pre-line leading-relaxed bg-[#F7F6F2] dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 rounded-md p-4">
                  {previewText}
                </p>
              </div>

              <div className="border-t border-slate-200 dark:border-white/10 pt-5 space-y-3">
                <h3 className="text-[13px] font-semibold text-slate-900 dark:text-white">
                  Send a test message
                </h3>
                <p className="text-[12.5px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                  Verify your Twilio WhatsApp sender or Sandbox connection before enabling automated sends.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="tel"
                    value={testPhone}
                    onChange={(e) => setTestPhone(e.target.value)}
                    placeholder="+919876543210"
                    aria-label="Test recipient WhatsApp phone number"
                    className="flex-1 h-9 px-3 text-[13px] bg-white dark:bg-[#0f0f12] border border-slate-300 dark:border-white/15 rounded-md text-slate-900 dark:text-white focus:outline-none focus:border-[#5D1E21] dark:focus:border-white/40 tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={handleSendTest}
                    disabled={isSendingTest}
                    className="h-9 px-4 border border-slate-300 dark:border-white/20 text-[13px] font-medium text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/5 disabled:opacity-60 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isSendingTest ? 'Sending…' : 'Send test'}
                  </button>
                </div>
                {testFeedback && (
                  <p
                    className={`text-[12.5px] ${
                      testFeedback.type === 'success'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {testFeedback.text}
                  </p>
                )}
              </div>

              <div className="border-t border-slate-200 dark:border-white/10 pt-4 text-[12px] text-slate-500 dark:text-zinc-400 leading-relaxed space-y-1">
                <p>
                  For business-initiated reminders outside the 24-hour WhatsApp reply window, set{' '}
                  <span className="font-mono">TWILIO_WHATSAPP_TEMPLATE_SID</span> to an approved Twilio Content Template.
                </p>
              </div>
            </div>
          </form>
        )}

        {/* SEND NOW TAB */}
        {activeTab === 'send' && (
          <div className="space-y-6">
            {upcomingSchedules.length === 0 ? (
              <p className="text-[13.5px] text-slate-500 dark:text-zinc-400 py-4">
                No upcoming scheduled classes are available to send reminders for.
              </p>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div>
                    <label
                      htmlFor="wa-send-class"
                      className="block text-[13px] font-medium text-slate-700 dark:text-zinc-300 mb-1.5"
                    >
                      Upcoming class
                    </label>
                    <select
                      id="wa-send-class"
                      value={selectedClassId}
                      onChange={(e) => setSelectedClassId(e.target.value)}
                      className="w-full h-10 px-3 text-[13.5px] bg-white dark:bg-[#0f0f12] border border-slate-300 dark:border-white/15 rounded-md text-slate-900 dark:text-white focus:outline-none focus:border-[#5D1E21] dark:focus:border-white/40 cursor-pointer"
                    >
                      {upcomingSchedules.map((cl) => (
                        <option key={cl.id} value={cl.id}>
                          {cl.title} — {cl.date} at {cl.time}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="wa-custom-note"
                      className="block text-[13px] font-medium text-slate-700 dark:text-zinc-300 mb-1.5"
                    >
                      Optional note
                    </label>
                    <input
                      id="wa-custom-note"
                      type="text"
                      maxLength={300}
                      value={customNote}
                      onChange={(e) => setCustomNote(e.target.value)}
                      placeholder="e.g. Please join 5 minutes early"
                      className="w-full h-10 px-3 text-[13.5px] bg-white dark:bg-[#0f0f12] border border-slate-300 dark:border-white/15 rounded-md text-slate-900 dark:text-white focus:outline-none focus:border-[#5D1E21] dark:focus:border-white/40"
                    />
                  </div>
                </div>

                {/* Enrolled recipients list */}
                <div className="border-t border-slate-200 dark:border-white/10 pt-5">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
                    <h3 className="text-[14px] font-semibold text-slate-900 dark:text-white">
                      Enrolled students ({enrolledStudents.length})
                    </h3>
                    {enrolledStudents.length > 0 && (
                      <div className="flex items-center gap-4 text-[12.5px]">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedStudentIds(
                              enrolledStudents
                                .filter((st) => Boolean(formatPreviewPhone(st.phone, draftConfig.defaultCountryCode)))
                                .map((st) => st.id)
                            )
                          }
                          className="text-slate-600 dark:text-zinc-300 hover:underline cursor-pointer"
                        >
                          Select valid numbers
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedStudentIds([])}
                          className="text-slate-500 dark:text-zinc-400 hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    )}
                  </div>

                  {enrolledStudents.length === 0 ? (
                    <p className="text-[13px] text-slate-500 dark:text-zinc-400 py-3">
                      No students are currently matched to this class.
                    </p>
                  ) : (
                    <div className="overflow-x-auto -mx-6">
                      <table className="w-full text-left border-collapse text-[13px]">
                        <thead>
                          <tr className="border-y border-slate-200 dark:border-white/10 bg-[#FAF9F6] dark:bg-white/[0.02] text-slate-600 dark:text-zinc-400">
                            <th className="py-2.5 pl-6 pr-3 font-medium w-10">Send</th>
                            <th className="py-2.5 px-3 font-medium">Student</th>
                            <th className="py-2.5 px-3 font-medium">Batch / Course</th>
                            <th className="py-2.5 pl-3 pr-6 font-medium">WhatsApp Number</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                          {enrolledStudents.map((st) => {
                            const formatted = formatPreviewPhone(st.phone, draftConfig.defaultCountryCode);
                            const checked = selectedStudentIds.includes(st.id);
                            return (
                              <tr key={st.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                                <td className="py-2.5 pl-6 pr-3">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={!formatted}
                                    onChange={() => handleToggleStudent(st.id)}
                                    aria-label={`Select ${st.name}`}
                                    className="h-4 w-4 rounded border-slate-300 accent-[#5D1E21] disabled:opacity-40 cursor-pointer"
                                  />
                                </td>
                                <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-white">
                                  {st.name}
                                </td>
                                <td className="py-2.5 px-3 text-slate-600 dark:text-zinc-400">
                                  {[st.course, st.batch].filter(Boolean).join(' · ') || '—'}
                                </td>
                                <td className="py-2.5 pl-3 pr-6 tabular-nums">
                                  {formatted ? (
                                    <span className="text-slate-700 dark:text-zinc-300">
                                      {maskPhoneForDisplay(formatted)}
                                    </span>
                                  ) : (
                                    <span className="text-amber-700 dark:text-amber-400">
                                      Missing or invalid phone
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {batchFeedback && (
                  <div className="space-y-2">
                    <p
                      className={`text-[13.5px] font-medium ${
                        batchFeedback.type === 'success'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : batchFeedback.type === 'error'
                          ? 'text-rose-700 dark:text-rose-400'
                          : 'text-slate-700 dark:text-zinc-300'
                      }`}
                    >
                      {batchFeedback.text}
                    </p>
                    {batchFeedback.results && batchFeedback.results.some((r) => r.error) && (
                      <ul className="text-[12.5px] text-slate-600 dark:text-zinc-400 space-y-1">
                        {batchFeedback.results
                          .filter((r) => r.error)
                          .slice(0, 6)
                          .map((r) => (
                            <li key={r.id}>
                              {r.studentName}: {r.error}
                            </li>
                          ))}
                      </ul>
                    )}
                  </div>
                )}

                <div className="pt-1 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={isSendingBatch || selectedStudentIds.length === 0}
                    onClick={handleSendBatchReminder}
                    className="px-5 py-2.5 bg-[#5D1E21] hover:bg-[#49171A] disabled:opacity-55 text-white text-[13.5px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isSendingBatch
                      ? 'Sending reminders…'
                      : `Send reminder to ${selectedStudentIds.length} student${selectedStudentIds.length === 1 ? '' : 's'}`}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* DELIVERY LOG TAB */}
        {activeTab === 'logs' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px] text-slate-600 dark:text-zinc-400">
                Recent manual, automated, and test dispatches recorded by the server.
              </p>
              <button
                type="button"
                onClick={fetchLogs}
                disabled={loadingLogs}
                className="text-[13px] font-medium text-slate-700 dark:text-zinc-300 hover:underline cursor-pointer whitespace-nowrap"
              >
                {loadingLogs ? 'Refreshing…' : 'Refresh'}
              </button>
            </div>

            {logs.length === 0 ? (
              <p className="text-[13.5px] text-slate-500 dark:text-zinc-400 py-6 border-t border-slate-200 dark:border-white/10">
                No WhatsApp reminder messages have been sent yet.
              </p>
            ) : (
              <div className="overflow-x-auto -mx-6">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-y border-slate-200 dark:border-white/10 bg-[#FAF9F6] dark:bg-white/[0.02] text-slate-600 dark:text-zinc-400">
                      <th className="py-2.5 pl-6 pr-3 font-medium">Time</th>
                      <th className="py-2.5 px-3 font-medium">Recipient</th>
                      <th className="py-2.5 px-3 font-medium">Class</th>
                      <th className="py-2.5 px-3 font-medium">Mode</th>
                      <th className="py-2.5 px-3 font-medium">Status</th>
                      <th className="py-2.5 pl-3 pr-6 font-medium">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                    {logs.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-2.5 pl-6 pr-3 text-slate-600 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                          {formatTimestamp(entry.sentAt)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-900 dark:text-white">
                          {entry.studentName}
                          <span className="block text-[12px] text-slate-500 dark:text-zinc-400 tabular-nums">
                            {entry.phone}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 dark:text-zinc-300">
                          {entry.classTitle}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-zinc-400 capitalize">
                          {entry.mode}
                        </td>
                        <td
                          className={`py-2.5 px-3 font-medium capitalize ${
                            entry.status === 'sent'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : entry.status === 'failed'
                              ? 'text-rose-700 dark:text-rose-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {entry.status}
                        </td>
                        <td className="py-2.5 pl-3 pr-6 text-[12px] text-slate-500 dark:text-zinc-400 max-w-xs truncate" title={entry.error || entry.twilioSid || ''}>
                          {entry.error || entry.twilioSid || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
