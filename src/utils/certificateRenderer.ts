import QRCode from 'qrcode';
import { CertificateTemplateStyle, CourseCertificate } from '../types';
import { computeGradeLabel, formatCertificateDate } from './certificateUtils';

export const CERT_WIDTH = 2400;
export const CERT_HEIGHT = 1697; // Exact A4 landscape aspect ratio (1.4142:1)

export interface CertificatePalette {
  id: CertificateTemplateStyle;
  label: string;
  bgPrimary: string;
  bgSecondary: string;
  outerBorder: string;
  innerBorder: string;
  accent: string;
  accentSoft: string;
  inkPrimary: string;
  inkSecondary: string;
  inkMuted: string;
  sealBg: string;
  sealRing: string;
  sealText: string;
  qrBg: string;
  qrFg: string;
}

export const CERTIFICATE_PALETTES: Record<CertificateTemplateStyle, CertificatePalette> = {
  'classic-ivory': {
    id: 'classic-ivory',
    label: 'Classic Ivory & Gold',
    bgPrimary: '#FCFBF7',
    bgSecondary: '#F5F0E4',
    outerBorder: '#1E293B',
    innerBorder: '#B4832C',
    accent: '#B4832C',
    accentSoft: 'rgba(180, 131, 44, 0.14)',
    inkPrimary: '#0F172A',
    inkSecondary: '#334155',
    inkMuted: '#64748B',
    sealBg: '#0F172A',
    sealRing: '#D4A843',
    sealText: '#FAF6EB',
    qrBg: '#FCFBF7',
    qrFg: '#0F172A',
  },
  'academic-navy': {
    id: 'academic-navy',
    label: 'Oxford Navy & Crimson',
    bgPrimary: '#FFFFFF',
    bgSecondary: '#F4F7FB',
    outerBorder: '#0F2942',
    innerBorder: '#BE123C',
    accent: '#BE123C',
    accentSoft: 'rgba(190, 18, 60, 0.10)',
    inkPrimary: '#0F2942',
    inkSecondary: '#334E68',
    inkMuted: '#627D98',
    sealBg: '#0F2942',
    sealRing: '#BE123C',
    sealText: '#FFFFFF',
    qrBg: '#FFFFFF',
    qrFg: '#0F2942',
  },
  'obsidian-gold': {
    id: 'obsidian-gold',
    label: 'Obsidian & Gold',
    bgPrimary: '#0B101B',
    bgSecondary: '#111827',
    outerBorder: '#D4A843',
    innerBorder: 'rgba(212, 168, 67, 0.45)',
    accent: '#EAB308',
    accentSoft: 'rgba(234, 179, 8, 0.16)',
    inkPrimary: '#F8FAFC',
    inkSecondary: '#CBD5E1',
    inkMuted: '#94A3B8',
    sealBg: '#1E293B',
    sealRing: '#EAB308',
    sealText: '#FEF9C3',
    qrBg: '#FFFFFF',
    qrFg: '#0F172A',
  },
};

const wrapLines = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] => {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
};

const drawCornerOrnament = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dx: number,
  dy: number,
  color: string
) => {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y + dy * 48);
  ctx.lineTo(x, y);
  ctx.lineTo(x + dx * 48, y);
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + dx * 12, y + dy * 34);
  ctx.lineTo(x + dx * 12, y + dy * 12);
  ctx.lineTo(x + dx * 34, y + dy * 12);
  ctx.stroke();
  ctx.restore();
};

const drawSeal = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  palette: CertificatePalette
) => {
  ctx.save();

  // Scalloped outer ribbon ring
  const spikes = 28;
  const outerR = 88;
  const innerR = 78;
  ctx.fillStyle = palette.sealRing;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / spikes;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  // Inner circle
  ctx.fillStyle = palette.sealBg;
  ctx.beginPath();
  ctx.arc(cx, cy, 68, 0, Math.PI * 2);
  ctx.fill();

  // Fine concentric ring
  ctx.strokeStyle = palette.sealRing;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 58, 0, Math.PI * 2);
  ctx.stroke();

  // Graduation cap emblem
  ctx.fillStyle = palette.sealText;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 28);
  ctx.lineTo(cx + 26, cy - 14);
  ctx.lineTo(cx, cy);
  ctx.lineTo(cx - 26, cy - 14);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy - 6, 10, 0, Math.PI);
  ctx.fill();

  ctx.fillStyle = palette.sealText;
  ctx.textAlign = 'center';
  ctx.font = '700 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('VERIFIED', cx, cy + 24);
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText('LEARNORA', cx, cy + 40);

  ctx.restore();
};

export const buildVerifyUrl = (certificateNumber: string): string => {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/certificates?verify=${encodeURIComponent(certificateNumber)}`;
  }
  return `https://learnora.in/certificates?verify=${encodeURIComponent(certificateNumber)}`;
};

export const renderCertificateToCanvas = async (
  canvas: HTMLCanvasElement,
  cert: CourseCertificate,
  overrideStyle?: CertificateTemplateStyle
): Promise<void> => {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font wait issues
    }
  }

  canvas.width = CERT_WIDTH;
  canvas.height = CERT_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const styleKey = overrideStyle || cert.templateStyle || 'classic-ivory';
  const palette = CERTIFICATE_PALETTES[styleKey] || CERTIFICATE_PALETTES['classic-ivory'];
  const isDarkTemplate = styleKey === 'obsidian-gold';

  // 1. Subtle radial / linear parchment backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, CERT_WIDTH, CERT_HEIGHT);
  bgGrad.addColorStop(0, palette.bgPrimary);
  bgGrad.addColorStop(0.5, palette.bgSecondary);
  bgGrad.addColorStop(1, palette.bgPrimary);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, CERT_WIDTH, CERT_HEIGHT);

  // Subtle architectural guilloche arcs in background
  ctx.save();
  ctx.strokeStyle = isDarkTemplate ? 'rgba(234, 179, 8, 0.04)' : 'rgba(15, 23, 42, 0.03)';
  ctx.lineWidth = 2;
  for (let r = 220; r <= 1250; r += 85) {
    ctx.beginPath();
    ctx.arc(CERT_WIDTH / 2, CERT_HEIGHT / 2, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // 2. Concentric institutional frame
  ctx.strokeStyle = palette.outerBorder;
  ctx.lineWidth = 14;
  ctx.strokeRect(52, 52, CERT_WIDTH - 104, CERT_HEIGHT - 104);

  ctx.strokeStyle = palette.innerBorder;
  ctx.lineWidth = 3;
  ctx.strokeRect(76, 76, CERT_WIDTH - 152, CERT_HEIGHT - 152);

  // Corner ornaments
  drawCornerOrnament(ctx, 96, 96, 1, 1, palette.accent);
  drawCornerOrnament(ctx, CERT_WIDTH - 96, 96, -1, 1, palette.accent);
  drawCornerOrnament(ctx, 96, CERT_HEIGHT - 96, 1, -1, palette.accent);
  drawCornerOrnament(ctx, CERT_WIDTH - 96, CERT_HEIGHT - 96, -1, -1, palette.accent);

  // 3. Top Header Row: Brand Left, Certificate ID Right
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = '700 48px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = palette.inkPrimary;
  ctx.fillText('Learn', 150, 186);
  const learnW = ctx.measureText('Learn').width;
  ctx.fillStyle = palette.accent;
  ctx.fillText('ora', 150 + learnW, 186);

  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillStyle = palette.inkMuted;
  ctx.fillText('LEARNORA ACADEMIC INSTITUTE', 150, 222);

  ctx.textAlign = 'right';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillStyle = palette.inkPrimary;
  ctx.fillText(`CREDENTIAL ID  ${cert.certificateNumber}`, CERT_WIDTH - 150, 178);
  if (cert.studentUniversalId) {
    ctx.font = '500 16px "JetBrains Mono", monospace';
    ctx.fillStyle = palette.inkMuted;
    ctx.fillText(`STUDENT REG  STU-${cert.studentUniversalId}`, CERT_WIDTH - 150, 210);
  }
  ctx.restore();

  // Hairline rule below header
  ctx.strokeStyle = palette.accentSoft;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(150, 256);
  ctx.lineTo(CERT_WIDTH - 150, 256);
  ctx.stroke();

  const centerX = CERT_WIDTH / 2;

  // 4. Certificate Heading
  ctx.textAlign = 'center';
  ctx.fillStyle = palette.accent;
  ctx.font = '600 22px "JetBrains Mono", monospace';
  const kickerText =
    cert.finalScore !== undefined && cert.finalScore >= 90
      ? 'HONOURS  ACADEMIC  CREDENTIAL'
      : 'OFFICIAL  ACADEMIC  CREDENTIAL';
  ctx.fillText(kickerText, centerX, 340);

  ctx.fillStyle = palette.inkPrimary;
  ctx.font = '700 94px "Playfair Display", Georgia, serif';
  ctx.fillText('Certificate of Completion', centerX, 445);

  // Decorative divider under main title
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(centerX - 180, 482);
  ctx.lineTo(centerX + 180, 482);
  ctx.stroke();

  // 5. Recipient Presentation
  ctx.fillStyle = palette.inkSecondary;
  ctx.font = 'italic 30px "Playfair Display", Georgia, serif';
  ctx.fillText('This certifies that', centerX, 560);

  // Auto-scale student name if very long
  let nameSize = 86;
  ctx.font = `700 ${nameSize}px "Playfair Display", Georgia, serif`;
  while (ctx.measureText(cert.studentName).width > 1680 && nameSize > 52) {
    nameSize -= 4;
    ctx.font = `700 ${nameSize}px "Playfair Display", Georgia, serif`;
  }
  ctx.fillStyle = palette.inkPrimary;
  ctx.fillText(cert.studentName, centerX, 665);

  // Subtle rule under student name
  const nameLineHalf = Math.min(480, Math.max(260, ctx.measureText(cert.studentName).width / 2 + 40));
  ctx.strokeStyle = palette.innerBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(centerX - nameLineHalf, 696);
  ctx.lineTo(centerX + nameLineHalf, 696);
  ctx.stroke();

  // 6. Course Achievement Text
  ctx.fillStyle = palette.inkSecondary;
  ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('has fulfilled all curriculum requirements and examinations for', centerX, 765);

  let courseSize = 54;
  ctx.font = `700 ${courseSize}px "Plus Jakarta Sans", sans-serif`;
  while (ctx.measureText(cert.courseName).width > 1760 && courseSize > 34) {
    courseSize -= 2;
    ctx.font = `700 ${courseSize}px "Plus Jakarta Sans", sans-serif`;
  }
  ctx.fillStyle = palette.inkPrimary;
  ctx.fillText(cert.courseName, centerX, 845);

  // Metadata summary line (Duration · Batch · Score / Grade)
  const metaParts: string[] = [];
  if (cert.durationLabel) metaParts.push(`Program Duration: ${cert.durationLabel}`);
  if (cert.batchName) metaParts.push(`Cohort: ${cert.batchName}`);
  if (cert.finalScore !== undefined) {
    metaParts.push(`Final Score: ${cert.finalScore}% (${cert.gradeLabel || computeGradeLabel(cert.finalScore)})`);
  } else if (cert.gradeLabel) {
    metaParts.push(cert.gradeLabel);
  }
  metaParts.push(`Issued: ${formatCertificateDate(cert.completionDate)}`);

  ctx.fillStyle = palette.accent;
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  const metaLine = metaParts.join('   ·   ');
  const wrappedMeta = wrapLines(ctx, metaLine, 1760);
  wrappedMeta.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, centerX, 905 + idx * 34);
  });

  // Statement paragraph
  ctx.fillStyle = palette.inkMuted;
  ctx.font = '400 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    'Awarded in recognition of sustained practical mastery, continuous milestone evaluations, and verified coursework completion.',
    centerX,
    wrappedMeta.length > 1 ? 995 : 968
  );

  // 7. Bottom Row: Director Signature, Official Seal, Instructor Signature, Scannable QR Code
  const sigY = 1320;
  const dirX = 430;
  const sealX = 960;
  const instX = 1490;

  // Director signature
  const directorName = cert.directorName || 'Anik Baidya';
  ctx.fillStyle = palette.inkPrimary;
  ctx.font = 'italic 44px "Playfair Display", Georgia, serif';
  ctx.fillText(directorName, dirX, sigY - 26);

  ctx.strokeStyle = palette.inkMuted;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(dirX - 180, sigY);
  ctx.lineTo(dirX + 180, sigY);
  ctx.stroke();

  ctx.fillStyle = palette.inkPrimary;
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(directorName, dirX, sigY + 36);
  ctx.fillStyle = palette.inkMuted;
  ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Head Administrator · Learnora', dirX, sigY + 64);

  // Seal
  drawSeal(ctx, sealX, sigY - 12, palette);

  // Instructor signature
  const instructorName = cert.instructorName || 'Academic Faculty Lead';
  ctx.fillStyle = palette.inkPrimary;
  ctx.font = 'italic 44px "Playfair Display", Georgia, serif';
  ctx.fillText(instructorName, instX, sigY - 26);

  ctx.strokeStyle = palette.inkMuted;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(instX - 180, sigY);
  ctx.lineTo(instX + 180, sigY);
  ctx.stroke();

  ctx.fillStyle = palette.inkPrimary;
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(instructorName, instX, sigY + 36);
  ctx.fillStyle = palette.inkMuted;
  ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Lead Course Instructor', instX, sigY + 64);

  // 8. Genuine Local QR Code (bottom-right)
  const qrSize = 164;
  const qrX = CERT_WIDTH - 150 - qrSize;
  const qrY = sigY - 125;

  try {
    const qrCanvas = document.createElement('canvas');
    await QRCode.toCanvas(qrCanvas, buildVerifyUrl(cert.certificateNumber), {
      width: qrSize,
      margin: 1,
      color: {
        dark: palette.qrFg,
        light: palette.qrBg,
      },
      errorCorrectionLevel: 'M',
    });

    ctx.save();
    ctx.fillStyle = palette.qrBg;
    ctx.fillRect(qrX - 10, qrY - 10, qrSize + 20, qrSize + 20);
    ctx.strokeStyle = palette.innerBorder;
    ctx.lineWidth = 2;
    ctx.strokeRect(qrX - 10, qrY - 10, qrSize + 20, qrSize + 20);
    ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);
    ctx.restore();
  } catch (err) {
    console.warn('QR rendering skipped:', err);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = palette.inkMuted;
  ctx.font = '600 15px "JetBrains Mono", monospace';
  ctx.fillText('SCAN TO VERIFY', qrX + qrSize / 2, qrY + qrSize + 34);

  // 9. Bottom Institutional Footer Line
  ctx.fillStyle = palette.inkMuted;
  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    `LEARNORA.IN   ·   VERIFICATION ID: ${cert.certificateNumber}   ·   ISSUED ${formatCertificateDate(cert.completionDate).toUpperCase()}`,
    centerX,
    CERT_HEIGHT - 115
  );
};

const sanitizeFilePart = (str: string) =>
  str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'certificate';

const triggerBlobDownload = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
};

export const downloadCertificatePng = async (
  cert: CourseCertificate,
  style?: CertificateTemplateStyle
): Promise<void> => {
  const canvas = document.createElement('canvas');
  await renderCertificateToCanvas(canvas, cert, style);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png', 1.0)
  );
  if (!blob) throw new Error('Could not generate PNG image');
  const fileName = `learnora_certificate_${sanitizeFilePart(cert.studentName)}_${sanitizeFilePart(cert.courseName)}.png`;
  triggerBlobDownload(blob, fileName);
};

/**
 * Generates a genuine single-page A4 Landscape PDF 1.4 file (841.89 x 595.28 pt)
 * containing the rendered high-resolution certificate JPEG stream.
 */
const buildPdfFromJpeg = (jpegBytes: Uint8Array, imgWidth: number, imgHeight: number): Uint8Array => {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let byteOffset = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    byteOffset += bytes.length;
  };
  const pushStr = (str: string) => pushBytes(encoder.encode(str));

  // Header + binary comment
  pushBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const offsets: number[] = [0]; // index 0 unused

  // 1: Catalog
  offsets.push(byteOffset);
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  // 2: Pages
  offsets.push(byteOffset);
  pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

  // 3: Page (A4 landscape in points: 841.89 x 595.28)
  const pageW = '841.89';
  const pageH = '595.28';
  offsets.push(byteOffset);
  pushStr(
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`
  );

  // 4: Image XObject
  offsets.push(byteOffset);
  pushStr(
    `4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${imgWidth} /Height ${imgHeight} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`
  );
  pushBytes(jpegBytes);
  pushStr('\nendstream\nendobj\n');

  // 5: Content stream
  const contentStream = `q\n${pageW} 0 0 ${pageH} 0 0 cm\n/Im0 Do\nQ\n`;
  offsets.push(byteOffset);
  pushStr(`5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

  // Cross-reference table
  const xrefOffset = byteOffset;
  pushStr(`xref\n0 ${offsets.length}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const output = new Uint8Array(byteOffset);
  let cursor = 0;
  for (const chunk of chunks) {
    output.set(chunk, cursor);
    cursor += chunk.length;
  }
  return output;
};

export const downloadCertificatePdf = async (
  cert: CourseCertificate,
  style?: CertificateTemplateStyle
): Promise<void> => {
  const canvas = document.createElement('canvas');
  await renderCertificateToCanvas(canvas, cert, style);

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.96);
  const base64Part = jpegDataUrl.split(',')[1];
  if (!base64Part) throw new Error('Could not encode certificate JPEG for PDF');

  const binaryStr = atob(base64Part);
  const jpegBytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    jpegBytes[i] = binaryStr.charCodeAt(i);
  }

  const pdfBytes = buildPdfFromJpeg(jpegBytes, canvas.width, canvas.height);
  const pdfCopy = new Uint8Array(pdfBytes.length);
  pdfCopy.set(pdfBytes);
  const pdfBlob = new Blob([pdfCopy.buffer], { type: 'application/pdf' });
  const fileName = `learnora_certificate_${sanitizeFilePart(cert.studentName)}_${sanitizeFilePart(cert.courseName)}.pdf`;
  triggerBlobDownload(pdfBlob, fileName);
};

export const printCertificate = async (
  cert: CourseCertificate,
  style?: CertificateTemplateStyle
): Promise<void> => {
  const canvas = document.createElement('canvas');
  await renderCertificateToCanvas(canvas, cert, style);
  const dataUrl = canvas.toDataURL('image/png', 1.0);

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document || iframe.contentDocument;
  if (doc) {
    doc.open();
    doc.write(`<!DOCTYPE html>
<html>
<head>
  <title>Certificate - ${cert.studentName}</title>
  <style>
    @page { size: A4 landscape; margin: 0; }
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; background: #fff; }
    img { width: 100%; height: 100%; object-fit: contain; display: block; }
  </style>
</head>
<body>
  <img id="cert-img" src="${dataUrl}" alt="Course Completion Certificate" />
  <script>
    const img = document.getElementById('cert-img');
    const triggerPrint = () => setTimeout(() => { window.focus(); window.print(); }, 150);
    if (img.complete) triggerPrint(); else img.onload = triggerPrint;
  </script>
</body>
</html>`);
    doc.close();
  }

  setTimeout(() => {
    if (iframe.parentNode) {
      document.body.removeChild(iframe);
    }
  }, 15000);
};
