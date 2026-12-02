import { colors } from '../design/tokens';
import { LOGO_PATHS } from '../components/layout/Logo';
import type { CertificateData } from '../components/certificate/CertificateArt';

export interface CertificateLabels {
  brand: string;
  heading: string;
  certifies: string;
  completed: string;
  instructor: string;
  idLabel: string;
  dateLabel: string;
}

const W = 1600;
const H = 1131; // A4 landscape ratio

/**
 * Draws the certificate on a canvas and returns a PNG blob (about 60–90 KB).
 * Real file, no server and no library: the "Download PNG" button.
 */
export async function renderCertificatePng(data: CertificateData, labels: CertificateLabels): Promise<Blob> {
  try {
    await document.fonts?.ready;
  } catch {
    /* fall back to system fonts */
  }
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');
  const font = (weight: number, size: number, style = '') => `${style} ${weight} ${size}px "Instrument Sans Variable", system-ui, sans-serif`;
  const display = (size: number) => `800 ${size}px "Bricolage Grotesque Variable", system-ui, sans-serif`;

  ctx.fillStyle = colors.white;
  ctx.fillRect(0, 0, W, H);

  // Frame
  ctx.strokeStyle = colors.accent.DEFAULT;
  ctx.lineWidth = 8;
  ctx.strokeRect(40, 40, W - 80, H - 80);
  ctx.globalAlpha = 0.4;
  ctx.lineWidth = 2;
  ctx.strokeRect(58, 58, W - 116, H - 116);
  ctx.globalAlpha = 1;

  // Logo
  const logoX = W / 2 - 90;
  ctx.fillStyle = colors.accent.DEFAULT;
  ctx.beginPath();
  ctx.roundRect(logoX, 120, 64, 64, 18);
  ctx.fill();
  // Same book-and-leaf geometry as the on-screen logo (32px design, scaled ×2).
  ctx.save();
  ctx.translate(logoX, 120);
  ctx.scale(2, 2);
  ctx.fillStyle = colors.white;
  ctx.fill(new Path2D(LOGO_PATHS.leftPage));
  ctx.fill(new Path2D(LOGO_PATHS.rightPage));
  ctx.fillStyle = colors.accent.muted;
  ctx.fill(new Path2D(LOGO_PATHS.leaf));
  ctx.restore();
  ctx.fillStyle = colors.ink.DEFAULT;
  ctx.font = display(40);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(labels.brand, logoX + 84, 154);

  ctx.textAlign = 'center';
  const center = (text: string, y: number, f: string, color: string) => {
    ctx.font = f;
    ctx.fillStyle = color;
    ctx.fillText(text, W / 2, y, W - 240);
  };
  ctx.letterSpacing = '6px';
  center(labels.heading.toUpperCase(), 240, font(700, 26), colors.accent.strong);
  ctx.letterSpacing = '0px';
  center(labels.certifies, 380, font(400, 28), colors.ink.muted);
  center(data.learnerName, 470, display(88), colors.ink.DEFAULT);
  center(labels.completed, 560, font(400, 28), colors.ink.muted);
  center(data.courseTitle, 640, display(52), colors.ink.DEFAULT);
  center(data.detailLabel, 710, font(400, 26), colors.ink.secondary);

  // Footer: instructor · id · date
  const cols = [W * 0.22, W * 0.5, W * 0.78];
  ctx.strokeStyle = colors.line.strong;
  ctx.lineWidth = 2;
  for (const x of [cols[0], cols[2]]) {
    ctx.beginPath();
    ctx.moveTo(x - 170, 935);
    ctx.lineTo(x + 170, 935);
    ctx.stroke();
  }
  const at = (text: string, x: number, y: number, f: string, color: string) => {
    ctx.font = f;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, 360);
  };
  at(data.instructorName, cols[0], 905, font(400, 32, 'italic'), colors.ink.secondary);
  at(labels.instructor, cols[0], 970, font(400, 22), colors.ink.muted);
  at(labels.idLabel, cols[1], 900, font(400, 22), colors.ink.muted);
  at(data.id, cols[1], 940, font(600, 28), colors.ink.DEFAULT);
  at(data.issuedLabel, cols[2], 905, font(400, 32), colors.ink.secondary);
  at(labels.dateLabel, cols[2], 970, font(400, 22), colors.ink.muted);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png'));
}

/** Saves a blob as a file via a temporary link. */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
