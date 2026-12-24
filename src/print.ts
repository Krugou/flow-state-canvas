import type { Field } from './field.ts';
import { inkColor, type Palette } from './palettes.ts';

const WARMTH_STEPS = 10;
const CLARITY_STEPS = 6;

export interface PrintStyle {
  palette: Palette;
  /** 0..1 */
  opacity: number;
  maxRings: number;
  warmth: number;
}

/**
 * Draws the field's contour lines with marching squares. Segments are grouped by
 * colour and strength, so a whole print takes a few dozen strokes.
 */
export function drawPrint(ctx: CanvasRenderingContext2D, field: Field, cellPx: number, style: PrintStyle): void {
  const { cols, rows } = field;
  const z = field.heights(style.maxRings);
  const buckets = new Map<number, number[]>();

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const i = r * cols + c;
      const a = z[i]!;
      const b = z[i + 1]!;
      const d = z[i + cols]!;
      const e = z[i + cols + 1]!;
      const low = Math.min(a, b, d, e);
      const high = Math.max(a, b, d, e);
      const first = Math.ceil(low - 0.5);
      const last = Math.ceil(high - 0.5) - 1;
      if (last < first) continue;

      // Where rings crowd together, thin them out so they never merge into a bright patch.
      const slope = Math.hypot(b - a + e - d, d - a + e - b) / (2 * cellPx);
      const spacing = 1 / Math.max(slope, 1e-6);
      const clarity = Math.round(Math.min(1, Math.max(0.15, (spacing - 1.5) / 9)) * CLARITY_STEPS);
      const warmth = Math.round(field.warmthAt(i, style.warmth) * WARMTH_STEPS);

      for (let ring = first; ring <= last; ring++) {
        const level = ring + 0.5;
        // As on a map, every fifth line is a little stronger.
        const key = (warmth * (CLARITY_STEPS + 1) + clarity) * 2 + (ring % 5 === 4 ? 1 : 0);
        let lines = buckets.get(key);
        if (!lines) buckets.set(key, (lines = []));
        cross(lines, c, r, a, b, d, e, level);
      }
    }
  }

  ctx.lineCap = 'butt';
  for (const [key, lines] of buckets) {
    const major = key % 2 === 1;
    const rest = key >> 1;
    const clarity = (rest % (CLARITY_STEPS + 1)) / CLARITY_STEPS;
    const warmth = Math.floor(rest / (CLARITY_STEPS + 1)) / WARMTH_STEPS;
    ctx.strokeStyle = inkColor(style.palette, warmth, style.opacity * clarity * (major ? 0.62 : 0.36));
    ctx.lineWidth = major ? 1.15 : 0.85;
    ctx.beginPath();
    for (let i = 0; i < lines.length; i += 4) {
      ctx.moveTo(lines[i]! * cellPx, lines[i + 1]! * cellPx);
      ctx.lineTo(lines[i + 2]! * cellPx, lines[i + 3]! * cellPx);
    }
    ctx.stroke();
  }
}

/** Adds the segments where `level` crosses one cell. Corners are a b / d e. */
function cross(
  out: number[], c: number, r: number, a: number, b: number, d: number, e: number, level: number,
): void {
  const top = a > level !== b > level;
  const right = b > level !== e > level;
  const bottom = d > level !== e > level;
  const left = a > level !== d > level;
  const tx = c + (level - a) / (b - a);
  const ry = r + (level - b) / (e - b);
  const bx = c + (level - d) / (e - d);
  const ly = r + (level - a) / (d - a);

  if (top && right && bottom && left) {
    // Saddle: join whichever pair the centre belongs to.
    if ((a + b + d + e) / 4 > level === a > level) out.push(tx, r, c + 1, ry, c, ly, bx, r + 1);
    else out.push(tx, r, c, ly, bx, r + 1, c + 1, ry);
    return;
  }
  if (top) out.push(tx, r);
  if (right) out.push(c + 1, ry);
  if (bottom) out.push(bx, r + 1);
  if (left) out.push(c, ly);
}
