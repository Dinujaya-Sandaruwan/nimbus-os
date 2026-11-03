// Nebula: an emission nebula, integrated through a real 3D volume of gas and dust.
//
// Hot young stars ionise the gas around them. Doubly ionised oxygen (teal) glows
// only close to them, hydrogen (red) further out, and cold dust in front absorbs
// the light in sharp lanes, the way Hubble's narrowband images show it. The stars
// behind the cloud are dimmed by what the ray has passed through.

import { kelvinTint, mix, smoothstep } from '../core/color.mjs';
import { fbm3, hash2, random, ridged3 } from '../core/noise.mjs';
import { flareStar, splatStars } from '../core/stars.mjs';

const STEPS = 34;
// Hot stars: image position in widths, depth, and luminosity.
const HOT_STARS = [
  { x: 0.36, y: 0.11, z: 0.05, l: 1.0, t: 26000 },
  { x: 0.41, y: 0.05, z: -0.1, l: 0.38, t: 15000 },
  { x: 0.3, y: 0.17, z: 0.12, l: 0.22, t: 9000 },
];

/** Where the gas is: one long wall curving round the hot stars, and a faint veil beyond it. */
function massAt(x, y, z) {
  const dx = x - 0.66;
  const dy = y - 0.36;
  const r = Math.sqrt(dx * dx + dy * dy + z * z * 0.8);
  const wall = Math.exp(-(((r - 0.46) / 0.17) ** 2));
  const veil = 0.74 * Math.exp(-(((x + 0.06) / 0.5) ** 2) - (((y - 0.05) / 0.3) ** 2) - z * z * 5);
  return wall * 1.25 + veil;
}

export const nebula = {
  name: 'Nebula',
  tone: 'dark',
  nearLossless: true,
  ss: 1,
  film: { exposure: 1.0, glare: 0.08, vignette: 0.12, grain: 0.55, saturation: 1.22 },
  createPasses({ W, H, fb }) {
    const aspect = H / W;
    const zFront = -0.5;
    const zBack = 0.5;
    const ds = (zBack - zFront) / STEPS;

    function pixel(row) {
      for (let col = 0; col < W; col++) {
        const x = (col + 0.5) / W - 0.5;
        const y = ((row + 0.5) / H - 0.5) * aspect;
        let T = 1;
        let r = 0;
        let g = 0;
        let b = 0;
        // Jittered start hides the slices without dithering noise you could see.
        const jitter = hash2(col, row);
        for (let i = 0; i < STEPS; i++) {
          if (T < 0.01) break;
          const z = zFront + (i + jitter) * ds;
          const mass = massAt(x, y, z);
          if (mass < 0.02) continue;
          // Domain-warped fractal gas with sharp filaments. Structure is stretched along
          // the line of sight, so integrating through the cloud keeps it crisp.
          const zs = z * 0.018;
          const qx = fbm3(x * 2.3 + 13.4, y * 2.3 + 6.2, zs * 2.3 + 5.2, 5);
          const qy = fbm3(x * 2.3 + 4.9, y * 2.3 + 11.8, zs * 2.3 + 1.4, 5);
          const wx = x + 0.17 * qx + 0.018 * fbm3(x * 17, y * 17, zs * 17 + 3.3, 5, 0.6);
          const wy = y + 0.17 * qy + 0.018 * fbm3(x * 17 + 7.7, y * 17, zs * 17 + 1.1, 5, 0.6);
          const cloud = 0.5 + 1.15 * fbm3(wx * 3.6 + 1.1, wy * 3.6 + 4.2, zs * 3.6 + 2.2, 10, 0.6);
          const fil = ridged3(wx * 6.4 + 7.1, wy * 6.4 + 3.3, zs * 6.4 + 8.8, 9, 0.64);
          const gas = Math.max(0, mass * (cloud * 1.15 + fil * fil * 0.95) - 0.42);
          if (gas <= 0) continue;

          // Cold dust is a separate, sharper field that hugs the gas.
          const d0 = fbm3(wx * 7 + 13.1, wy * 7 + 2.4, zs * 7 + 9.9, 10, 0.64);
          const dust = smoothstep(0.08, 0.3, d0 + 0.1 * fil) * Math.min(1, mass * 1.6);

          // Ionising radiation from the hot stars, softened by a little extinction.
          let ion = 0;
          let nearest = 1e3;
          for (const st of HOT_STARS) {
            const dx = x - st.x;
            const dy = y - st.y;
            const dz = z - st.z;
            const d2 = dx * dx + dy * dy + dz * dz;
            ion += st.l / (0.012 + d2 * 3.2);
            if (d2 / st.l < nearest) nearest = d2 / st.l;
          }
          const oiii = Math.exp(-nearest / 0.022);
          // Hydrogen is ionised right through near the stars, so the hollow around them holds none.
          let across2 = 1e3;
          for (const st of HOT_STARS) {
            const q = ((x - st.x) ** 2 + (y - st.y) ** 2) / st.l;
            if (q < across2) across2 = q;
          }
          const hollow = Math.exp(-across2 / 0.018);
          const ha = 0.3 + 0.7 * Math.min(1, ion * 0.05);
          const fall = Math.min(1, ion * 0.05);
          const density = gas * gas;
          // H-alpha, with a pink H-beta share, and OIII teal in the inner zone.
          const eHa = density * ha * (1 - 0.93 * oiii) * (1 - 0.86 * hollow) * (0.3 + 0.7 * fall);
          const eO = density * (oiii * 1.2 + hollow * 0.42);
          // Dust near a star scatters its blue light.
          const scatter = dust * gas * Math.min(1, ion * 0.03) * 0.34;
          // The warm glow of sulphur and nitrogen in the outer gas, and a dim red fog in the dust itself.
          const glowDust = dust * gas * 0.045;
          const dr = eHa * 1.2 + eO * 0.02 + scatter * 0.14 + glowDust;
          const dg = eHa * (0.1 + 0.2 * fall) + eO * 0.56 + scatter * 0.34 + glowDust * 0.22;
          const db = eHa * 0.13 + eO * 0.74 + scatter * 0.95 + glowDust * 0.2;
          r += T * dr * ds;
          g += T * dg * ds;
          b += T * db * ds;
          T *= Math.exp(-(gas * 1.6 + dust * gas * 7.5) * ds);
        }
        const idx = (row * W + col) * 4;
        const gain = 1.75;
        // A faint interstellar glow keeps the sky from being pure black.
        const n = 0.5 + 0.5 * fbm3(x * 1.4 + 2.2, y * 1.4 + 5.1, 0.3, 5);
        fb[idx] = r * gain + T * mix(0.0032, 0.0085, n);
        fb[idx + 1] = g * gain + T * mix(0.0034, 0.0058, n);
        fb[idx + 2] = b * gain + T * mix(0.0066, 0.0125, n);
        // Stars behind the cloud are dimmed by what the ray passed through.
        fb[idx + 3] = T;
      }
    }

    function stars() {
      // The field behind the cloud, thinned by whatever gas each star shines through.
      splatStars(fb, W, H, {
        seed: 1701,
        count: 1500000,
        flux: 85,
        magnitudeRange: [2.2, 11],
      });
      // Young stars in and in front of the gas: a loose thickening, densest near the hot ones.
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) fb[(y * W + x) * 4 + 3] = 1;
      }
      splatStars(fb, W, H, {
        seed: 7702,
        count: 150000,
        flux: 50,
        magnitudeRange: [3, 10.5],
        density: (u, v) => {
          let near = 0;
          for (const st of HOT_STARS) {
            const dx = u - st.x;
            const dy = v - st.y;
            near += st.l * Math.exp(-(dx * dx + dy * dy) / 0.0065);
          }
          return Math.min(1, near);
        },
      });
      // A few field stars in front of the cloud, the brightest points in any real frame.
      const pick = random(9127);
      for (let i = 0; i < 26; i++) {
        const fx = pick();
        const fy = pick();
        const m = pick();
        const warm = pick();
        flareStar(fb, W, H, {
          x: fx * W,
          y: fy * H,
          flux: 0.05 + 0.9 * m ** 4,
          tint: kelvinTint(3600 + 9000 * warm * warm),
          spikes: 0.005,
        });
      }
      for (const st of HOT_STARS) {
        flareStar(fb, W, H, {
          x: (st.x + 0.5) * W,
          y: (st.y / aspect + 0.5) * H,
          flux: 0.55 * st.l * st.l,
          tint: kelvinTint(st.t),
          spikes: 0.01,
        });
      }
    }

    return [
      { count: H, run: (row) => pixel(row) },
      { count: 1, run: stars },
    ];
  },
};
