import { createNoise } from './noise.ts';
import { inkColor, type Palette } from './palettes.ts';

const MAX_RIPPLES = 28;
const MAX_POINTS = 700;
const TAU = Math.PI * 2;

export interface LiveStyle {
  palette: Palette;
  opacity: number;
  warmth: number;
  /** Seconds for a ripple or line to settle. */
  persistence: number;
}

interface Ripple {
  x: number;
  y: number;
  age: number;
  /** Final radius, in pixels. */
  reach: number;
  rings: number;
  strength: number;
  phase: number;
}

interface InkPoint {
  x: number;
  y: number;
  nx: number;
  ny: number;
  age: number;
  /** False where the pen was lifted before this point. */
  joined: boolean;
}

const wobble = createNoise(71);
const easeOut = (t: number) => 1 - (1 - t) ** 3;
/** Rises gently, then fades out: nothing ever pops in. */
const envelope = (t: number) => Math.min(1, t / 0.12) ** 2 * (1 - t) ** 1.6;

/** Everything that moves: ripples, and the ink line that follows the cursor. */
export class Live {
  private ripples: Ripple[] = [];
  private points: InkPoint[] = [];

  get active(): boolean {
    return this.ripples.length > 0 || this.points.length > 0;
  }

  ripple(x: number, y: number, reach: number, rings: number, strength: number): void {
    if (this.ripples.length >= MAX_RIPPLES) return;
    this.ripples.push({ x, y, age: 0, reach, rings, strength, phase: Math.random() * 100 });
  }

  ink(x: number, y: number, joined: boolean): void {
    const last = this.points.at(-1);
    let nx = 0;
    let ny = 0;
    if (last && joined) {
      const length = Math.hypot(x - last.x, y - last.y) || 1;
      nx = last.nx * 0.65 - ((y - last.y) / length) * 0.35;
      ny = last.ny * 0.65 + ((x - last.x) / length) * 0.35;
    }
    this.points.push({ x, y, nx, ny, age: 0, joined: joined && last !== undefined });
    if (this.points.length > MAX_POINTS) this.points.shift();
  }

  clear(): void {
    this.ripples = [];
    this.points = [];
  }

  step(dt: number, persistence: number): void {
    // Ages run from 0 to 1, so changing the persistence never makes anything jump.
    for (const ripple of this.ripples) ripple.age += dt / persistence;
    for (const point of this.points) point.age += dt / (persistence * 0.8);
    this.ripples = this.ripples.filter((ripple) => ripple.age < 1);
    this.points = this.points.filter((point) => point.age < 1);
  }

  draw(ctx: CanvasRenderingContext2D, style: LiveStyle): void {
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    for (const ripple of this.ripples) this.drawRipple(ctx, ripple, style);
    this.drawInk(ctx, style);
  }

  private drawRipple(ctx: CanvasRenderingContext2D, ripple: Ripple, style: LiveStyle): void {
    for (let ring = 0; ring < ripple.rings; ring++) {
      // Each ring sets out a little after the one before it.
      const delay = ring * 0.09;
      const t = (ripple.age - delay) / (1 - delay);
      if (t <= 0) continue;
      const radius = ripple.reach * easeOut(t) * (1 - ring / (ripple.rings + 1.5));
      const alpha = style.opacity * ripple.strength * envelope(t) * (1 - (ring / ripple.rings) * 0.5);
      if (alpha < 0.002 || radius < 1) continue;

      const steps = Math.min(160, Math.max(40, Math.round(radius / 2.5)));
      ctx.beginPath();
      for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * TAU;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        const bend = wobble(ripple.phase + cos * 0.9, ripple.phase + sin * 0.9 + ring * 0.08);
        const r = radius * (1 + 0.11 * bend);
        ctx.lineTo(ripple.x + cos * r, ripple.y + sin * r);
      }
      ctx.closePath();
      ctx.strokeStyle = inkColor(style.palette, style.warmth, alpha);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  private drawInk(ctx: CanvasRenderingContext2D, style: LiveStyle): void {
    // The pen line, and two fainter ones that drift apart like a wake.
    for (const side of [0, -1, 1]) {
      ctx.lineWidth = side === 0 ? 1 : 0.8;
      for (let i = 1; i < this.points.length - 1; i++) {
        const before = this.points[i - 1]!;
        const point = this.points[i]!;
        const after = this.points[i + 1]!;
        if (!point.joined || !after.joined) continue;
        const alpha = style.opacity * (1 - point.age) ** 1.8 * Math.min(1, point.age / 0.03) * (side === 0 ? 0.42 : 0.2);
        if (alpha < 0.002) continue;
        const spread = (p: InkPoint) => side * (2 + 20 * easeOut(p.age));
        const x0 = before.x + before.nx * spread(before);
        const y0 = before.y + before.ny * spread(before);
        const x1 = point.x + point.nx * spread(point);
        const y1 = point.y + point.ny * spread(point);
        const x2 = after.x + after.nx * spread(after);
        const y2 = after.y + after.ny * spread(after);
        ctx.strokeStyle = inkColor(style.palette, style.warmth, alpha);
        ctx.beginPath();
        ctx.moveTo((x0 + x1) / 2, (y0 + y1) / 2);
        ctx.quadraticCurveTo(x1, y1, (x1 + x2) / 2, (y1 + y2) / 2);
        ctx.stroke();
      }
    }
  }
}
