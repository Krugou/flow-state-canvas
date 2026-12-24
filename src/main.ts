import { dayWarmth, lastReset, nextReset } from './clock.ts';
import { Field } from './field.ts';
import { Live } from './live.ts';
import { connectLively } from './lively.ts';
import { random } from './noise.ts';
import { PALETTES } from './palettes.ts';
import { drawPrint } from './print.ts';
import { applyQuery, applySetting, settings } from './settings.ts';
import { loadSheet, saveSheet } from './storage.ts';

const BACKGROUND = '#0A0A0C';
const FRAME_MS = 1000 / 30;
const REDRAW_SECONDS = 3;
const CLEAR_SECONDS = 6;
const SAVE_SECONDS = 45;
const HOLD_SECONDS = 2.5;
const HOLD_SLACK_PX = 8;

const query = new URLSearchParams(location.search);
applyQuery(query);
/** `?preview=0..1` shows a made-up day at that point. It is never saved. */
const preview = query.has('preview') ? Math.min(1, Math.max(0, Number(query.get('preview')) || 0)) : null;

const canvas = document.querySelector<HTMLCanvasElement>('#canvas')!;
const ctx = canvas.getContext('2d', { alpha: false })!;
const live = new Live();

// The print is drawn off screen now and then, and each new state dissolves in over the last.
let shown = document.createElement('canvas');
let incoming = document.createElement('canvas');
let blend = 1;
let blendSeconds = REDRAW_SECONDS;

let width = 1;
let height = 1;
let unit = 1;
let field: Field;
let seed = 0;
let resetAt = 0;

let printDirty = true;
let screenDirty = true;
let sinceRedraw = 0;
let sinceSave = 0;

const pointer = {
  x: 0, y: 0, penX: 0, penY: 0,
  seen: false, down: false,
  downX: 0, downY: 0, held: 0, holdRipple: false,
  still: 0, travelled: 0, sinceRipple: 0,
};
let idleIn = 4;

const newSeed = () => Math.floor(Math.random() * 2 ** 31);
const warmthNow = () => (preview === null ? dayWarmth(Date.now(), settings.resetHour) : preview);

function deposit(x: number, y: number, radius: number, amount: number): void {
  field.deposit(x / unit, y / unit, radius, amount, warmthNow());
  printDirty = true;
}

// --- The day's sheet ---

function startSheet(): void {
  seed = newSeed();
  field = new Field(width / unit, height / unit, seed);
}

function clearSheet(): void {
  startSheet();
  save();
  renderPrint(CLEAR_SECONDS);
}

function save(): void {
  sinceSave = 0;
  if (preview !== null) return;
  saveSheet({ seed, savedAt: Date.now(), resetHour: settings.resetHour, field: field.save() });
}

function openSheet(): void {
  if (preview !== null) {
    seed = 20;
    field = new Field(width / unit, height / unit, seed);
    paintPreview(preview);
    return;
  }
  startSheet();
  const sheet = loadSheet();
  if (!sheet || lastReset(Date.now(), sheet.resetHour) > sheet.savedAt) return;
  try {
    const restored = new Field(width / unit, height / unit, sheet.seed);
    restored.restore(sheet.field);
    field = restored;
    seed = sheet.seed;
  } catch {
    // Unreadable, so keep the fresh sheet.
  }
}

function paintPreview(progress: number): void {
  const next = random(8);
  const places = Array.from({ length: 5 }, () => [0.15 + 0.7 * next(), 0.15 + 0.7 * next()] as const);
  const strokes = 1500;
  for (let i = 0; i < strokes * progress; i++) {
    const time = i / strokes;
    const [px, py] = places[Math.min(4, Math.floor(time * 5 + next() * 1.4 - 0.2) & 7)] ?? places[0]!;
    const x = (px + (next() - 0.5) * 0.3) * (width / unit);
    const y = (py + (next() - 0.5) * 0.3) * (height / unit);
    field.deposit(x, y, 0.09 + next() * 0.09, 0.09, time);
  }
}

// --- Rendering ---

function renderPrint(seconds: number): void {
  // Fold any unfinished dissolve into one image first, so nothing jumps.
  if (blend < 1) {
    const mix = shown.getContext('2d')!;
    mix.setTransform(1, 0, 0, 1, 0, 0);
    mix.globalCompositeOperation = 'copy';
    mix.globalAlpha = 1;
    const frozen = document.createElement('canvas');
    frozen.width = shown.width;
    frozen.height = shown.height;
    composePrint(frozen.getContext('2d')!);
    mix.drawImage(frozen, 0, 0);
    mix.globalCompositeOperation = 'source-over';
  } else {
    [shown, incoming] = [incoming, shown];
  }
  const target = incoming.getContext('2d')!;
  target.setTransform(1, 0, 0, 1, 0, 0);
  target.clearRect(0, 0, incoming.width, incoming.height);
  const scale = canvas.width / width;
  target.setTransform(scale, 0, 0, scale, 0, 0);
  drawPrint(target, field, field.cell * unit, {
    palette: PALETTES[settings.colorScheme]!,
    opacity: settings.lineOpacity / 100,
    maxRings: settings.maxRings,
    warmth: warmthNow(),
  });
  blend = 0;
  blendSeconds = seconds;
  printDirty = false;
  sinceRedraw = 0;
}

/** Adding the two states keeps unchanged lines at a constant brightness. */
function composePrint(target: CanvasRenderingContext2D): void {
  const t = blend * blend * (3 - 2 * blend);
  target.globalCompositeOperation = 'lighter';
  if (t < 1) {
    target.globalAlpha = 1 - t;
    target.drawImage(shown, 0, 0);
  }
  target.globalAlpha = t;
  target.drawImage(incoming, 0, 0);
  target.globalAlpha = 1;
  target.globalCompositeOperation = 'source-over';
}

function draw(): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  composePrint(ctx);
  const scale = canvas.width / width;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  live.draw(ctx, {
    palette: PALETTES[settings.colorScheme]!,
    opacity: settings.lineOpacity / 100,
    warmth: warmthNow(),
    persistence: settings.persistence,
  });
}

// --- Rhythm ---

function followPointer(dt: number): void {
  if (!pointer.seen) return;
  pointer.still += dt;
  pointer.sinceRipple += dt;

  // The pen trails behind the cursor, which rounds off jitter and sharp turns.
  const ease = 1 - Math.exp(-dt / 0.16);
  const dx = (pointer.x - pointer.penX) * ease;
  const dy = (pointer.y - pointer.penY) * ease;
  const moved = Math.hypot(dx, dy);
  if (moved > 0.4) {
    pointer.penX += dx;
    pointer.penY += dy;
    pointer.travelled += moved;
    live.ink(pointer.penX, pointer.penY, true);
    // Limited per second, so frantic movement doesn't flood the page.
    deposit(pointer.penX, pointer.penY, 0.085, Math.min(0.03 * dt, (moved / unit) * 0.06));
    if (pointer.travelled > unit * 0.22 && pointer.sinceRipple > 1.1) {
      live.ripple(pointer.penX, pointer.penY, unit * 0.075, 3, 0.4);
      pointer.travelled = 0;
      pointer.sinceRipple = 0;
    }
  }

  if (pointer.down) {
    pointer.held += dt;
    if (!pointer.holdRipple && pointer.held > 0.8) {
      // A wide ripple says the hold has been noticed.
      pointer.holdRipple = true;
      live.ripple(pointer.downX, pointer.downY, unit * 0.45, 7, 0.6);
    }
    if (pointer.held > HOLD_SECONDS) {
      pointer.down = false;
      clearSheet();
    }
  }
}

function breathe(dt: number): void {
  idleIn -= dt;
  if (idleIn > 0) return;
  const resting = pointer.still > 8;
  idleIn = 22 + Math.random() * 22;
  // While the cursor rests, ripples gather around it. Otherwise they wander the page.
  const near = pointer.seen && resting && Math.random() < 0.45;
  const spread = unit * 0.35;
  const x = near ? pointer.x + (Math.random() - 0.5) * spread : Math.random() * width;
  const y = near ? pointer.y + (Math.random() - 0.5) * spread : Math.random() * height;
  live.ripple(x, y, unit * (0.12 + Math.random() * 0.14), 4, 0.42);
  deposit(x, y, 0.11 + Math.random() * 0.08, 0.06);
}

let frame = 0;
let last = 0;
const pauses = { lively: false, hidden: document.hidden };

function tick(now: number): void {
  frame = requestAnimationFrame(tick);
  if (now - last < FRAME_MS - 2) return;
  // Capped, so time spent paused is skipped, not replayed.
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  if (preview === null && Date.now() >= resetAt) {
    resetAt = nextReset(Date.now(), settings.resetHour);
    clearSheet();
  }

  followPointer(dt);
  breathe(dt);
  const wasActive = live.active;
  live.step(dt, settings.persistence);

  sinceRedraw += dt;
  sinceSave += dt;
  if (blend < 1) {
    blend = Math.min(1, blend + dt / blendSeconds);
    screenDirty = true;
  } else if (printDirty && sinceRedraw >= REDRAW_SECONDS) {
    renderPrint(REDRAW_SECONDS);
  }
  if (sinceSave > SAVE_SECONDS) save();

  // An empty, settled canvas costs nothing.
  if (screenDirty || wasActive) draw();
  screenDirty = false;
}

function updateRunning(): void {
  const paused = pauses.lively || pauses.hidden;
  if (paused && frame) {
    cancelAnimationFrame(frame);
    frame = 0;
    pointer.down = false;
    save();
  } else if (!paused && !frame) {
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
}

// --- Wiring ---

function resize(): void {
  const nextWidth = Math.max(1, window.innerWidth);
  const nextHeight = Math.max(1, window.innerHeight);
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const pixelWidth = Math.round(nextWidth * ratio);
  const pixelHeight = Math.round(nextHeight * ratio);
  if (field && canvas.width === pixelWidth && canvas.height === pixelHeight) return;

  width = nextWidth;
  height = nextHeight;
  unit = Math.min(width, height);
  for (const target of [canvas, shown, incoming]) {
    target.width = pixelWidth;
    target.height = pixelHeight;
  }
  if (!field) {
    openSheet();
  } else {
    const snapshot = field.save();
    field = new Field(width / unit, height / unit, seed);
    field.restore(snapshot);
    live.clear();
    pointer.seen = false;
  }
  blend = 1;
  renderPrint(REDRAW_SECONDS);
  draw();
}

function refreshStyle(): void {
  // Drawn on the next frame, so dragging a slider costs one redraw per dissolve at most.
  printDirty = true;
  screenDirty = true;
  sinceRedraw = REDRAW_SECONDS;
  blendSeconds = Math.min(blendSeconds, 0.6);
}

connectLively({
  onProperty(name, value) {
    if (name === 'clearCanvas') {
      if (value) clearSheet();
      return;
    }
    if (!applySetting(name, value)) return;
    if (name === 'resetHour') resetAt = nextReset(Date.now(), settings.resetHour);
    refreshStyle();
  },
  onPause(paused) {
    pauses.lively = paused;
    updateRunning();
  },
});

window.addEventListener('pointermove', (event) => {
  const { clientX: x, clientY: y } = event;
  const jump = Math.hypot(x - pointer.x, y - pointer.y) > unit * 0.5;
  // After a rest or a leap, lift the pen and start a new line.
  if (!pointer.seen || jump || pointer.still > 1.5) {
    pointer.penX = x;
    pointer.penY = y;
    pointer.seen = true;
    live.ink(x, y, false);
  }
  pointer.x = x;
  pointer.y = y;
  pointer.still = 0;
  if (Math.hypot(x - pointer.downX, y - pointer.downY) > HOLD_SLACK_PX) pointer.down = false;
});

window.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) return;
  const { clientX: x, clientY: y } = event;
  Object.assign(pointer, { down: true, downX: x, downY: y, held: 0, holdRipple: false });
  live.ripple(x, y, unit * 0.15, 5, 0.75);
  deposit(x, y, 0.07, 0.12);
});

for (const type of ['pointerup', 'pointercancel', 'blur']) {
  window.addEventListener(type, () => {
    pointer.down = false;
  });
}

let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(resize, 150);
});
document.addEventListener('visibilitychange', () => {
  pauses.hidden = document.hidden;
  updateRunning();
});
window.addEventListener('pagehide', save);

resize();
resetAt = nextReset(Date.now(), settings.resetHour);
updateRunning();
