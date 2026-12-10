/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { ClassNoteAttachment, ClassSchedule, UserAccount } from '../types';
import {
  X,
  FileText,
  BookOpen,
  Calendar,
  Clock,
  User,
  Upload,
  Link as LinkIcon,
  Trash2,
  Download,
  ExternalLink,
  Video,
  CheckCircle2,
  Paperclip,
  Plus,
  AlertCircle
} from 'lucide-react';
import { motion } from 'motion/react';
import { MODAL_BACKDROP_MOTION, MODAL_SPRING_MOTION } from '../utils/modalMotion';

interface ClassNotesModalProps {
  schedule: ClassSchedule;
  currentUser: UserAccount;
  mode: 'edit' | 'view';
  onClose: () => void;
  onSaveNotes?: (updatedClass: ClassSchedule) => void;
  onOpenClassroom?: (schedule: ClassSchedule) => void;
}

const MAX_ATTACHMENT_BYTES = 500 * 1024; // 500 KB for non-image files (images auto-compress)

const BLOCKED_EXTENSIONS = ['.html', '.htm', '.svg', '.exe', '.bat', '.cmd', '.sh', '.msi', '.js'];

export const sanitizeSafeUrl = (rawUrl?: string): string | null => {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();

  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('data:text/html') ||
    lower.startsWith('data:image/svg+xml') ||
    lower.startsWith('data:application/xhtml+xml') ||
    lower.startsWith('data:text/javascript') ||
    lower.startsWith('data:application/javascript')
  ) {
    return null;
  }

  if (lower.startsWith('data:')) {
    return trimmed;
  }

  if (lower.startsWith('https://') || lower.startsWith('http://')) {
    return trimmed;
  }

  // If user pasted a bare domain like docs.google.com/..., safely prepend https://
  if (!/^[a-z0-9+.-]+:/i.test(trimmed)) {
    return `https://${trimmed}`;
  }

  return null;
};

const compressNoteImage = (file: File, maxBytes = 280 * 1024): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.onload = () => {
      const originalDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!originalDataUrl) return reject(new Error('Empty image data.'));
      if (file.size <= maxBytes) {
        return resolve(originalDataUrl);
      }

      const img = new window.Image();
      img.onerror = () => reject(new Error('Failed to decode image for compression.'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        const maxDim = 1400;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(originalDataUrl);
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.82;
        let out = canvas.toDataURL('image/jpeg', quality);
        while (out.length > maxBytes * 1.37 && quality > 0.35) {
          quality -= 0.1;
          out = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(out);
      };
      img.src = originalDataUrl;
    };
    reader.readAsDataURL(file);
  });
};

export default function ClassNotesModal({
  schedule,
  currentUser,
  mode,
  onClose,
  onSaveNotes,
  onOpenClassroom
}: ClassNotesModalProps) {
  const [notesText, setNotesText] = useState(schedule.classNotes || '');
  const [attachments, setAttachments] = useState<ClassNoteAttachment[]>(schedule.classNotesAttachments || []);
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Sync only when switching to a different class schedule ID so live snapshot updates don't wipe unsaved edits
  useEffect(() => {
    setNotesText(schedule.classNotes || '');
    setAttachments(schedule.classNotesAttachments || []);
    setLinkTitle('');
    setLinkUrl('');
    setErrorMsg(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schedule.id]);

  const canEdit =
    mode === 'edit' &&
    (['admin', 'sub-admin'].includes(currentUser.role) ||
      (currentUser.role === 'instructor' && currentUser.id === schedule.instructorId));

  const safeMeetingHref = sanitizeSafeUrl(schedule.meetingLink);

  const handleAddLink = (): ClassNoteAttachment | null => {
    setErrorMsg(null);
    const sanitized = sanitizeSafeUrl(linkUrl);
    if (!sanitized) {
      setErrorMsg('Please enter a valid http:// or https:// resource URL.');
      return null;
    }

    const newItem: ClassNoteAttachment = {
      id: `note-att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: linkTitle.trim() || sanitized,
      url: sanitized
    };

    setAttachments(prev => [...prev, newItem]);
    setLinkTitle('');
    setLinkUrl('');
    return newItem;
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    if (BLOCKED_EXTENSIONS.some(ext => lowerName.endsWith(ext))) {
      setErrorMsg('Executable, HTML, and SVG files are blocked for security. Upload PDF, Word/PPT, image, text, or ZIP files, or paste a share link.');
      return;
    }

    setIsReadingFile(true);
    try {
      if (file.type.startsWith('image/')) {
        const compressedDataUrl = await compressNoteImage(file);
        const safeData = sanitizeSafeUrl(compressedDataUrl);
        if (!safeData) {
          setErrorMsg('Unsupported or unsafe image format.');
          return;
        }
        const newItem: ClassNoteAttachment = {
          id: `note-file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: file.name,
          fileDataUrl: safeData,
          fileName: file.name,
          fileMimeType: safeData.startsWith('data:image/jpeg;') ? 'image/jpeg' : (file.type || 'image/png'),
          fileSize: Math.round((safeData.length * 3) / 4)
        };
        setAttachments(prev => [...prev, newItem]);
        return;
      }

      if (file.size > MAX_ATTACHMENT_BYTES) {
        setErrorMsg(`"${file.name}" (${Math.round(file.size / 1024)} KB) exceeds the 500 KB direct upload limit. Upload larger files to Google Drive and attach the link below.`);
        return;
      }

      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(new Error('Could not read the selected file.'));
        reader.readAsDataURL(file);
      });

      const safeData = sanitizeSafeUrl(dataUrl);
      if (!safeData) {
        setErrorMsg('Unsupported or unsafe file format.');
        return;
      }

      const newItem: ClassNoteAttachment = {
        id: `note-file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: file.name,
        fileDataUrl: safeData,
        fileName: file.name,
        fileMimeType: file.type || 'application/octet-stream',
        fileSize: file.size
      };

      setAttachments(prev => [...prev, newItem]);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not process the selected file.');
    } finally {
      setIsReadingFile(false);
    }
  };

  const handleRemoveAttachment = (id: string) => {
    setAttachments(prev => prev.filter(att => att.id !== id));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !onSaveNotes || isReadingFile) return;

    setErrorMsg(null);
    let finalAttachments = [...attachments];

    // If instructor typed a link in the input box and clicked Save directly without clicking "+ Add Link", include it automatically
    if (linkUrl.trim()) {
      const sanitizedPendingLink = sanitizeSafeUrl(linkUrl);
      if (!sanitizedPendingLink) {
        setErrorMsg('The resource URL entered is not valid. Please fix or clear the link field before saving.');
        return;
      }
      const pendingLinkItem: ClassNoteAttachment = {
        id: `note-att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: linkTitle.trim() || sanitizedPendingLink,
        url: sanitizedPendingLink
      };
      finalAttachments.push(pendingLinkItem);
      setAttachments(finalAttachments);
      setLinkTitle('');
      setLinkUrl('');
    }

    const trimmed = notesText.trim();
    if (!trimmed && finalAttachments.length === 0) {
      setErrorMsg('Please write post-class notes or attach at least one study resource before saving.');
      return;
    }

    setIsSaving(true);
    const cleanAttachments = finalAttachments.map(att => ({
      id: att.id,
      title: att.title,
      ...(att.url ? { url: att.url } : {}),
      ...(att.fileDataUrl ? { fileDataUrl: att.fileDataUrl } : {}),
      ...(att.fileName ? { fileName: att.fileName } : {}),
      ...(att.fileMimeType ? { fileMimeType: att.fileMimeType } : {}),
      ...(typeof att.fileSize === 'number' ? { fileSize: att.fileSize } : {})
    }));

    const updatedClass: ClassSchedule = {
      ...schedule,
      classNotes: notesText,
      classNotesUpdatedAt: new Date().toISOString(),
      classNotesUpdatedBy: currentUser.name,
      classNotesAttachments: cleanAttachments
    };

    onSaveNotes(updatedClass);
    setIsSaving(false);
    onClose();
  };

  const formattedUpdatedAt = schedule.classNotesUpdatedAt
    ? new Date(schedule.classNotesUpdatedAt).toLocaleString([], {
        dateStyle: 'medium',
        timeStyle: 'short'
      })
    : null;

  const visibleAttachments = (schedule.classNotesAttachments || []).filter(
    att => Boolean(sanitizeSafeUrl(att.url) || sanitizeSafeUrl(att.fileDataUrl))
  );

  return (
    <motion.div
      {...MODAL_BACKDROP_MOTION}
      className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <motion.div
        {...MODAL_SPRING_MOTION}
        className="w-full max-w-2xl bg-white dark:bg-[#0B0C10] border border-slate-200 dark:border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-100 dark:border-white/10 flex items-start justify-between gap-4 bg-slate-50/70 dark:bg-white/[0.02]">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20">
                <BookOpen className="w-3 h-3" />
                {canEdit ? 'Post-Class Notes Editor' : 'Class Workspace & Notes'}
              </span>
              {schedule.course && schedule.course !== 'All' && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-700 dark:bg-white/5 dark:text-slate-300 border border-slate-200 dark:border-white/10">
                  {schedule.course}
                </span>
              )}
              {schedule.batch && schedule.batch !== 'All' && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300 border border-amber-200 dark:border-amber-500/20">
                  Batch: {schedule.batch}
                </span>
              )}
            </div>

            <h3 className="text-lg font-bold text-slate-900 dark:text-white leading-snug truncate">
              {schedule.title}
            </h3>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-gray-400">
              <span className="flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-slate-400" />
                {schedule.instructorName}
              </span>
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                {schedule.date} at {schedule.time}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                {schedule.duration} mins
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 dark:hover:text-white dark:hover:bg-white/10 transition cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {canEdit ? (
            <form id="class-notes-form" onSubmit={handleSave} className="space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Post-Class Summary & Study Notes
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Exact formatting & line breaks are preserved for students
                  </span>
                </div>
                <textarea
                  value={notesText}
                  onChange={(e) => setNotesText(e.target.value)}
                  rows={8}
                  placeholder="Write key takeaways, code snippets, formulas, homework instructions, or revision notes covered in this class..."
                  className="w-full px-4 py-3 text-sm bg-slate-50/70 dark:bg-zinc-900/60 border border-slate-200 dark:border-white/10 rounded-2xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/30 font-sans leading-relaxed whitespace-pre-wrap"
                />
              </div>

              {/* Attachments builder */}
              <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/50 dark:bg-white/[0.02] space-y-3.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    Notes Files & Reference Links (Optional)
                  </h4>
                  <label className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-transparent border border-slate-300 dark:border-white/20 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 transition ${isReadingFile ? 'opacity-50 cursor-wait' : 'cursor-pointer'}`}>
                    <Upload className="w-3.5 h-3.5" />
                    {isReadingFile ? 'Uploading File...' : 'Upload File (PDF, Docs, Image)'}
                    <input
                      type="file"
                      disabled={isReadingFile}
                      accept=".pdf,.txt,.md,.csv,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip,.png,.jpg,.jpeg,.webp,application/pdf,text/plain,image/*"
                      onChange={handleFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={linkTitle}
                    onChange={(e) => setLinkTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && linkUrl.trim()) {
                        e.preventDefault();
                        handleAddLink();
                      }
                    }}
                    placeholder="Resource title (e.g. Slides / GitHub Repo)"
                    className="sm:col-span-5 px-3 py-2 text-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                  <input
                    type="text"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && linkUrl.trim()) {
                        e.preventDefault();
                        handleAddLink();
                      }
                    }}
                    placeholder="https://drive.google.com/..."
                    className="sm:col-span-5 px-3 py-2 text-xs bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddLink()}
                    className="sm:col-span-2 px-3 py-2 bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Link
                  </button>
                </div>

                {attachments.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      {attachments.length} attachment{attachments.length === 1 ? '' : 's'} ready to publish:
                    </p>
                    {attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-white/10"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {att.url ? (
                            <LinkIcon className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                          ) : (
                            <FileText className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          )}
                          <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                            {att.title}
                          </span>
                          {typeof att.fileSize === 'number' && (
                            <span className="text-[10px] text-slate-400 shrink-0">
                              ({Math.max(1, Math.round(att.fileSize / 1024))} KB)
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(att.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg transition cursor-pointer shrink-0"
                          title="Remove attachment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </form>
          ) : (
            /* Student Read-Only Notes View */
            <div className="space-y-5">
              {schedule.classNotes?.trim() || visibleAttachments.length > 0 ? (
                <>
                  <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-zinc-900/50 p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-200/70 dark:border-white/10 pb-2.5">
                      <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        Instructor Class Notes
                      </span>
                      {formattedUpdatedAt && (
                        <span className="text-[11px] text-slate-500 dark:text-gray-400">
                          Updated {formattedUpdatedAt}
                          {schedule.classNotesUpdatedBy ? ` by ${schedule.classNotesUpdatedBy}` : ''}
                        </span>
                      )}
                    </div>

                    {schedule.classNotes?.trim() ? (
                      <div className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap break-words font-sans">
                        {schedule.classNotes}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500 dark:text-gray-400 italic">
                        Study attachments were shared for this session below.
                      </p>
                    )}
                  </div>

                  {visibleAttachments.length > 0 && (
                    <div className="space-y-2.5">
                      <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <Paperclip className="w-3.5 h-3.5 text-blue-500" />
                        Attached Notes & Study Materials ({visibleAttachments.length})
                      </h4>
                      <div className="space-y-2.5">
                        {visibleAttachments.map((att) => {
                          const safeLink = sanitizeSafeUrl(att.url);
                          const safeFile = sanitizeSafeUrl(att.fileDataUrl);
                          const isImage =
                            (att.fileMimeType?.startsWith('image/') ||
                              safeFile?.toLowerCase().startsWith('data:image/')) &&
                            Boolean(safeFile);

                          return (
                            <div
                              key={att.id}
                              className="p-3.5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-zinc-900/60 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-3 flex-wrap">
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  {safeLink ? (
                                    <LinkIcon className="w-4 h-4 text-blue-500 shrink-0" />
                                  ) : (
                                    <FileText className="w-4 h-4 text-emerald-500 shrink-0" />
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                      {att.title || att.fileName || 'Study Resource'}
                                    </p>
                                    {safeLink && (
                                      <p className="text-[11px] text-slate-400 truncate">{safeLink}</p>
                                    )}
                                    {!safeLink && typeof att.fileSize === 'number' && (
                                      <p className="text-[11px] text-slate-400">
                                        {Math.max(1, Math.round(att.fileSize / 1024))} KB
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  {safeLink && (
                                    <a
                                      href={safeLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200 text-white text-xs font-bold transition flex items-center gap-1.5"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" /> Open Link
                                    </a>
                                  )}
                                  {safeFile && (
                                    <a
                                      href={safeFile}
                                      download={att.fileName || att.title || 'class-notes'}
                                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5"
                                    >
                                      <Download className="w-3.5 h-3.5" /> Download
                                    </a>
                                  )}
                                </div>
                              </div>

                              {isImage && safeFile && (
                                <img
                                  src={safeFile}
                                  alt={att.title || 'Class note attachment'}
                                  className="max-h-64 w-auto rounded-xl border border-slate-200 dark:border-white/10 object-contain"
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="py-12 px-6 text-center rounded-2xl border border-dashed border-slate-200 dark:border-white/10 bg-slate-50/40 dark:bg-white/[0.01] space-y-2.5">
                  <FileText className="w-10 h-10 text-slate-300 dark:text-white/15 mx-auto" />
                  <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    No post-class notes posted yet
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-gray-400 max-w-md mx-auto leading-relaxed">
                    Once {schedule.instructorName} publishes the summary notes or study resources for this class, they will appear right here.
                  </p>
                </div>
              )}

              {/* Optional Classroom / Meeting Link Access inside Workspace */}
              {(schedule.meetingType === 'own_classroom' || safeMeetingHref) && (
                <div className="pt-2 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-3 flex-wrap">
                  <span className="text-xs text-slate-500 dark:text-gray-400">
                    Session Workspace Link
                  </span>
                  {schedule.meetingType === 'own_classroom' && onOpenClassroom ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenClassroom(schedule);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Video className="w-3.5 h-3.5" /> Open Interactive Classroom
                    </button>
                  ) : safeMeetingHref ? (
                    <a
                      href={safeMeetingHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200 text-xs font-semibold transition flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Open Session Room Link
                    </a>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-white/10 flex items-center justify-end gap-3 bg-slate-50/50 dark:bg-white/[0.02]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 rounded-xl transition cursor-pointer"
          >
            Close
          </button>
          {canEdit && (
            <button
              type="submit"
              form="class-notes-form"
              disabled={isSaving || isReadingFile}
              className="px-5 py-2 text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 rounded-xl transition shadow-sm cursor-pointer disabled:opacity-50"
            >
              {isReadingFile ? 'Reading File...' : isSaving ? 'Saving...' : schedule.classNotes ? 'Update Class Notes' : 'Save & Publish Notes'}
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
