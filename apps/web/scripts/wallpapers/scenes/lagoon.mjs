// Lagoon: tropical sand shoals straight down from a survey flight.
//
// The sea floor is the picture. Tidal flow combs pale sand into banks and cuts
// branching channels through them, and the shelf drops away to open ocean. Water
// takes the red out first and then the green with depth (Beer-Lambert), so every
// colour from milky aqua to cobalt comes from one depth map rather than a palette.

import { mix, smoothstep } from '../core/color.mjs';
import { fbm2, perlin2 } from '../core/noise.mjs';
import { createSky, direction } from '../core/sky.mjs';

// Frame size on the ground in metres.
const SPAN = 3600;
// Attenuation per metre of clear tropical water, and what it scatters back.
const ABSORB = [0.44, 0.042, 0.024];
const SCATTER = [0.0006, 0.0088, 0.0165];
// Tidal flow crosses the shelf edge, here running from upper left to lower right.
const FX = 0.5;
const FZ = 0.866;
const SHELF = 1560;

const state = { down: 0, across: 0, lobes: 0 };

/** Water depth in metres; below zero is dry sand. Sets state to the flow coordinates. */
function depth(x, z) {
  const q1 = fbm2(x * 0.00042 + 1.4, z * 0.00042 + 6.6, 5);
  const q2 = fbm2(x * 0.00042 + 8.2, z * 0.00042 + 2.3, 5);
  const ax = x + 560 * q1;
  const az = z + 560 * q2;
  const r1 = fbm2(ax * 0.0021 + 3.1, az * 0.0021 + 7.4, 3);
  const r2 = fbm2(ax * 0.0021 + 5.7, az * 0.0021 + 1.2, 3);
  const wx = ax + 70 * r1;
  const wz = az + 70 * r2;
  const down = wx * FX + wz * FZ;
  const across = -wx * FZ + wz * FX;

  // Sand spills over the shelf edge in long tongues that fade out into deep water.
  const tongues = fbm2(across * 0.0022 + 2.6, down * 0.0009 + 8.1, 4, 0.45);
  const edge = down - SHELF + 300 * tongues;
  const ocean = smoothstep(90, -420, edge);

  // Banks drawn out along the flow, and channels branching where a noise field crosses zero.
  const banks = fbm2(across * 0.00085 + 9.2, down * 0.00042 + 3.7, 4, 0.42);
  const ch1 = fbm2(across * 0.00078 + 4.8, down * 0.00028 + 1.9, 4, 0.42);
  // The main channel widens seaward, where the tide has more water to carry.
  const flare = 0.075 + 0.075 * smoothstep(-300, 800, edge);
  const channel = 7.5 * Math.exp(-((ch1 / flare) ** 2));
  const plateau = 2 * smoothstep(-0.34, 0.3, banks) - 1;
  const shoal = 3.3 - 2.9 * plateau - 2.6 * banks + channel * smoothstep(40, 420, edge);

  // A low sand cay breaks the surface on the right, where the banks are shallowest.
  const sx = x + 190 * fbm2(x * 0.0019 + 6.3, z * 0.0019 + 2.2, 4) + 40 * fbm2(x * 0.012 + 3.1, z * 0.012 + 7.2, 4);
  const sz = z + 110 * fbm2(x * 0.0019 + 1.7, z * 0.0019 + 9.6, 4) + 40 * fbm2(x * 0.012 + 8.4, z * 0.012 + 1.6, 4);
  const bx = (sx - 2780) * 0.92 + (sz - 1650) * 0.39;
  const bz = -(sx - 2780) * 0.39 + (sz - 1650) * 0.92;
  const bar = Math.exp(-((bx / 300) ** 2) - ((bz / 66) ** 2));

  const h = shoal - 0.8;
  const floorSoft = 1.1 + 0.5 * (h + Math.sqrt(h * h + 0.5));
  state.down = down;
  state.across = across;
  state.lobes = tongues;
  return floorSoft + ocean * 38 - bar * 3.4;
}

/** A bedform's slope: a long stoss side, a short lee side, with forks in its crests. */
function bedform(x, z, p, wavelength, seedA, seedB) {
  const fork = 1 / (wavelength * 5);
  const w1 = perlin2(x * fork + seedA, z * fork + 1.3);
  const w2 = perlin2(x * fork + 8.2, z * fork + seedB);
  const q = p / wavelength + Math.atan2(w1, w2) / (2 * Math.PI);
  const f = q - Math.floor(q);
  const lee = 0.42;
  const s = f < lee ? -Math.sin((f / lee) * Math.PI) : 0.58 * Math.sin(((f - lee) / (1 - lee)) * Math.PI);
  return s;
}

export const lagoon = {
  name: 'Lagoon',
  tone: 'light',
  quality: 98,
  ss: 2,
  film: { exposure: 1.0, glare: 0.03, vignette: 0.05, grain: 0.45, saturation: 1.06 },
  createPasses({ W, H, ss, fb }) {
    const L = direction(-52, 58);
    const sky = createSky({ sun: L, intensity: 30, mie: 1.1, g: 0.78 });
    const sun = sky.transmittance(L[1], [0, 0, 0]).map((v) => v * 3.6);
    const ambient = sky.irradiance.map((v) => v / Math.PI);
    const refl = [0, 0, 0];
    sky.radiance(0.1, 0.99, 0.1, refl);
    const zenith = [refl[0], refl[1], refl[2]];
    const metres = SPAN / W;

    function shadeSample(out, x, z, foot) {
      // Small wavelets bend the view on its way down, so the bed shivers very slightly.
      const wave1 = perlin2(x * 0.31 + 2.2, z * 0.17 + 7.1);
      const wave2 = perlin2(x * 0.14 + 5.3, z * 0.43 + 1.7);
      const gust = 0.5 + 0.5 * fbm2(x * 0.0021 + 4.4, z * 0.0021 + 8.1, 4);

      const d0 = depth(x, z);
      const lean = Math.min(1.4, Math.max(0, d0)) * 0.32 * (0.4 + gust);
      const bx = x + wave1 * lean;
      const bz = z + wave2 * lean;
      const d = depth(bx, bz);
      const { down, across } = state;

      // Bed relief at the scale of a few pixels and up, lit from the low side of the sun.
      const e = 2.2;
      const gradX = (depth(bx + e, bz) - d) / e;
      const gradZ = (depth(bx, bz + e) - d) / e;
      const big = (gradX * -L[0] + gradZ * -L[2]) * 0.9;

      // Sand waves cross the flow, and only form where the current runs shallow and fast.
      const sweep = 110 * perlin2(across * 0.0034 + 3.3, down * 0.0021 + 6.1) + 26 * perlin2(across * 0.021, down * 0.013);
      const zone = 0.5 + 0.5 * fbm2(x * 0.0024 + 2.7, z * 0.0024 + 5.2, 4);
      const shallowness = Math.exp(-Math.max(0, d) * 0.1);
      const dune = bedform(x, z, down + sweep, 70, 3.7, 6.4) * smoothstep(0.42, 0.7, zone);
      const ripple = bedform(x, z, down * 0.94 + across * 0.34 + sweep * 0.8, 19, 1.7, 9.1) * smoothstep(0.3, 0.62, 1 - zone);
      // Current ripples a few metres long, the finest the frame can hold, sharp over the shallows.
      const fine = bedform(x, z, down * 0.88 + across * 0.47 + sweep * 0.6, 6.5, 5.9, 2.3) * smoothstep(-0.2, 0.25, fbm2(x * 0.0041 + 5.3, z * 0.0041 + 3.3, 3));
      const relief = (dune * 0.11 + ripple * 0.06 + fine * 0.075) * (1 - smoothstep(1, 3, foot) * 0.5) * shallowness;

      // The bed itself: pale carbonate sand, drifting tone, darker algal turf further down.
      const tone = fbm2(x * 0.0065 + 3.2, z * 0.0065 + 1.1, 7, 0.56);
      const fineTone = fbm2(x * 0.11 + 7.3, z * 0.11 + 4.6, 5, 0.6);
      const grainTone = fbm2(x * 0.47 + 2.9, z * 0.47 + 6.8, 3, 0.55);
      const sand = 0.84 + 0.2 * tone + 0.15 * fineTone + 0.1 * grainTone;
      const turf = smoothstep(4, 15, d) * (0.3 + 0.5 * (0.5 + 0.5 * tone));

      // Seagrass keeps to a couple of bank flanks and frays out at its edges.
      const meadow = fbm2(across * 0.0029 + 1.6, down * 0.0014 + 4.2, 5, 0.5);
      const place = smoothstep(0.02, 0.2, fbm2(x * 0.00062 + 6.2, z * 0.00062 + 3.4, 3));
      const tuft = fbm2(x * 0.075 + 2.1, z * 0.075 + 7.4, 6, 0.62);
      const grass = smoothstep(0.03, 0.26, meadow + 0.05 * tuft) * place * smoothstep(1.4, 3.2, d) * (0.16 + 0.2 * (0.5 + 0.5 * tuft));
      // Patch reef: irregular dark clumps with sharp edges, only in loose gardens on the mid-depth flats.
      const garden = smoothstep(-0.02, 0.3, fbm2(x * 0.0012 + 8.8, z * 0.0012 + 2.1, 5));
      const clumps = fbm2(x * 0.021 + 3.7, z * 0.021 + 1.9, 8, 0.62) + 0.5 * garden - 0.5;
      const coral = smoothstep(0.2, 0.235, clumps) * smoothstep(1.8, 3, d) * (1 - smoothstep(8, 14, d)) * (0.5 + 0.5 * smoothstep(-0.3, 0.3, tuft)) * 0.85;
      const bedR0 = mix(mix(1.0, 0.56, turf), 0.16, grass);
      const bedG0 = mix(mix(0.95, 0.6, turf), 0.2, grass);
      const bedB0 = mix(mix(0.82, 0.46, turf), 0.11, grass);
      const bedR = mix(bedR0, 0.1, coral) * sand;
      const bedG = mix(bedG0, 0.12, coral) * sand;
      const bedB = mix(bedB0, 0.09, coral) * sand;

      const lit = Math.max(0.2, 1 + relief + big);
      const path = Math.max(0.02, d);
      const down2 = L[1] * 0.75 + 0.25;
      const air = Math.max(0, d);
      for (let c = 0; c < 3; c++) {
        const a = ABSORB[c];
        const tDown = Math.exp((-a * air) / down2);
        const tUp = Math.exp(-a * path);
        const light = sun[c] * L[1] + ambient[c];
        const bed = ((c === 0 ? bedR : c === 1 ? bedG : bedB) / Math.PI) * (sun[c] * L[1] * lit + ambient[c]) * tDown * tUp;
        const inscatter = (SCATTER[c] * light * (1 - Math.exp(-(a + 0.03) * path * 2))) / (a + 0.03) * 0.35;
        out[c] = (bed + inscatter) * 0.975;
      }

      // Skylight off the surface, stronger where a gust has roughened it.
      const chop = wave1 * 0.6 + wave2 * 0.4;
      const sheen = 0.012 + 0.016 * (0.25 + gust) * (1 + 1.5 * chop);
      out[0] += zenith[0] * sheen;
      out[1] += zenith[1] * sheen;
      out[2] += zenith[2] * sheen;

      // Where the cay breaks the surface: a thin line of surf, a wet margin, then dry white sand.
      const line = d0 + 0.05 * fineTone;
      if (line < 0.3) {
        const dry = smoothstep(0.04, -0.02, line);
        const drying = smoothstep(-0.01, -0.16, line);
        const value = mix(0.92, 1.0, drying) * (0.95 + 0.08 * tone + 0.07 * fineTone + 0.04 * grainTone);
        const k = value / Math.PI;
        const foam = smoothstep(0.3, 0.1, line) * (1 - dry) * smoothstep(-0.25, 0.25, fineTone + 0.4 * grainTone);
        for (let c = 0; c < 3; c++) {
          // Wet sand holds the water's tint at the margin and dries to warm white.
          const tint = mix(c === 0 ? 0.74 : c === 1 ? 0.95 : 0.92, c === 0 ? 1.0 : c === 1 ? 0.95 : 0.84, drying);
          out[c] = mix(out[c], (0.8 / Math.PI) * (sun[c] * L[1] + ambient[c]), foam * 0.8);
          out[c] = mix(out[c], k * tint * (sun[c] * L[1] * lit + ambient[c]), dry);
        }
      }
    }

    function row(r) {
      const out = [0, 0, 0];
      const weight = 1 / (ss * ss);
      const foot = metres / ss;
      for (let col = 0; col < W; col++) {
        let R = 0;
        let G = 0;
        let B = 0;
        for (let j = 0; j < ss; j++) {
          for (let i = 0; i < ss; i++) {
            shadeSample(out, (col + (i + 0.5) / ss) * metres, (r + (j + 0.5) / ss) * metres, foot);
            R += out[0];
            G += out[1];
            B += out[2];
          }
        }
        const idx = (r * W + col) * 4;
        fb[idx] = R * weight;
        fb[idx + 1] = G * weight;
        fb[idx + 2] = B * weight;
      }
    }

    return [{ count: H, run: (r) => row(r) }];
  },
};
