type Rgb = readonly [number, number, number];

export interface Palette {
  morning: Rgb;
  evening: Rgb;
}

/** Same order as `colorScheme.items` in LivelyProperties.json. */
export const PALETTES: readonly Palette[] = [
  { morning: [176, 183, 194], evening: [201, 190, 176] }, // Monochrome
  { morning: [98, 142, 188], evening: [156, 148, 176] }, // Muted slate
  { morning: [178, 146, 98], evening: [214, 134, 56] }, // Dim amber
];

/** `warmth` runs from 0 (morning) to 1 (evening). */
export function inkColor(palette: Palette, warmth: number, alpha: number): string {
  const [r, g, b] = palette.morning.map((m, i) => Math.round(m + (palette.evening[i]! - m) * warmth));
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(4)})`;
}
