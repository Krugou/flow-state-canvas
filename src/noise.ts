export type Noise = (x: number, y: number) => number;

/** Small, fast seeded random generator (mulberry32). */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Seeded 2D gradient noise, roughly in -1..1. */
export function createNoise(seed: number): Noise {
  const next = random(seed);
  const gx = new Float32Array(256);
  const gy = new Float32Array(256);
  const perm = new Uint8Array(512);
  for (let i = 0; i < 256; i++) {
    const angle = next() * Math.PI * 2;
    gx[i] = Math.cos(angle);
    gy[i] = Math.sin(angle);
    perm[i] = i;
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    const swap = perm[i]!;
    perm[i] = perm[j]!;
    perm[j] = swap;
  }
  perm.copyWithin(256, 0, 256);

  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const corner = (cx: number, cy: number) => {
      const g = perm[perm[(xi + cx) & 255]! + ((yi + cy) & 255)]!;
      return gx[g]! * (fx - cx) + gy[g]! * (fy - cy);
    };
    const u = fade(fx);
    const a = corner(0, 0);
    const b = corner(0, 1);
    const top = a + u * (corner(1, 0) - a);
    const bottom = b + u * (corner(1, 1) - b);
    return 1.5 * (top + fade(fy) * (bottom - top));
  };
}
