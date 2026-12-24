import { createNoise } from './noise.ts';

/** Grid cells along the shorter side of the screen. */
const RESOLUTION = 160;
const WARP = 0.075;
const BASE_RINGS = 2.6;

export interface FieldSnapshot {
  cols: number;
  rows: number;
  ink: string;
  warmth: string;
}

/**
 * The day's print, stored as a height map. Activity raises soft hills and the
 * contour lines around them are the rings. Distances are in units of the
 * shorter screen side, so the print looks alike on any monitor.
 */
export class Field {
  readonly cols: number;
  readonly rows: number;
  /** Cell size, in units of the shorter side. */
  readonly cell = 1 / RESOLUTION;
  /** Accumulated ink, in rings, before the density limit is applied. */
  private ink: Float32Array;
  /** Ink multiplied by the warmth it was laid down with. */
  private warmInk: Float32Array;
  private readonly base: Float32Array;
  private readonly warpX: Float32Array;
  private readonly warpY: Float32Array;

  /** `width` and `height` are in units of the shorter side, so one of them is 1. */
  constructor(width: number, height: number, seed: number) {
    this.cols = Math.ceil(width * RESOLUTION) + 1;
    this.rows = Math.ceil(height * RESOLUTION) + 1;
    const size = this.cols * this.rows;
    this.ink = new Float32Array(size);
    this.warmInk = new Float32Array(size);
    this.base = new Float32Array(size);
    this.warpX = new Float32Array(size);
    this.warpY = new Float32Array(size);

    const noise = createNoise(seed);
    for (let row = 0, i = 0; row < this.rows; row++) {
      for (let col = 0; col < this.cols; col++, i++) {
        const x = col * this.cell;
        const y = row * this.cell;
        const terrain = 0.5 + 0.5 * noise(x * 1.7, y * 1.7) + 0.16 * noise(x * 4 + 40, y * 4);
        this.base[i] = BASE_RINGS * Math.max(0, terrain);
        // Bends every hill the same way, so rings come out organic, not circular.
        this.warpX[i] = WARP * (noise(x * 2.3 + 90, y * 2.3) + 0.35 * noise(x * 6, y * 6 + 70));
        this.warpY[i] = WARP * (noise(x * 2.3, y * 2.3 + 90) + 0.35 * noise(x * 6 + 70, y * 6));
      }
    }
  }

  /** Raises a soft hill `amount` rings high. */
  deposit(x: number, y: number, radius: number, amount: number, warmth: number): void {
    const { cols, rows, cell } = this;
    const reach = radius * 3 + WARP * 3;
    const left = Math.max(0, Math.floor((x - reach) / cell));
    const right = Math.min(cols - 1, Math.ceil((x + reach) / cell));
    const top = Math.max(0, Math.floor((y - reach) / cell));
    const bottom = Math.min(rows - 1, Math.ceil((y + reach) / cell));
    const col = Math.min(cols - 1, Math.max(0, Math.round(x / cell)));
    const row = Math.min(rows - 1, Math.max(0, Math.round(y / cell)));
    const centre = row * cols + col;
    const cx = x + this.warpX[centre]!;
    const cy = y + this.warpY[centre]!;
    const falloff = -1 / (2 * radius * radius);

    for (let r = top; r <= bottom; r++) {
      for (let c = left, i = r * cols + left; c <= right; c++, i++) {
        const dx = c * cell + this.warpX[i]! - cx;
        const dy = r * cell + this.warpY[i]! - cy;
        const added = amount * Math.exp((dx * dx + dy * dy) * falloff);
        if (added < 1e-5) continue;
        this.ink[i]! += added;
        this.warmInk[i]! += added * warmth;
      }
    }
  }

  /** Height in rings. It approaches `maxRings` but never exceeds it. */
  heights(maxRings: number, out = new Float32Array(this.ink.length)): Float32Array {
    for (let i = 0; i < out.length; i++) {
      out[i] = maxRings * (1 - Math.exp(-(this.ink[i]! + this.base[i]!) / maxRings));
    }
    return out;
  }

  /** Warmth of the ink at a cell. Bare paper takes on the current warmth. */
  warmthAt(i: number, now: number): number {
    const base = this.base[i]! + 1e-3;
    return (this.warmInk[i]! + base * now) / (this.ink[i]! + base);
  }

  save(): FieldSnapshot {
    return { cols: this.cols, rows: this.rows, ink: encode(this.ink), warmth: encode(this.warmInk) };
  }

  /** Restores a snapshot, stretching it if the screen has changed shape. */
  restore(snapshot: FieldSnapshot): void {
    const { cols, rows } = snapshot;
    const ink = decode(snapshot.ink);
    const warmth = decode(snapshot.warmth);
    if (!(cols > 1 && rows > 1) || ink.length !== cols * rows || warmth.length !== ink.length) {
      throw new Error('Saved print is damaged');
    }
    this.ink = resample(ink, cols, rows, this.cols, this.rows);
    this.warmInk = resample(warmth, cols, rows, this.cols, this.rows);
  }
}

function resample(from: Float32Array, cols: number, rows: number, toCols: number, toRows: number): Float32Array {
  if (cols === toCols && rows === toRows) return from;
  const out = new Float32Array(toCols * toRows);
  for (let r = 0, i = 0; r < toRows; r++) {
    const y = (r / (toRows - 1)) * (rows - 1);
    const y0 = Math.min(rows - 2, Math.floor(y));
    for (let c = 0; c < toCols; c++, i++) {
      const x = (c / (toCols - 1)) * (cols - 1);
      const x0 = Math.min(cols - 2, Math.floor(x));
      const at = y0 * cols + x0;
      const top = from[at]! + (from[at + 1]! - from[at]!) * (x - x0);
      const bottom = from[at + cols]! + (from[at + cols + 1]! - from[at + cols]!) * (x - x0);
      out[i] = top + (bottom - top) * (y - y0);
    }
  }
  return out;
}

/** Packs values as 16-bit integers in base64, after the scale they share. */
function encode(values: Float32Array): string {
  let peak = 1e-6;
  for (const value of values) peak = Math.max(peak, value);
  const bytes = new Uint8Array(values.length * 2);
  values.forEach((value, i) => {
    const packed = Math.round((value / peak) * 65535);
    bytes[i * 2] = packed & 255;
    bytes[i * 2 + 1] = packed >> 8;
  });
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return `${peak}|${btoa(binary)}`;
}

function decode(text: string): Float32Array {
  const [scale = '', data = ''] = text.split('|');
  const peak = Number(scale);
  if (!Number.isFinite(peak)) throw new Error('Saved print is damaged');
  const binary = atob(data);
  const values = new Float32Array(binary.length >> 1);
  for (let i = 0; i < values.length; i++) {
    values[i] = ((binary.charCodeAt(i * 2) | (binary.charCodeAt(i * 2 + 1) << 8)) / 65535) * peak;
  }
  return values;
}
