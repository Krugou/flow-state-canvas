import properties from '../lively/LivelyProperties.json';
import { PALETTES } from './palettes.ts';

export interface Settings {
  /** Percent. */
  lineOpacity: number;
  /** Seconds. */
  persistence: number;
  colorScheme: number;
  maxRings: number;
  resetHour: number;
}

type Name = keyof Settings;

const RANGES: Record<Name, readonly [min: number, max: number]> = {
  lineOpacity: [properties.lineOpacity.min, properties.lineOpacity.max],
  persistence: [properties.persistence.min, properties.persistence.max],
  colorScheme: [0, PALETTES.length - 1],
  maxRings: [properties.maxRings.min, properties.maxRings.max],
  resetHour: [0, 23],
};

const WHOLE: readonly Name[] = ['colorScheme', 'maxRings', 'resetHour'];

export const settings: Settings = {
  lineOpacity: properties.lineOpacity.value,
  persistence: properties.persistence.value,
  colorScheme: properties.colorScheme.value,
  maxRings: properties.maxRings.value,
  resetHour: properties.resetHour.value,
};

/** Applies one setting, clamped to its range. Returns false if it was unknown or invalid. */
export function applySetting(name: string, value: unknown): boolean {
  if (!Object.hasOwn(RANGES, name)) return false;
  const number = typeof value === 'string' && value.trim() === '' ? NaN : Number(value);
  if (value === null || !Number.isFinite(number)) return false;
  const key = name as Name;
  const [min, max] = RANGES[key];
  const clamped = Math.min(max, Math.max(min, number));
  settings[key] = WHOLE.includes(key) ? Math.round(clamped) : clamped;
  return true;
}

/** URL wallpapers get no Customise menu, so the same names work as query parameters. */
export function applyQuery(query: URLSearchParams): void {
  for (const [name, value] of query) applySetting(name, value);
}
