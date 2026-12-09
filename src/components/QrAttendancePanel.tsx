import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Copy,
  Download,
  ImageUp,
  KeyRound,
  QrCode,
  ScanLine,
  UserCheck,
  Users,
  AlertCircle
} from 'lucide-react';
import { ClassSchedule, ProgressRecord, UserAccount } from '../types';

interface QrAttendancePanelProps {
  currentUser: UserAccount;
  activeClass: ClassSchedule;
  users: UserAccount[];
  progressRecords: ProgressRecord[];
  onMarkQrAttendance?: (
    studentId: string,
    classId: string,
    method?: 'qr-camera' | 'qr-upload' | 'qr-code'
  ) => void;
  onSystemMessage?: (message: string) => void;
}

interface ScanFeedback {
  type: 'success' | 'error' | 'info';
  title: string;
  detail: string;
  timestamp: string;
}

function buildSessionCode(classId: string): string {
  let hash = 0;
  for (let i = 0; i < classId.length; i++) {
    hash = (hash * 31 + classId.charCodeAt(i)) >>> 0;
  }
  const suffix = hash.toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
  return `LRN-${suffix}`;
}

export default function QrAttendancePanel({
  currentUser,
  activeClass,
  users,
  progressRecords,
  onMarkQrAttendance,
  onSystemMessage
}: QrAttendancePanelProps) {
  const isTeacher =
    currentUser.role === 'instructor' ||
    currentUser.role === 'admin' ||
    currentUser.role === 'sub-admin';

  const [subView, setSubView] = useState<'scan' | 'code' | 'roster'>(
    isTeacher ? 'code' : 'scan'
  );
  const [isScanningCamera, setIsScanningCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [scanFeedback, setScanFeedback] = useState<ScanFeedback | null>(null);
  const [sessionQrDataUrl, setSessionQrDataUrl] = useState<string>('');
  const [studentQrDataUrl, setStudentQrDataUrl] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState(false);

  const scannerVideoRef = useRef<HTMLVideoElement | null>(null);
  const scannerStreamRef = useRef<MediaStream | null>(null);
  const scanRafRef = useRef<number | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastDecodedRef = useRef<{ value: string; time: number }>({
    value: '',
    time: 0
  });

  const sessionCheckInCode = useMemo(
    () => buildSessionCode(activeClass.id),
    [activeClass.id]
  );

  const sessionQrPayload = useMemo(
    () =>
      JSON.stringify({
        app: 'learnora-attendance',
        type: 'session',
        classId: activeClass.id,
        title: activeClass.title,
        subject: activeClass.subject,
        date: activeClass.date,
        code: sessionCheckInCode
      }),
    [activeClass.id, activeClass.title, activeClass.subject, activeClass.date, sessionCheckInCode]
  );

  const studentQrPayload = useMemo(
    () =>
      JSON.stringify({
        app: 'learnora-attendance',
        type: 'student',
        studentId: currentUser.id,
        universalId: currentUser.universalId || '',
        name: currentUser.name,
        classId: activeClass.id,
        code: sessionCheckInCode
      }),
    [currentUser.id, currentUser.universalId, currentUser.name, activeClass.id, sessionCheckInCode]
  );

  // Eligible class students + existing attendance map
  const classStudents = useMemo(() => {
    const enrolledSet = new Set(activeClass.enrolledStudentIds || []);
    const batchTarget = activeClass.batch?.trim().toLowerCase();
    const courseTarget = activeClass.course?.trim().toLowerCase();

    const students = users.filter((u) => {
      if (u.role !== 'student') return false;
      if (enrolledSet.has(u.id)) return true;
      const matchesBatch =
        !batchTarget ||
        batchTarget === 'all' ||
        (u.batch || '').trim().toLowerCase() === batchTarget;
      const matchesCourse =
        !courseTarget ||
        courseTarget === 'all' ||
        (u.course || '').trim().toLowerCase() === courseTarget;
      return Boolean((batchTarget || courseTarget) && matchesBatch && matchesCourse);
    });

    // Include any students already in progressRecords for this class
    const existingIds = new Set(students.map((s) => s.id));
    progressRecords
      .filter((r) => r.classId === activeClass.id)
      .forEach((rec) => {
        if (!existingIds.has(rec.studentId)) {
          const matchedUser = users.find((u) => u.id === rec.studentId);
          if (matchedUser) {
            students.push(matchedUser);
            existingIds.add(matchedUser.id);
          }
        }
      });

    // Fallback only if class targets All courses and All batches with no explicit roster
    if (
      students.length === 0 &&
      (!courseTarget || courseTarget === 'all') &&
      (!batchTarget || batchTarget === 'all')
    ) {
      return users.filter((u) => u.role === 'student');
    }

    return students;
  }, [users, activeClass, progressRecords]);

  const presentRecordsMap = useMemo(() => {
    const map = new Map<string, ProgressRecord>();
    progressRecords.forEach((rec) => {
      if (rec.classId === activeClass.id && rec.attendanceStatus === 'present') {
        map.set(rec.studentId, rec);
      }
    });
    return map;
  }, [progressRecords, activeClass.id]);

  const [selectedStudentId, setSelectedStudentId] = useState<string>('');

  useEffect(() => {
    if (!isTeacher) return;
    if (selectedStudentId && classStudents.some((s) => s.id === selectedStudentId)) {
      return;
    }
    const firstUnmarked = classStudents.find((s) => !presentRecordsMap.has(s.id));
    if (firstUnmarked) {
      setSelectedStudentId(firstUnmarked.id);
    } else if (classStudents.length > 0) {
      setSelectedStudentId(classStudents[0].id);
    }
  }, [isTeacher, classStudents, presentRecordsMap, selectedStudentId]);

  // Generate real QR code data URLs
  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(sessionQrPayload, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#09090B',
        light: '#FFFFFF'
      }
    })
      .then((url) => {
        if (!cancelled) setSessionQrDataUrl(url);
      })
      .catch((err) => {
        console.warn('Failed to generate session QR code', err);
      });

    QRCode.toDataURL(studentQrPayload, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#09090B',
        light: '#FFFFFF'
      }
    })
      .then((url) => {
        if (!cancelled) setStudentQrDataUrl(url);
      })
      .catch((err) => {
        console.warn('Failed to generate student QR badge', err);
      });

    return () => {
      cancelled = true;
    };
  }, [sessionQrPayload, studentQrPayload]);

  const stopCameraScan = () => {
    if (scanRafRef.current !== null) {
      cancelAnimationFrame(scanRafRef.current);
      scanRafRef.current = null;
    }
    if (scannerStreamRef.current) {
      scannerStreamRef.current.getTracks().forEach((track) => track.stop());
      scannerStreamRef.current = null;
    }
    if (scannerVideoRef.current) {
      scannerVideoRef.current.srcObject = null;
    }
    setIsScanningCamera(false);
  };

  useEffect(() => {
    return () => {
      stopCameraScan();
    };
  }, []);

  useEffect(() => {
    if (subView !== 'scan' && isScanningCamera) {
      stopCameraScan();
    }
  }, [subView, isScanningCamera]);

  const recordAttendanceForStudent = (
    targetStudent: UserAccount,
    method: 'qr-camera' | 'qr-upload' | 'qr-code'
  ) => {
    const alreadyPresent = presentRecordsMap.has(targetStudent.id);
    onMarkQrAttendance?.(targetStudent.id, activeClass.id, method);

    const timeLabel = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    setScanFeedback({
      type: 'success',
      title: alreadyPresent ? 'Attendance Re-Verified' : 'Present Logged',
      detail: `${targetStudent.name} marked "Present" for ${activeClass.title}.`,
      timestamp: timeLabel
    });

    if (!alreadyPresent) {
      onSystemMessage?.(
        `QR Attendance logged: ${targetStudent.name} marked "Present" for "${activeClass.title}".`
      );
    }
  };

  const handleDecodedQrPayload = (
    rawValue: string,
    method: 'qr-camera' | 'qr-upload' | 'qr-code'
  ) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;

    const nowTime = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });

    // 1. Attempt structured Learnora JSON QR payload
    try {
      const parsed = JSON.parse(trimmed) as {
        app?: string;
        type?: 'session' | 'student';
        classId?: string;
        title?: string;
        code?: string;
        studentId?: string;
        universalId?: string;
        email?: string;
      };

      if (parsed && typeof parsed === 'object') {
        if (parsed.classId && parsed.classId !== activeClass.id) {
          setScanFeedback({
            type: 'error',
            title: 'Session Mismatch',
            detail: `Scanned QR belongs to "${parsed.title || parsed.classId}", not "${activeClass.title}".`,
            timestamp: nowTime
          });
          return;
        }

        // Student QR Badge scanned
        if (parsed.type === 'student' || parsed.studentId || parsed.universalId) {
          const matchedStudent = users.find(
            (u) =>
              u.role === 'student' &&
              ((parsed.studentId && u.id === parsed.studentId) ||
                (parsed.universalId && u.universalId === parsed.universalId) ||
                (parsed.email && u.email.toLowerCase() === parsed.email.toLowerCase()))
          );

          if (!matchedStudent) {
            setScanFeedback({
              type: 'error',
              title: 'Student Not Found',
              detail: 'Scanned student QR does not match an active student account.',
              timestamp: nowTime
            });
            return;
          }

          if (!isTeacher && matchedStudent.id !== currentUser.id) {
            setScanFeedback({
              type: 'error',
              title: 'Account Mismatch',
              detail: 'Students can only log attendance for their own account.',
              timestamp: nowTime
            });
            return;
          }

          recordAttendanceForStudent(matchedStudent, method);
          if (!isTeacher && method === 'qr-camera') stopCameraScan();
          return;
        }

        // Session QR scanned
        if (
          parsed.type === 'session' ||
          parsed.classId === activeClass.id ||
          parsed.code?.toUpperCase() === sessionCheckInCode
        ) {
          if (!isTeacher) {
            recordAttendanceForStudent(currentUser, method);
            if (method === 'qr-camera') stopCameraScan();
            return;
          }

          const target = classStudents.find((s) => s.id === selectedStudentId);
          if (!target) {
            setScanFeedback({
              type: 'info',
              title: 'Session QR Verified',
              detail: `QR maps to "${activeClass.title}". Select a student from the list below or scan a student QR badge.`,
              timestamp: nowTime
            });
            return;
          }

          recordAttendanceForStudent(target, method);
          return;
        }
      }
    } catch {
      // Not JSON; evaluate URL / check-in code / student universalId formats below
    }

    // 2. Classroom invite URL check
    if (trimmed.includes('/classroom/')) {
      const urlClassId = trimmed.split('/classroom/')[1]?.split(/[?#/]/)[0];
      if (urlClassId && urlClassId !== activeClass.id) {
        setScanFeedback({
          type: 'error',
          title: 'Session Mismatch',
          detail: `QR link is for session "${urlClassId}", while this classroom is "${activeClass.title}".`,
          timestamp: nowTime
        });
        return;
      }

      if (!isTeacher) {
        recordAttendanceForStudent(currentUser, method);
        if (method === 'qr-camera') stopCameraScan();
        return;
      }

      const target = classStudents.find((s) => s.id === selectedStudentId);
      if (target) {
        recordAttendanceForStudent(target, method);
      } else {
        setScanFeedback({
          type: 'info',
          title: 'Session Link Verified',
          detail: `Verified session link for "${activeClass.title}".`,
          timestamp: nowTime
        });
      }
      return;
    }

    // 3. Direct session code or class ID match
    const normalized = trimmed.toUpperCase();
    if (
      normalized === sessionCheckInCode ||
      trimmed === activeClass.id ||
      trimmed === activeClass.id.substring(6)
    ) {
      if (!isTeacher) {
        recordAttendanceForStudent(currentUser, method);
        if (method === 'qr-camera') stopCameraScan();
        return;
      }
      const target = classStudents.find((s) => s.id === selectedStudentId);
      if (target) {
        recordAttendanceForStudent(target, method);
      } else {
        setScanFeedback({
          type: 'info',
          title: 'Session Code Valid',
          detail: `Code ${sessionCheckInCode} matches "${activeClass.title}". Select a student to check in.`,
          timestamp: nowTime
        });
      }
      return;
    }

    // 4. Teacher scanning or entering a Student ID / Universal ID
    if (isTeacher) {
      const directStudent = users.find(
        (u) =>
          u.role === 'student' &&
          (u.id === trimmed ||
            (u.universalId && u.universalId === trimmed) ||
            u.email.toLowerCase() === trimmed.toLowerCase())
      );
      if (directStudent) {
        recordAttendanceForStudent(directStudent, method);
        return;
      }
    }

    setScanFeedback({
      type: 'error',
      title: 'Unrecognized QR Code',
      detail: `Could not map scanned QR to "${activeClass.title}". Scan the Learnora session QR or enter code ${sessionCheckInCode}.`,
      timestamp: nowTime
    });
  };

  const startCameraScan = async () => {
    setCameraError(null);
    stopCameraScan();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Camera API is unavailable in this browser context. Upload a QR image or use the session check-in code below.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 640 },
          height: { ideal: 480 }
        },
        audio: false
      });

      scannerStreamRef.current = stream;
      setIsScanningCamera(true);

      // Attach stream after render
      requestAnimationFrame(() => {
        const video = scannerVideoRef.current;
        if (!video) return;
        video.srcObject = stream;
        video.play().catch(() => {});

        const scanFrame = () => {
          if (!scannerStreamRef.current || !scannerVideoRef.current) return;
          const vid = scannerVideoRef.current;
          if (vid.readyState === vid.HAVE_ENOUGH_DATA && vid.videoWidth > 0 && vid.videoHeight > 0) {
            if (!offscreenCanvasRef.current) {
              offscreenCanvasRef.current = document.createElement('canvas');
            }
            const canvas = offscreenCanvasRef.current;
            canvas.width = vid.videoWidth;
            canvas.height = vid.videoHeight;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: 'dontInvert'
              });

              if (decoded?.data) {
                const now = Date.now();
                const isSameRecent =
                  lastDecodedRef.current.value === decoded.data &&
                  now - lastDecodedRef.current.time < 2500;
                if (!isSameRecent) {
                  lastDecodedRef.current = { value: decoded.data, time: now };
                  handleDecodedQrPayload(decoded.data, 'qr-camera');
                }
              }
            }
          }
          scanRafRef.current = requestAnimationFrame(scanFrame);
        };

        scanRafRef.current = requestAnimationFrame(scanFrame);
      });
    } catch {
      setCameraError(
        'Camera permission was denied or no webcam was found. Use "Scan QR Image" or enter the check-in code below.'
      );
      stopCameraScan();
    }
  };

  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          throw new Error('Canvas unavailable');
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth'
        });

        if (decoded?.data) {
          handleDecodedQrPayload(decoded.data, 'qr-upload');
        } else {
          setScanFeedback({
            type: 'error',
            title: 'No QR Detected',
            detail: 'Could not read a QR code from that image. Upload a clear PNG or JPG QR screenshot.',
            timestamp: new Date().toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit'
            })
          });
        }
      } catch {
        setScanFeedback({
          type: 'error',
          title: 'Scan Error',
          detail: 'Unable to process the uploaded image.',
          timestamp: new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
          })
        });
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setScanFeedback({
        type: 'error',
        title: 'Invalid Image',
        detail: 'Selected file could not be loaded as an image.',
        timestamp: new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        })
      });
    };
    img.src = objectUrl;
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    handleDecodedQrPayload(manualInput, 'qr-code');
    setManualInput('');
  };

  const downloadQrImage = (dataUrl: string, filename: string) => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const copyCheckInCode = () => {
    navigator.clipboard.writeText(sessionCheckInCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const isCurrentUserPresent = presentRecordsMap.has(currentUser.id);
  const presentCount = classStudents.filter((s) => presentRecordsMap.has(s.id)).length;

  return (
    <div className="flex-1 flex flex-col overflow-hidden bg-[#141417]">
      {/* Active Session Binding Summary */}
      <div className="px-4 py-3 border-b border-zinc-800 bg-[#101014]">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Mapped Class Session
            </div>
            <div className="text-sm font-bold text-white truncate mt-0.5">
              {activeClass.title}
            </div>
            <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
              {activeClass.subject} · {activeClass.date} {activeClass.time}
            </div>
          </div>
          {!isTeacher && isCurrentUserPresent && (
            <div className="flex items-center gap-1.5 text-emerald-400 text-xs font-semibold shrink-0 pt-0.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>Present</span>
            </div>
          )}
        </div>

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-zinc-400 border-t border-zinc-800/80 pt-2 tabular-nums">
          <span>
            Code: <strong className="text-amber-400 font-mono">{sessionCheckInCode}</strong>
          </span>
          <span>
            Present: <strong className="text-white">{presentCount}</strong> / {classStudents.length}
          </span>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="px-4 pt-3 pb-2 border-b border-zinc-800 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSubView('scan')}
          className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            subView === 'scan'
              ? 'bg-amber-500 text-amber-950'
              : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 border border-zinc-800'
          }`}
        >
          <ScanLine className="w-3.5 h-3.5 shrink-0" />
          <span>Scan QR</span>
        </button>
        <button
          type="button"
          onClick={() => setSubView('code')}
          className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            subView === 'code'
              ? 'bg-amber-500 text-amber-950'
              : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 border border-zinc-800'
          }`}
        >
          <QrCode className="w-3.5 h-3.5 shrink-0" />
          <span>{isTeacher ? 'Session QR' : 'My QR'}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubView('roster')}
          className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
            subView === 'roster'
              ? 'bg-amber-500 text-amber-950'
              : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 border border-zinc-800'
          }`}
        >
          <Users className="w-3.5 h-3.5 shrink-0" />
          <span>Log ({presentCount})</span>
        </button>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Feedback Banner */}
        {scanFeedback && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
              scanFeedback.type === 'success'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                : scanFeedback.type === 'error'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                  : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
            }`}
          >
            {scanFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle
                className={`w-4 h-4 shrink-0 mt-0.5 ${
                  scanFeedback.type === 'error' ? 'text-rose-400' : 'text-amber-400'
                }`}
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold">{scanFeedback.title}</span>
                <span className="text-[10px] opacity-75 tabular-nums shrink-0">
                  {scanFeedback.timestamp}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed opacity-90">
                {scanFeedback.detail}
              </p>
            </div>
          </div>
        )}

        {/* VIEW 1: QR SCANNER */}
        {subView === 'scan' && (
          <div className="space-y-4">
            {isTeacher && (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-zinc-400">
                  Student target (when scanning Session QR or Code)
                </label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  {classStudents.length === 0 ? (
                    <option value="">No student accounts available</option>
                  ) : (
                    classStudents.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.name} {st.universalId ? `(${st.universalId})` : ''} —{' '}
                        {presentRecordsMap.has(st.id) ? 'Present' : 'Pending'}
                      </option>
                    ))
                  )}
                </select>
                <p className="text-[10.5px] text-zinc-500">
                  Scanning a student&apos;s personal QR badge automatically detects and logs that student.
                </p>
              </div>
            )}

            {/* Live Camera Scanner Frame */}
            <div className="rounded-xl border border-zinc-800 bg-[#0B0B0E] overflow-hidden">
              <div className="aspect-video relative flex items-center justify-center bg-black">
                {isScanningCamera ? (
                  <>
                    <video
                      ref={scannerVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-6 border-2 border-amber-400/70 rounded-xl">
                      <div className="absolute -top-0.5 -left-0.5 w-4 h-4 border-t-4 border-l-4 border-amber-400 rounded-tl" />
                      <div className="absolute -top-0.5 -right-0.5 w-4 h-4 border-t-4 border-r-4 border-amber-400 rounded-tr" />
                      <div className="absolute -bottom-0.5 -left-0.5 w-4 h-4 border-b-4 border-l-4 border-amber-400 rounded-bl" />
                      <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 border-b-4 border-r-4 border-amber-400 rounded-br" />
                    </div>
                  </>
                ) : (
                  <div className="p-5 text-center space-y-2">
                    <QrCode className="w-9 h-9 text-amber-400 mx-auto" />
                    <div className="text-xs font-semibold text-zinc-200">
                      Ready to Scan Attendance QR
                    </div>
                    <p className="text-[11px] text-zinc-500 leading-relaxed max-w-[250px] mx-auto">
                      {isTeacher
                        ? 'Point camera at a student QR badge or upload a QR image to mark them Present.'
                        : 'Point camera at your instructor’s session QR code to mark yourself Present.'}
                    </p>
                  </div>
                )}
              </div>

              {cameraError && (
                <div className="px-3 py-2 bg-rose-500/10 border-t border-rose-500/20 text-[11px] text-rose-300">
                  {cameraError}
                </div>
              )}

              <div className="p-2.5 bg-[#121216] border-t border-zinc-800 flex items-center gap-2">
                {isScanningCamera ? (
                  <button
                    type="button"
                    onClick={stopCameraScan}
                    className="flex-1 py-2 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  >
                    <CameraOff className="w-3.5 h-3.5 shrink-0" />
                    <span>Stop Camera</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startCameraScan}
                    className="flex-1 py-2 px-3 bg-amber-500 hover:bg-amber-600 text-amber-950 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                  >
                    <Camera className="w-3.5 h-3.5 shrink-0" />
                    <span>Start Camera</span>
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="py-2 px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <ImageUp className="w-3.5 h-3.5 shrink-0" />
                  <span>Scan Image</span>
                </button>
              </div>
            </div>

            {/* Manual Code / QR Payload Fallback */}
            <form onSubmit={handleManualSubmit} className="space-y-2 pt-1">
              <label className="block text-[11px] font-semibold text-zinc-400">
                Or enter Session Check-In Code / Student ID
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <KeyRound className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder={isTeacher ? `${sessionCheckInCode} or Student ID` : sessionCheckInCode}
                    className="w-full bg-zinc-900 border border-zinc-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                </div>
                <button
                  type="submit"
                  className="py-2 px-3 bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  Verify
                </button>
              </div>
            </form>
          </div>
        )}

        {/* VIEW 2: SESSION QR (TEACHER) OR STUDENT QR BADGE (STUDENT) */}
        {subView === 'code' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-zinc-800 bg-[#101014] p-4 text-center space-y-3">
              <div>
                <div className="text-xs font-bold text-white">
                  {isTeacher ? 'Class Session Attendance QR' : 'Your Student Attendance QR'}
                </div>
                <p className="text-[11px] text-zinc-400 mt-1">
                  {isTeacher
                    ? 'Students scan this QR inside Classroom to log themselves Present for this session.'
                    : 'Your instructor can scan this QR badge to mark you Present for this session.'}
                </p>
              </div>

              <div className="inline-flex items-center justify-center p-3 bg-white rounded-xl border border-zinc-700">
                {(isTeacher ? sessionQrDataUrl : studentQrDataUrl) ? (
                  <img
                    src={isTeacher ? sessionQrDataUrl : studentQrDataUrl}
                    alt={isTeacher ? `QR code for ${activeClass.title}` : `Student QR for ${currentUser.name}`}
                    className="w-48 h-48 block"
                  />
                ) : (
                  <div className="w-48 h-48 flex items-center justify-center text-xs text-zinc-600">
                    Generating QR...
                  </div>
                )}
              </div>

              <div className="text-[11px] text-zinc-400 font-mono">
                {isTeacher
                  ? `Session: ${activeClass.id}`
                  : `${currentUser.name}${currentUser.universalId ? ` · ID ${currentUser.universalId}` : ''}`}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    downloadQrImage(
                      isTeacher ? sessionQrDataUrl : studentQrDataUrl,
                      isTeacher
                        ? `session-qr-${activeClass.id}.png`
                        : `student-qr-${currentUser.id}.png`
                    )
                  }
                  className="flex-1 py-2 px-3 bg-amber-500 hover:bg-amber-600 text-amber-950 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>Download QR</span>
                </button>
                <button
                  type="button"
                  onClick={copyCheckInCode}
                  className="flex-1 py-2 px-3 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  {copiedCode ? (
                    <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{copiedCode ? 'Copied Code' : `Copy ${sessionCheckInCode}`}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 3: LIVE SESSION ATTENDANCE LOG */}
        {subView === 'roster' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-400">
              <span>Session Attendance Roster</span>
              <span className="tabular-nums text-zinc-300">
                {presentCount} of {classStudents.length} Present
              </span>
            </div>

            {classStudents.length === 0 ? (
              <div className="p-4 rounded-xl border border-zinc-800 bg-zinc-900/50 text-xs text-zinc-400 text-center">
                No students assigned to this class yet.
              </div>
            ) : (
              <div className="space-y-2">
                {classStudents.map((st) => {
                  const rec = presentRecordsMap.get(st.id);
                  const isPresent = Boolean(rec);
                  return (
                    <div
                      key={st.id}
                      className="p-2.5 rounded-xl border border-zinc-800 bg-[#101014] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {st.name}
                        </div>
                        <div className="text-[10.5px] text-zinc-500 truncate">
                          {st.universalId ? `ID ${st.universalId} · ` : ''}
                          {st.batch || st.email}
                        </div>
                      </div>

                      {isPresent ? (
                        <div className="flex items-center gap-1 text-emerald-400 text-[11px] font-semibold shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Present</span>
                        </div>
                      ) : isTeacher ? (
                        <button
                          type="button"
                          onClick={() => recordAttendanceForStudent(st, 'qr-code')}
                          className="py-1 px-2.5 bg-zinc-800 hover:bg-amber-500 hover:text-amber-950 text-zinc-200 border border-zinc-700 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                        >
                          Mark Present
                        </button>
                      ) : (
                        <span className="text-[11px] text-zinc-500 shrink-0">Pending</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
