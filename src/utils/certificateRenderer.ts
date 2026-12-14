import QRCode from 'qrcode';
import { CertificateTemplateStyle, CourseCertificate } from '../types';
import { computeGradeLabel, formatCertificateDate } from './certificateUtils';

export const CERT_WIDTH = 2400;
export const CERT_HEIGHT = 1697; // Exact A4 landscape aspect ratio (1.4142:1)
export const PORTRAIT_CERT_WIDTH = 1697;
export const PORTRAIT_CERT_HEIGHT = 2400; // Exact A4 portrait aspect ratio (1:1.4142)

export const isPortraitCertificateStyle = (style?: CertificateTemplateStyle): boolean =>
  style === 'royal-ribbon';

export const getCertificateDimensions = (
  style?: CertificateTemplateStyle
): { width: number; height: number; isPortrait: boolean } => {
  if (isPortraitCertificateStyle(style)) {
    return { width: PORTRAIT_CERT_WIDTH, height: PORTRAIT_CERT_HEIGHT, isPortrait: true };
  }
  return { width: CERT_WIDTH, height: CERT_HEIGHT, isPortrait: false };
};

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
  'royal-ribbon': {
    id: 'royal-ribbon',
    label: 'Royal Blue Ribbon (Portrait)',
    bgPrimary: '#FAF6EC',
    bgSecondary: '#F6F1E4',
    outerBorder: '#224193',
    innerBorder: '#224193',
    accent: '#B6D5EC',
    accentSoft: 'rgba(34, 65, 147, 0.10)',
    inkPrimary: '#172B5E',
    inkSecondary: '#1E293B',
    inkMuted: '#334155',
    sealBg: '#224193',
    sealRing: '#6B8EE2',
    sealText: '#FFFFFF',
    qrBg: '#FAF6EC',
    qrFg: '#172B5E',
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

const DIRECTOR_STAMP_SIGNATURE_PATH = '/assets/aistudio/image_6363e34c.png';

const imageCache = new Map<string, HTMLImageElement | null>();

const loadImageSafe = (src: string): Promise<HTMLImageElement | null> => {
  if (imageCache.has(src)) {
    return Promise.resolve(imageCache.get(src) || null);
  }
  if (typeof Image === 'undefined') return Promise.resolve(null);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => {
      imageCache.set(src, null);
      resolve(null);
    };
    img.src = src;
  });
};

const stampCanvasCache = new Map<string, HTMLCanvasElement>();

const getCleanStampCanvas = (
  img: HTMLImageElement,
  isDarkTemplate: boolean
): HTMLCanvasElement | null => {
  if (typeof document === 'undefined') return null;
  const cacheKey = `${img.src}::${isDarkTemplate ? 'dark' : 'light'}`;
  const cached = stampCanvasCache.get(cacheKey);
  if (cached) return cached;

  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return null;

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d');
  if (!octx) return null;

  octx.drawImage(img, 0, 0, w, h);
  try {
    const imgData = octx.getImageData(0, 0, w, h);
    const data = imgData.data;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a === 0) continue;

      const minCh = Math.min(r, g, b);
      const maxCh = Math.max(r, g, b);
      const avg = (r + g + b) / 3;
      const spread = maxCh - minCh;

      // Remove white paper background cleanly with smooth anti-aliased edge
      if (minCh >= 225 || (avg >= 216 && spread < 22)) {
        data[i + 3] = 0;
        continue;
      }

      let alphaScale = 1;
      if (minCh > 185 && spread < 28) {
        alphaScale = Math.max(0, Math.min(1, (225 - minCh) / 40));
      }
      data[i + 3] = Math.round(a * alphaScale);

      if (isDarkTemplate) {
        // Recolor dark signature strokes to crisp ivory and stamp ink to warm gold
        const isBlueStamp = b - r > 22;
        if (isBlueStamp) {
          data[i] = 250;
          data[i + 1] = 204;
          data[i + 2] = 21;
        } else {
          data[i] = 248;
          data[i + 1] = 250;
          data[i + 2] = 252;
        }
      }
    }

    octx.putImageData(imgData, 0, 0);
    stampCanvasCache.set(cacheKey, off);
    return off;
  } catch {
    return off;
  }
};

const drawMsmeBadge = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  palette: CertificatePalette,
  isDarkTemplate: boolean
) => {
  ctx.save();

  // Subtle MSME badge frame
  const boxW = 400;
  const boxH = 92;
  ctx.fillStyle = isDarkTemplate ? 'rgba(255, 255, 255, 0.03)' : 'rgba(255, 255, 255, 0.68)';
  ctx.strokeStyle = palette.innerBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, 12);
  ctx.fill();
  ctx.stroke();

  // MSME emblem (tricolor rising industrial gear + interlocking bars)
  const cx = x + 44;
  const cy = y + 46;

  // Precision gear ring
  ctx.strokeStyle = isDarkTemplate ? '#93C5FD' : '#1E3A8A';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.arc(cx, cy, 22, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const gx1 = cx + Math.cos(angle) * 22;
    const gy1 = cy + Math.sin(angle) * 22;
    const gx2 = cx + Math.cos(angle) * 28;
    const gy2 = cy + Math.sin(angle) * 28;
    ctx.beginPath();
    ctx.moveTo(gx1, gy1);
    ctx.lineTo(gx2, gy2);
    ctx.stroke();
  }

  // Tricolor ascending bars inside emblem
  ctx.fillStyle = '#F97316';
  ctx.fillRect(cx - 11, cy - 2, 5.5, 13);
  ctx.fillStyle = isDarkTemplate ? '#60A5FA' : '#1D4ED8';
  ctx.fillRect(cx - 2.5, cy - 9, 5.5, 20);
  ctx.fillStyle = '#16A34A';
  ctx.fillRect(cx + 6, cy - 14, 5.5, 25);

  // MSME text copy
  ctx.textAlign = 'left';
  ctx.fillStyle = isDarkTemplate ? '#FACC15' : '#1E3A8A';
  ctx.font = '800 17px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('MSME REGISTERED', x + 86, y + 34);

  ctx.fillStyle = palette.inkSecondary;
  ctx.font = '600 12.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Micro, Small & Medium Enterprises', x + 86, y + 54);

  ctx.fillStyle = palette.inkMuted;
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.fillText('GOVT. OF INDIA · UDYAM RECOGNIZED', x + 86, y + 73);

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
  const outerR = 84;
  const innerR = 74;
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
  ctx.arc(cx, cy, 64, 0, Math.PI * 2);
  ctx.fill();

  // Fine concentric ring
  ctx.strokeStyle = palette.sealRing;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 55, 0, Math.PI * 2);
  ctx.stroke();

  // Graduation cap emblem
  ctx.fillStyle = palette.sealText;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 26);
  ctx.lineTo(cx + 24, cy - 13);
  ctx.lineTo(cx, cy);
  ctx.lineTo(cx - 24, cy - 13);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy - 5, 9, 0, Math.PI);
  ctx.fill();

  ctx.fillStyle = palette.sealText;
  ctx.textAlign = 'center';
  ctx.font = '700 12.5px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('VERIFIED', cx, cy + 23);
  ctx.font = '600 10.5px "JetBrains Mono", monospace';
  ctx.fillText('LEARNORA', cx, cy + 39);

  ctx.restore();
};

export const buildVerifyUrl = (certificateNumber: string): string => {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/certificates?verify=${encodeURIComponent(certificateNumber)}`;
  }
  return `https://learnora.in/certificates?verify=${encodeURIComponent(certificateNumber)}`;
};

const drawTrackedCenteredText = (
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  letterSpacing: number
) => {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((sum, w) => sum + w, 0) + Math.max(0, chars.length - 1) * letterSpacing;
  let cursorX = centerX - totalWidth / 2;
  ctx.save();
  ctx.textAlign = 'left';
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, cursorX, y);
    cursorX += widths[idx] + letterSpacing;
  });
  ctx.restore();
};

const drawRoyalRosetteSeal = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  royalBlue: string,
  ringHighlight: string
) => {
  ctx.save();

  const drawRibbonTail = (angleRad: number) => {
    ctx.save();
    ctx.translate(cx, cy + 54);
    ctx.rotate(angleRad);
    const tailW = 86;
    const tailH = 195;

    ctx.beginPath();
    ctx.moveTo(-tailW / 2, 0);
    ctx.lineTo(tailW / 2, 0);
    ctx.lineTo(tailW / 2, tailH);
    ctx.lineTo(0, tailH - 36);
    ctx.lineTo(-tailW / 2, tailH);
    ctx.closePath();
    ctx.fillStyle = royalBlue;
    ctx.fill();

    // Subtle inset double-line trim matching reference seal ribbons
    ctx.strokeStyle = ringHighlight;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-tailW / 2 + 10, 12);
    ctx.lineTo(-tailW / 2 + 10, tailH - 18);
    ctx.lineTo(0, tailH - 50);
    ctx.lineTo(tailW / 2 - 10, tailH - 18);
    ctx.lineTo(tailW / 2 - 10, 12);
    ctx.stroke();

    ctx.restore();
  };

  drawRibbonTail(0.41);
  drawRibbonTail(-0.41);

  // Outer 12-lobe scalloped rosette
  const lobes = 12;
  const baseR = 104;
  const lobeR = 30;
  ctx.fillStyle = royalBlue;
  ctx.beginPath();
  ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < lobes; i++) {
    const angle = (i * Math.PI * 2) / lobes;
    const lx = cx + Math.cos(angle) * (baseR - 8);
    const ly = cy + Math.sin(angle) * (baseR - 8);
    ctx.beginPath();
    ctx.arc(lx, ly, lobeR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle light inner border ring inside rosette face
  ctx.strokeStyle = ringHighlight;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 94, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
};

const renderRoyalRibbonCertificate = (
  ctx: CanvasRenderingContext2D,
  cert: CourseCertificate
) => {
  const W = PORTRAIT_CERT_WIDTH;
  const H = PORTRAIT_CERT_HEIGHT;
  const centerX = W / 2;

  const royalBlue = '#224193';
  const navyInk = '#172B5E';
  const bodyInk = '#1E293B';
  const skyRibbon = '#B6D5EC';
  const skyFold = '#89B4D8';
  const paperCream = '#FAF6EC';

  // 1. Warm cream paper backdrop
  ctx.fillStyle = paperCream;
  ctx.fillRect(0, 0, W, H);

  // 2. Subtle blue engineering graph-grid background
  ctx.save();
  const gridStep = 44;
  ctx.strokeStyle = 'rgba(155, 193, 228, 0.45)';
  ctx.lineWidth = 1.4;
  for (let gx = 22; gx <= W; gx += gridStep) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, H);
    ctx.stroke();
  }
  for (let gy = 22; gy <= H; gy += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(W, gy);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(130, 175, 218, 0.55)';
  for (let gx = 22; gx <= W; gx += gridStep) {
    for (let gy = 22; gy <= H; gy += gridStep) {
      ctx.fillRect(gx - 1.5, gy - 1.5, 3, 3);
    }
  }
  ctx.restore();

  // 3. Royal Blue Scalloped Outer Border & Double Inner Frame
  const margin = 128;
  const frameW = W - margin * 2;
  const frameH = H - margin * 2;
  const x0 = margin;
  const y0 = margin;
  const x1 = x0 + frameW;
  const y1 = y0 + frameH;

  ctx.save();
  ctx.fillStyle = royalBlue;
  const countX = 30;
  const stepX = frameW / countX;
  const rX = stepX * 0.44;
  for (let i = 0; i < countX; i++) {
    const cx = x0 + (i + 0.5) * stepX;
    ctx.beginPath();
    ctx.arc(cx, y0, rX, Math.PI, 0, false);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx, y1, rX, 0, Math.PI, false);
    ctx.fill();
  }

  const countY = 44;
  const stepY = frameH / countY;
  const rY = stepY * 0.44;
  for (let i = 0; i < countY; i++) {
    const cy = y0 + (i + 0.5) * stepY;
    ctx.beginPath();
    ctx.arc(x0, cy, rY, Math.PI / 2, (3 * Math.PI) / 2, false);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x1, cy, rY, -Math.PI / 2, Math.PI / 2, false);
    ctx.fill();
  }

  // Smooth corner scallop caps
  [
    [x0, y0],
    [x1, y0],
    [x0, y1],
    [x1, y1],
  ].forEach(([cx, cy]) => {
    ctx.beginPath();
    ctx.arc(cx, cy, rX * 0.72, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.strokeStyle = royalBlue;
  ctx.lineWidth = 8.5;
  ctx.strokeRect(x0, y0, frameW, frameH);

  ctx.lineWidth = 4.5;
  ctx.strokeRect(x0 + 34, y0 + 34, frameW - 68, frameH - 68);
  ctx.restore();

  // 4. Main Condensed Title "CERTIFICATE"
  ctx.fillStyle = navyInk;
  ctx.font = '600 156px "Oswald", "Plus Jakarta Sans", sans-serif';
  drawTrackedCenteredText(ctx, 'CERTIFICATE', centerX, 524, 14);

  // 5. Curved Light-Blue Ribbon Banner "OF COMPLETION"
  ctx.save();
  const arcR = 980;
  const arcCenterY = 636 + arcR;
  const halfSpan = 0.285;
  const bandHalf = 46;
  const startAngle = -Math.PI / 2 - halfSpan;
  const endAngle = -Math.PI / 2 + halfSpan;

  // Swallowtail left & right wings behind curved banner
  const drawCurvedWing = (side: -1 | 1) => {
    const innerEdgeA = -Math.PI / 2 + side * (halfSpan - 0.03);
    const outerTailX = centerX + side * 435;
    const wingTopY = 696;
    const wingBotY = 782;

    ctx.save();
    // Wing fill
    ctx.beginPath();
    ctx.moveTo(centerX + Math.cos(innerEdgeA) * (arcR - bandHalf + 18), arcCenterY + Math.sin(innerEdgeA) * (arcR - bandHalf + 18));
    ctx.lineTo(outerTailX, wingTopY);
    ctx.lineTo(outerTailX - side * 34, (wingTopY + wingBotY) / 2);
    ctx.lineTo(outerTailX, wingBotY);
    ctx.lineTo(centerX + Math.cos(innerEdgeA) * (arcR + bandHalf + 24), arcCenterY + Math.sin(innerEdgeA) * (arcR + bandHalf + 24));
    ctx.closePath();
    ctx.fillStyle = skyRibbon;
    ctx.fill();

    // Small fold shadow triangle under central band edge
    const foldEdgeA = -Math.PI / 2 + side * halfSpan;
    ctx.beginPath();
    ctx.moveTo(centerX + Math.cos(foldEdgeA) * (arcR + bandHalf), arcCenterY + Math.sin(foldEdgeA) * (arcR + bandHalf));
    ctx.lineTo(centerX + Math.cos(foldEdgeA - side * 0.055) * (arcR + bandHalf + 24), arcCenterY + Math.sin(foldEdgeA - side * 0.055) * (arcR + bandHalf + 24));
    ctx.lineTo(centerX + Math.cos(foldEdgeA - side * 0.045) * (arcR + bandHalf), arcCenterY + Math.sin(foldEdgeA - side * 0.045) * (arcR + bandHalf));
    ctx.closePath();
    ctx.fillStyle = skyFold;
    ctx.fill();
    ctx.restore();
  };

  drawCurvedWing(-1);
  drawCurvedWing(1);

  // Main central curved ribbon band
  ctx.beginPath();
  ctx.arc(centerX, arcCenterY, arcR + bandHalf, startAngle, endAngle, false);
  ctx.arc(centerX, arcCenterY, arcR - bandHalf, endAngle, startAngle, true);
  ctx.closePath();
  ctx.fillStyle = skyRibbon;
  ctx.fill();
  ctx.strokeStyle = paperCream;
  ctx.lineWidth = 4;
  ctx.stroke();

  // Curved text "OF COMPLETION" along arc
  const ribbonText = 'OF COMPLETION';
  ctx.font = '600 35px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = navyInk;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const charGap = 11;
  const charWidths = Array.from(ribbonText).map((ch) => ctx.measureText(ch).width);
  const totalArcLen =
    charWidths.reduce((s, w) => s + w, 0) + Math.max(0, ribbonText.length - 1) * charGap;
  let curArcAngle = -Math.PI / 2 - totalArcLen / 2 / arcR;
  Array.from(ribbonText).forEach((ch, idx) => {
    const halfCharAngle = charWidths[idx] / 2 / arcR;
    curArcAngle += halfCharAngle;
    const tx = centerX + Math.cos(curArcAngle) * arcR;
    const ty = arcCenterY + Math.sin(curArcAngle) * arcR;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(curArcAngle + Math.PI / 2);
    ctx.fillText(ch, 0, 1);
    ctx.restore();
    curArcAngle += halfCharAngle + charGap / arcR;
  });
  ctx.restore();

  // 6. Intro & Formal Calligraphic Recipient Name
  ctx.textAlign = 'center';
  ctx.fillStyle = bodyInk;
  ctx.font = '500 38px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('proudly presents to', centerX, 850);

  let scriptSize = 136;
  ctx.font = `${scriptSize}px "Great Vibes", "Playfair Display", cursive`;
  while (ctx.measureText(cert.studentName).width > 1220 && scriptSize > 72) {
    scriptSize -= 4;
    ctx.font = `${scriptSize}px "Great Vibes", "Playfair Display", cursive`;
  }
  ctx.fillStyle = navyInk;
  ctx.fillText(cert.studentName, centerX, 1004);

  // 7. Completion Subheading & Course Name
  ctx.fillStyle = bodyInk;
  ctx.font = '500 35px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('in recognition of their successful completion of the', centerX, 1106);

  const upperCourse = (cert.courseName || 'Course Program').toUpperCase();
  let courseFontSize = 42;
  ctx.font = `800 ${courseFontSize}px "Plus Jakarta Sans", sans-serif`;
  let courseLines = wrapLines(ctx, upperCourse, 1140);
  while (courseLines.length > 2 && courseFontSize > 28) {
    courseFontSize -= 2;
    ctx.font = `800 ${courseFontSize}px "Plus Jakarta Sans", sans-serif`;
    courseLines = wrapLines(ctx, upperCourse, 1140);
  }
  ctx.fillStyle = navyInk;
  courseLines.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, centerX, 1188 + idx * 50);
  });

  // 8. Achievement Paragraph
  const bodyStartY = courseLines.length > 1 ? 1316 : 1280;
  ctx.fillStyle = bodyInk;
  ctx.font = '500 32px "Plus Jakarta Sans", sans-serif';
  const paragraph =
    'This achievement highlights dedicated commitment, and hard work. By completing this program, they have demonstrated a significant understanding and proficiency in the subject matter.';
  const paraLines = wrapLines(ctx, paragraph, 1060);
  paraLines.slice(0, 4).forEach((line, idx) => {
    ctx.fillText(line, centerX, bodyStartY + idx * 48);
  });

  // 9. Horizontal Swallowtail Date Ribbon
  const dateRibY = 1546;
  const dateRibW = 620;
  const dateRibH = 80;
  const notch = 28;
  const drLeft = centerX - dateRibW / 2;
  const drRight = centerX + dateRibW / 2;

  ctx.save();
  ctx.fillStyle = skyRibbon;
  ctx.beginPath();
  ctx.moveTo(drLeft, dateRibY);
  ctx.lineTo(drRight, dateRibY);
  ctx.lineTo(drRight - notch, dateRibY + dateRibH / 2);
  ctx.lineTo(drRight, dateRibY + dateRibH);
  ctx.lineTo(drLeft, dateRibY + dateRibH);
  ctx.lineTo(drLeft + notch, dateRibY + dateRibH / 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = navyInk;
  ctx.font = '500 35px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatCertificateDate(cert.completionDate), centerX, dateRibY + dateRibH / 2 + 1);
  ctx.restore();

  // 10. Institute Address / Credential Line
  ctx.textAlign = 'center';
  ctx.fillStyle = bodyInk;
  ctx.font = '500 25px "Plus Jakarta Sans", sans-serif';
  const scorePart = cert.finalScore !== undefined ? ` · Score: ${cert.finalScore}%` : '';
  ctx.fillText(
    `Learnora Institute, Thakurnagar${scorePart} · ID: ${cert.certificateNumber}`,
    centerX,
    1690
  );

  // 11. Bottom Row: Instructor Signature (left), Royal Rosette Seal (center), Director Signature (right)
  const sigLineY = 1978;
  const leftSigX = 435;
  const rightSigX = 1262;
  const sigHalfW = 165;

  const instructorName = cert.instructorName || 'Academic Faculty Lead';
  const directorName = cert.directorName || 'Anik Baidya';

  // Left: Instructor Signature
  ctx.save();
  ctx.translate(leftSigX, sigLineY - 26);
  ctx.rotate(-0.045);
  ctx.fillStyle = bodyInk;
  ctx.textAlign = 'center';
  ctx.font = '64px "Alex Brush", "Great Vibes", cursive';
  ctx.fillText(instructorName, 0, 0);
  ctx.restore();

  ctx.strokeStyle = bodyInk;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(leftSigX - sigHalfW, sigLineY);
  ctx.lineTo(leftSigX + sigHalfW, sigLineY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = navyInk;
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(instructorName.toUpperCase(), leftSigX, sigLineY + 46);
  ctx.fillStyle = bodyInk;
  ctx.font = '500 25px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Instructor', leftSigX, sigLineY + 84);

  // Center: Royal Blue Scalloped Rosette Ribbon Seal
  drawRoyalRosetteSeal(ctx, centerX, 1898, royalBlue, '#6B8EE2');

  // Right: Director Signature
  ctx.save();
  ctx.translate(rightSigX, sigLineY - 26);
  ctx.rotate(-0.045);
  ctx.fillStyle = bodyInk;
  ctx.textAlign = 'center';
  ctx.font = '64px "Alex Brush", "Great Vibes", cursive';
  ctx.fillText(directorName, 0, 0);
  ctx.restore();

  ctx.strokeStyle = bodyInk;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(rightSigX - sigHalfW, sigLineY);
  ctx.lineTo(rightSigX + sigHalfW, sigLineY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = navyInk;
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(directorName.toUpperCase(), rightSigX, sigLineY + 46);
  ctx.fillStyle = bodyInk;
  ctx.font = '500 25px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Director', rightSigX, sigLineY + 84);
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

  const styleKey = overrideStyle || cert.templateStyle || 'classic-ivory';

  if (styleKey === 'royal-ribbon') {
    canvas.width = PORTRAIT_CERT_WIDTH;
    canvas.height = PORTRAIT_CERT_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderRoyalRibbonCertificate(ctx, cert);
    return;
  }

  const stampImg = await loadImageSafe(DIRECTOR_STAMP_SIGNATURE_PATH);

  canvas.width = CERT_WIDTH;
  canvas.height = CERT_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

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

  // 3. Top Header Row: Brand Wordmark Left, Certificate ID Right
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = '800 50px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = palette.inkPrimary;
  ctx.fillText('Learn', 150, 184);
  const learnW = ctx.measureText('Learn').width;
  ctx.fillStyle = '#FF3B5C';
  ctx.fillText('ora', 150 + learnW, 184);

  ctx.font = '600 15px "JetBrains Mono", monospace';
  ctx.fillStyle = palette.inkMuted;
  ctx.fillText('LEARNORA ACADEMIC INSTITUTE · THAKURNAGAR', 150, 218);

  ctx.textAlign = 'right';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillStyle = palette.inkPrimary;
  ctx.fillText(`CREDENTIAL ID  ${cert.certificateNumber}`, CERT_WIDTH - 150, 176);
  if (cert.studentUniversalId) {
    ctx.font = '500 16px "JetBrains Mono", monospace';
    ctx.fillStyle = palette.inkMuted;
    ctx.fillText(`STUDENT REG  STU-${cert.studentUniversalId}`, CERT_WIDTH - 150, 208);
  }
  ctx.restore();

  // Hairline rule below header
  ctx.strokeStyle = palette.accentSoft;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(150, 254);
  ctx.lineTo(CERT_WIDTH - 150, 254);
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
  ctx.fillText(kickerText, centerX, 344);

  ctx.fillStyle = palette.inkPrimary;
  ctx.font = '700 94px "Playfair Display", Georgia, serif';
  ctx.fillText('Certificate of Completion', centerX, 450);

  // Decorative divider under main title
  ctx.strokeStyle = palette.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(centerX - 180, 486);
  ctx.lineTo(centerX + 180, 486);
  ctx.stroke();

  // 5. Recipient Presentation
  ctx.fillStyle = palette.inkSecondary;
  ctx.font = 'italic 30px "Playfair Display", Georgia, serif';
  ctx.fillText('This certifies that', centerX, 566);

  // Auto-scale student name if very long
  let nameSize = 86;
  ctx.font = `700 ${nameSize}px "Playfair Display", Georgia, serif`;
  while (ctx.measureText(cert.studentName).width > 1680 && nameSize > 52) {
    nameSize -= 4;
    ctx.font = `700 ${nameSize}px "Playfair Display", Georgia, serif`;
  }
  ctx.fillStyle = palette.inkPrimary;
  ctx.fillText(cert.studentName, centerX, 670);

  // Subtle rule under student name
  const nameLineHalf = Math.min(480, Math.max(260, ctx.measureText(cert.studentName).width / 2 + 40));
  ctx.strokeStyle = palette.innerBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(centerX - nameLineHalf, 702);
  ctx.lineTo(centerX + nameLineHalf, 702);
  ctx.stroke();

  // 6. Course Achievement Text
  ctx.fillStyle = palette.inkSecondary;
  ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('has fulfilled all curriculum requirements and examinations for', centerX, 772);

  let courseSize = 54;
  ctx.font = `700 ${courseSize}px "Plus Jakarta Sans", sans-serif`;
  while (ctx.measureText(cert.courseName).width > 1760 && courseSize > 34) {
    courseSize -= 2;
    ctx.font = `700 ${courseSize}px "Plus Jakarta Sans", sans-serif`;
  }
  ctx.fillStyle = palette.inkPrimary;
  ctx.fillText(cert.courseName, centerX, 850);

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
    ctx.fillText(line, centerX, 912 + idx * 34);
  });

  // Statement paragraph
  ctx.fillStyle = palette.inkMuted;
  ctx.font = '400 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    'Awarded in recognition of sustained practical mastery, continuous milestone evaluations, and verified coursework completion.',
    centerX,
    wrappedMeta.length > 1 ? 1002 : 976
  );

  // 7. Bottom Row: Director Stamp & Signature, Official Seal, Instructor Signature, MSME Registered Logo, QR Code
  const sigY = 1352;
  const dirX = 355;
  const sealX = 785;
  const instX = 1225;

  // Director Stamp + Handwritten Signature image
  const directorName = cert.directorName || 'Anik Baidya';
  const cleanStamp = stampImg ? getCleanStampCanvas(stampImg, isDarkTemplate) : null;
  if (cleanStamp) {
    const stampH = 216;
    const stampW = Math.round((cleanStamp.width / cleanStamp.height) * stampH);
    ctx.drawImage(cleanStamp, dirX - stampW / 2, sigY - stampH + 14, stampW, stampH);
  } else {
    ctx.fillStyle = palette.inkPrimary;
    ctx.font = 'italic 44px "Playfair Display", Georgia, serif';
    ctx.fillText(directorName, dirX, sigY - 26);
  }

  ctx.strokeStyle = palette.inkMuted;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(dirX - 170, sigY);
  ctx.lineTo(dirX + 170, sigY);
  ctx.stroke();

  ctx.fillStyle = palette.inkPrimary;
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(directorName, dirX, sigY + 34);
  ctx.fillStyle = palette.inkMuted;
  ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Director · Learnora (Thakurnagar)', dirX, sigY + 62);

  // Seal
  drawSeal(ctx, sealX, sigY - 30, palette);

  // Instructor signature
  const instructorName = cert.instructorName || 'Academic Faculty Lead';
  ctx.fillStyle = palette.inkPrimary;
  ctx.font = 'italic 44px "Playfair Display", Georgia, serif';
  ctx.fillText(instructorName, instX, sigY - 26);

  ctx.strokeStyle = palette.inkMuted;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(instX - 170, sigY);
  ctx.lineTo(instX + 170, sigY);
  ctx.stroke();

  ctx.fillStyle = palette.inkPrimary;
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(instructorName, instX, sigY + 34);
  ctx.fillStyle = palette.inkMuted;
  ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Lead Course Instructor', instX, sigY + 62);

  // 8. MSME Registered Accreditation Badge (bottom-right side beside QR Code)
  drawMsmeBadge(ctx, 1555, sigY - 72, palette, isDarkTemplate);

  // 9. Genuine Local QR Code (bottom-right)
  const qrSize = 160;
  const qrX = CERT_WIDTH - 150 - qrSize;
  const qrY = sigY - 134;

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

  // 10. Bottom Institutional Footer Line
  ctx.fillStyle = palette.inkMuted;
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(
    `LEARNORA.IN   ·   MSME REGISTERED   ·   ID: ${cert.certificateNumber}   ·   ISSUED ${formatCertificateDate(cert.completionDate).toUpperCase()}`,
    centerX,
    CERT_HEIGHT - 104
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
 * Generates a genuine single-page A4 PDF 1.4 file (portrait or landscape matching canvas orientation)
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

  // 3: Page (A4 portrait 595.28 x 841.89 or A4 landscape 841.89 x 595.28)
  const isPortrait = imgHeight > imgWidth;
  const pageW = isPortrait ? '595.28' : '841.89';
  const pageH = isPortrait ? '841.89' : '595.28';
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
  const pageSize = canvas.height > canvas.width ? 'A4 portrait' : 'A4 landscape';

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
    @page { size: ${pageSize}; margin: 0; }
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
