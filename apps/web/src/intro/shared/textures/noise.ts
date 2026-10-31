/** Small seeded PRNG (mulberry32) so every generated texture is repeatable. */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

/**
 * Tileable fractal value noise in [0, 1], `size` x `size`. `cellsX`/`cellsY`
 * set the base lattice, so stretched noise (wood grain) is one call.
 */
export function fbm(
  size: number,
  options: { cellsX: number; cellsY?: number; octaves?: number; gain?: number; seed?: number },
): Float32Array {
  const { cellsX, octaves = 4, gain = 0.5, seed = 1 } = options;
  const cellsY = options.cellsY ?? cellsX;
  const rng = createRng(seed);
  const out = new Float32Array(size * size);
  let amplitude = 1;
  let total = 0;

  for (let octave = 0; octave < octaves; octave++) {
    const cx = cellsX << octave;
    const cy = cellsY << octave;
    const lattice = new Float32Array(cx * cy);
    for (let i = 0; i < lattice.length; i++) lattice[i] = rng();

    for (let y = 0; y < size; y++) {
      const fy = (y / size) * cy;
      const y0 = Math.floor(fy);
      const ty = smooth(fy - y0);
      const row0 = (y0 % cy) * cx;
      const row1 = ((y0 + 1) % cy) * cx;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * cx;
        const x0 = Math.floor(fx);
        const tx = smooth(fx - x0);
        const x1 = (x0 + 1) % cx;
        const a = lattice[row0 + x0] ?? 0;
        const b = lattice[row0 + x1] ?? 0;
        const c = lattice[row1 + x0] ?? 0;
        const d = lattice[row1 + x1] ?? 0;
        const top = a + (b - a) * tx;
        const bottom = c + (d - c) * tx;
        const index = y * size + x;
        out[index] = (out[index] ?? 0) + (top + (bottom - top) * ty) * amplitude;
      }
    }
    total += amplitude;
    amplitude *= gain;
  }

  for (let i = 0; i < out.length; i++) out[i] = (out[i] ?? 0) / total;
  return out;
}
