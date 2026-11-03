// Seeded gradient noise, fractal sums and Worley noise.
//
// Everything is a pure function of its coordinates, so a pixel renders the same
// on any worker in any order and re-running gives identical files. Octaves are
// rotated against each other and use a lattice with a period of 4096 cells, so
// neither the grid nor any tiling shows at 4K.

const SIZE = 4096;
const MASK = SIZE - 1;

/** Deterministic pseudo random numbers (mulberry32). */
export function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = random(0x51a7e);
const P = new Uint16Array(SIZE * 2 + 2);
{
  const shuffled = Array.from({ length: SIZE }, (_, i) => i);
  for (let i = SIZE - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  for (let i = 0; i < SIZE * 2 + 2; i++) P[i] = shuffled[i & MASK];
}

const G2X = new Float64Array(256);
const G2Y = new Float64Array(256);
const G3X = new Float64Array(256);
const G3Y = new Float64Array(256);
const G3Z = new Float64Array(256);
for (let i = 0; i < 256; i++) {
  const a = rand() * Math.PI * 2;
  G2X[i] = Math.cos(a);
  G2Y[i] = Math.sin(a);
  const z = rand() * 2 - 1;
  const r = Math.sqrt(1 - z * z);
  const b = rand() * Math.PI * 2;
  G3X[i] = r * Math.cos(b);
  G3Y[i] = r * Math.sin(b);
  G3Z[i] = z;
}

/** Fast integer hash of two lattice coordinates, in [0, 1). */
export function hash2(x, y) {
  let h = Math.imul(x | 0, 0x1b873593) ^ Math.imul(y | 0, 0xcc9e2d51);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** 2D gradient noise, roughly in [-1, 1]. */
export function perlin2(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const X = xi & MASK;
  const Y = yi & MASK;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = P[X] + Y;
  const b = P[X + 1] + Y;
  const g00 = P[a] & 255;
  const g10 = P[b] & 255;
  const g01 = P[a + 1] & 255;
  const g11 = P[b + 1] & 255;
  const fx1 = fx - 1;
  const fy1 = fy - 1;
  const n00 = G2X[g00] * fx + G2Y[g00] * fy;
  const n10 = G2X[g10] * fx1 + G2Y[g10] * fy;
  const n01 = G2X[g01] * fx + G2Y[g01] * fy1;
  const n11 = G2X[g11] * fx1 + G2Y[g11] * fy1;
  const nx0 = n00 + u * (n10 - n00);
  const nx1 = n01 + u * (n11 - n01);
  return (nx0 + v * (nx1 - nx0)) * 1.41;
}

/** 3D gradient noise, roughly in [-1, 1]. */
export function perlin3(x, y, z) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fy = y - yi;
  const fz = z - zi;
  const X = xi & MASK;
  const Y = yi & MASK;
  const Z = zi & MASK;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const A = P[X] + Y;
  const B = P[X + 1] + Y;
  const AA = P[A] + Z;
  const AB = P[A + 1] + Z;
  const BA = P[B] + Z;
  const BB = P[B + 1] + Z;
  const fx1 = fx - 1;
  const fy1 = fy - 1;
  const fz1 = fz - 1;
  let g = P[AA] & 255;
  const n000 = G3X[g] * fx + G3Y[g] * fy + G3Z[g] * fz;
  g = P[BA] & 255;
  const n100 = G3X[g] * fx1 + G3Y[g] * fy + G3Z[g] * fz;
  g = P[AB] & 255;
  const n010 = G3X[g] * fx + G3Y[g] * fy1 + G3Z[g] * fz;
  g = P[BB] & 255;
  const n110 = G3X[g] * fx1 + G3Y[g] * fy1 + G3Z[g] * fz;
  g = P[AA + 1] & 255;
  const n001 = G3X[g] * fx + G3Y[g] * fy + G3Z[g] * fz1;
  g = P[BA + 1] & 255;
  const n101 = G3X[g] * fx1 + G3Y[g] * fy + G3Z[g] * fz1;
  g = P[AB + 1] & 255;
  const n011 = G3X[g] * fx + G3Y[g] * fy1 + G3Z[g] * fz1;
  g = P[BB + 1] & 255;
  const n111 = G3X[g] * fx1 + G3Y[g] * fy1 + G3Z[g] * fz1;
  const x00 = n000 + u * (n100 - n000);
  const x10 = n010 + u * (n110 - n010);
  const x01 = n001 + u * (n101 - n001);
  const x11 = n011 + u * (n111 - n011);
  const y0 = x00 + v * (x10 - x00);
  const y1 = x01 + v * (x11 - x01);
  return (y0 + w * (y1 - y0)) * 1.15;
}

// Rotation by about 36.87 degrees times a lacunarity of about 2.03.
const M2A = 1.624;
const M2B = 1.218;

/** Fractal sum of 2D noise, roughly in [-1, 1]. */
export function fbm2(x, y, octaves, gain = 0.5) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let px = x;
  let py = y;
  for (let i = 0; i < octaves; i++) {
    sum += amp * perlin2(px, py);
    norm += amp;
    amp *= gain;
    const nx = M2A * px + M2B * py + 13.7;
    py = -M2B * px + M2A * py + 7.3;
    px = nx;
  }
  return sum / norm;
}

/** Ridged multifractal in about [0, 1]: sharp creases where noise crosses zero. */
export function ridged2(x, y, octaves, gain = 0.5) {
  let sum = 0;
  let amp = 0.5;
  let weight = 1;
  let px = x;
  let py = y;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(perlin2(px, py));
    n *= n;
    sum += n * amp * weight;
    weight = Math.min(1, n * 2);
    amp *= gain;
    const nx = M2A * px + M2B * py + 13.7;
    py = -M2B * px + M2A * py + 7.3;
    px = nx;
  }
  return sum;
}

/** Fractal sum of 3D noise, roughly in [-1, 1]. */
export function fbm3(x, y, z, octaves, gain = 0.5) {
  let sum = 0;
  let amp = 1;
  let norm = 0;
  let px = x;
  let py = y;
  let pz = z;
  for (let i = 0; i < octaves; i++) {
    sum += amp * perlin3(px, py, pz);
    norm += amp;
    amp *= gain;
    // An orthogonal matrix times about 2.03 keeps the octaves off one lattice.
    const nx = 1.62 * px - 1.21 * py + 0.17 * pz + 11.1;
    const ny = 1.22 * px + 1.6 * py - 0.28 * pz + 5.7;
    pz = 0.1 * px + 0.31 * py + 2.0 * pz + 3.3;
    px = nx;
    py = ny;
  }
  return sum / norm;
}

/** Ridged 3D multifractal in about [0, 1]: filaments and sheets of gas. */
export function ridged3(x, y, z, octaves, gain = 0.5) {
  let sum = 0;
  let amp = 0.5;
  let weight = 1;
  let px = x;
  let py = y;
  let pz = z;
  for (let i = 0; i < octaves; i++) {
    let n = 1 - Math.abs(perlin3(px, py, pz));
    n *= n;
    sum += n * amp * weight;
    weight = Math.min(1, n * 2);
    amp *= gain;
    const nx = 1.62 * px - 1.21 * py + 0.17 * pz + 11.1;
    const ny = 1.22 * px + 1.6 * py - 0.28 * pz + 5.7;
    pz = 0.1 * px + 0.31 * py + 2.0 * pz + 3.3;
    px = nx;
    py = ny;
  }
  return sum;
}

// Gradient noise that also reports its derivative, for eroded-looking terrain.
let dnx = 0;
let dny = 0;

function valueGrad2(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const X = xi & MASK;
  const Y = yi & MASK;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const du = 30 * fx * fx * (fx * (fx - 2) + 1);
  const dv = 30 * fy * fy * (fy * (fy - 2) + 1);
  const a = P[X] + Y;
  const b = P[X + 1] + Y;
  const k0 = P[P[a]] / 2047.5 - 1;
  const k1 = P[P[b]] / 2047.5 - 1;
  const k2 = P[P[a + 1]] / 2047.5 - 1;
  const k3 = P[P[b + 1]] / 2047.5 - 1;
  const k4 = k0 - k1 - k2 + k3;
  dnx = du * (k1 - k0 + k4 * v);
  dny = dv * (k2 - k0 + k4 * u);
  return k0 + (k1 - k0) * u + (k2 - k0) * v + k4 * u * v;
}

/**
 * Fractal noise damped by its accumulated slope (after Inigo Quilez): detail
 * gathers on ridges and steep ground stays clean, which reads as erosion.
 */
export function erodedFbm2(x, y, octaves, gain = 0.5) {
  let sum = 0;
  let amp = 1;
  let dx = 0;
  let dy = 0;
  let px = x;
  let py = y;
  for (let i = 0; i < octaves; i++) {
    const n = valueGrad2(px, py);
    dx += dnx;
    dy += dny;
    sum += (amp * n) / (1 + dx * dx + dy * dy);
    amp *= gain;
    const nx = M2A * px + M2B * py + 13.7;
    py = -M2B * px + M2A * py + 7.3;
    px = nx;
  }
  return sum;
}

/** Distances to the two nearest Worley points, filled in by worley2. */
export const cell = { f1: 0, f2: 0, id: 0, dx: 0, dy: 0 };

/** Worley noise: results land in `cell` so the hot loop allocates nothing. */
export function worley2(x, y, jitter = 0.9) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let f1 = 1e9;
  let f2 = 1e9;
  let id = 0;
  let bx = 0;
  let by = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = xi + i;
      const cy = yi + j;
      const h1 = hash2(cx, cy);
      const h2 = hash2(cx + 57, cy - 113);
      const ox = i + 0.5 + (h1 - 0.5) * jitter - (x - xi);
      const oy = j + 0.5 + (h2 - 0.5) * jitter - (y - yi);
      const d = ox * ox + oy * oy;
      if (d < f1) {
        f2 = f1;
        f1 = d;
        id = h1;
        bx = ox;
        by = oy;
      } else if (d < f2) {
        f2 = d;
      }
    }
  }
  cell.f1 = Math.sqrt(f1);
  cell.f2 = Math.sqrt(f2);
  cell.id = id;
  cell.dx = bx;
  cell.dy = by;
}
