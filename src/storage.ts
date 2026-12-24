import type { FieldSnapshot } from './field.ts';

export interface Sheet {
  seed: number;
  savedAt: number;
  /** The reset hour in force when this was saved. Lively sends settings only after load. */
  resetHour: number;
  field: FieldSnapshot;
}

/** Monitors showing the same URL share storage, so each one keeps its own sheet. */
function key(): string {
  const { width, height } = screen;
  const { availLeft = 0, availTop = 0 } = screen as Screen & { availLeft?: number; availTop?: number };
  return `flow-state-canvas:${width}x${height}@${availLeft},${availTop}`;
}

export function loadSheet(): Sheet | null {
  try {
    return JSON.parse(localStorage.getItem(key()) ?? 'null') as Sheet | null;
  } catch {
    return null;
  }
}

export function saveSheet(sheet: Sheet): void {
  try {
    localStorage.setItem(key(), JSON.stringify(sheet));
  } catch {
    // Storage is blocked or full. The print still works, it just won't survive a reload.
  }
}
