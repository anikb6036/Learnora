import QRCode from 'qrcode';
import { PublicCertificateRecord } from '../types';
import { formatCertificateDate } from './certificateUtils';
import { buildVerifyUrl } from './certificateRenderer';

const SHARE_WIDTH = 1200;
const SHARE_HEIGHT = 630;

const wrapText = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] => {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    let tail = current;
    while (ctx.measureText(tail).width > maxWidth && tail.length > 3) {
      tail = `${tail.slice(0, -4)}...`;
    }
    lines.push(tail);
  }
  return lines;
};

/**
 * Generates a 1200x630 shareable verification card PNG suitable for LinkedIn or email.
 * Intentionally excludes student ID, email, and raw score.
 */
export const downloadVerificationShareCardPng = async (
  record: PublicCertificateRecord
): Promise<void> => {
  const canvas = document.createElement('canvas');
  canvas.width = SHARE_WIDTH;
  canvas.height = SHARE_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not initialize canvas context');

  // Deep slate-navy background with crisp border
  const bg = ctx.createLinearGradient(0, 0, SHARE_WIDTH, SHARE_HEIGHT);
  bg.addColorStop(0, '#0F172A');
  bg.addColorStop(1, '#1E293B');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, SHARE_WIDTH, SHARE_HEIGHT);

  // Subtle decorative glow
  const glow = ctx.createRadialGradient(960, 120, 20, 960, 120, 420);
  glow.addColorStop(0, 'rgba(16, 185, 129, 0.22)');
  glow.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, SHARE_WIDTH, SHARE_HEIGHT);

  // Outer card frame
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, SHARE_WIDTH - 64, SHARE_HEIGHT - 64);

  // Top gold accent strip
  ctx.fillStyle = '#10B981';
  ctx.fillRect(32, 32, SHARE_WIDTH - 64, 6);

  // Brand wordmark
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Learnora', 76, 108);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('OFFICIAL ACADEMIC CREDENTIAL REGISTRY', 76, 134);

  // Verified badge top-right
  const badgeText = 'VERIFIED ACTIVE CREDENTIAL';
  ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
  const badgeW = ctx.measureText(badgeText).width + 44;
  const badgeX = SHARE_WIDTH - 76 - badgeW;
  ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(badgeX, 78, badgeW, 38, 19);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#6EE7B7';
  ctx.fillText(`✓  ${badgeText}`, badgeX + 18, 102);

  // Main Content
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('AWARDED TO', 76, 220);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 50px "Plus Jakarta Sans", system-ui, sans-serif';
  const nameLines = wrapText(ctx, record.studentName, 760, 1);
  ctx.fillText(nameLines[0] || record.studentName, 76, 278);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '500 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('For successfully completing', 76, 326);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif';
  const courseLines = wrapText(ctx, record.courseName, 760, 2);
  courseLines.forEach((line, idx) => {
    ctx.fillText(line, 76, 372 + idx * 38);
  });

  // Footer metadata columns
  const footerY = 505;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(76, footerY - 38);
  ctx.lineTo(840, footerY - 38);
  ctx.stroke();

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 12px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('CERTIFICATE NO.', 76, footerY);
  ctx.fillText('COMPLETION DATE', 400, footerY);
  ctx.fillText('INSTRUCTOR', 620, footerY);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 17px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(record.certificateNumber, 76, footerY + 28);

  ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(formatCertificateDate(record.completionDate), 400, footerY + 28);
  const instLines = wrapText(ctx, record.instructorName, 220, 1);
  ctx.fillText(instLines[0] || record.instructorName, 620, footerY + 28);

  // Right-side QR card
  const verifyUrl = buildVerifyUrl(record.certificateNumber);
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 220,
    margin: 1,
    color: { dark: '#0F172A', light: '#FFFFFF' },
  });
  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = qrDataUrl;
  });

  const qrCardX = SHARE_WIDTH - 296;
  const qrCardY = 230;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(qrCardX, qrCardY, 220, 260, 16);
  ctx.fill();

  ctx.drawImage(qrImg, qrCardX + 18, qrCardY + 18, 184, 184);

  ctx.fillStyle = '#334155';
  ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Scan to verify live', qrCardX + 110, qrCardY + 232);
  ctx.textAlign = 'left';

  // Trigger download
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  const safeId = record.certificateNumber.replace(/[^A-Za-z0-9_-]/g, '');
  link.href = dataUrl;
  link.download = `Learnora-Verified-${safeId}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

export const buildLinkedInAddCertUrl = (record: PublicCertificateRecord): string => {
  const parts = (record.completionDate || '').split('-');
  const issueYear = parts[0] && /^\d{4}$/.test(parts[0]) ? parts[0] : String(new Date().getFullYear());
  const issueMonth = parts[1] && /^\d{2}$/.test(parts[1]) ? String(parseInt(parts[1], 10)) : '1';
  const params = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: record.courseName,
    organizationName: 'Learnora Academic Institute',
    issueYear,
    issueMonth,
    certUrl: buildVerifyUrl(record.certificateNumber),
    certId: record.certificateNumber,
  });
  return `https://www.linkedin.com/profile/add?${params.toString()}`;
};

export const buildLinkedInShareUrl = (record: PublicCertificateRecord): string => {
  const params = new URLSearchParams({
    url: buildVerifyUrl(record.certificateNumber),
  });
  return `https://www.linkedin.com/sharing/share-offsite/?${params.toString()}`;
};

export const buildEmailShareHref = (record: PublicCertificateRecord): string => {
  const verifyUrl = buildVerifyUrl(record.certificateNumber);
  const subject = `Verified Learnora Certificate: ${record.courseName}`;
  const body = `Hello,\n\nPlease verify ${record.studentName}'s official Learnora completion certificate for "${record.courseName}".\n\nCertificate NO.: ${record.certificateNumber}\nCompletion Date: ${formatCertificateDate(record.completionDate)}\nVerify Online: ${verifyUrl}\n\nBest regards,\nLearnora Academic Institute`;
  return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
};
