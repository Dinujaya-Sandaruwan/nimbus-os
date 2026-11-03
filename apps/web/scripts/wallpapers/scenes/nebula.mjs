// Nebula: an emission nebula, integrated through a real 3D volume of gas and dust.
//
// Hot young stars ionise the gas around them. Doubly ionised oxygen (teal) glows
// only close to them, hydrogen (red) further out, and cold dust in front absorbs
// the light in sharp lanes, the way Hubble's narrowband images show it. The stars
// behind the cloud are dimmed by what the ray has passed through.

import { kelvinTint, mix, smoothstep } from '../core/color.mjs';
import { fbm2, fbm3, hash2, random, ridged3 } from '../core/noise.mjs';
import { clarity } from '../core/post.mjs';
import { flareStar, splatStars } from '../core/stars.mjs';

const STEPS = 34;
// Hot stars: image position in widths, depth, and luminosity.
const HOT_STARS = [
  { x: 0.36, y: 0.11, z: 0.05, l: 1.0, t: 26000 },
  { x: 0.41, y: 0.05, z: -0.1, l: 0.38, t: 15000 },
  { x: 0.3, y: 0.17, z: 0.12, l: 0.22, t: 9000 },
];

/**
 * Columns of cold gas standing in front of the nebula with their heads turned to the main
 * star, whose light eats them back: dim and red inside, with a thin bright skin facing it.
 */
const PILLAR_STAR = HOT_STARS[0];
const COLUMNS = [
  { bx: 0.12, by: 0.37, tx: 0.214, ty: 0.118, w: 0.024, seed: 1.3 },
  { bx: 0.2, by: 0.37, tx: 0.262, ty: 0.222, w: 0.0135, seed: 4.7 },
  { bx: 0.01, by: 0.37, tx: 0.07, ty: 0.205, w: 0.016, seed: 7.9 },
  { bx: 0.13, by: 0.3, tx: 0.165, ty: 0.196, w: 0.0085, seed: 2.6 },
  { bx: 0.19, by: 0.3, tx: 0.222, ty: 0.178, w: 0.006, seed: 9.2 },
  { bx: 0.05, by: 0.31, tx: 0.11, ty: 0.232, w: 0.0065, seed: 5.5 },
];

/** Signed distance to the nearest column: negative inside, thickening from head to base. */
function columnDistance(x, y) {
  let k = 0;
  let best = 1;
  for (const c of COLUMNS) {
    const ax = c.tx - c.bx;
    const ay = c.ty - c.by;
    const u = Math.min(1, Math.max(0, ((x - c.bx) * ax + (y - c.by) * ay) / (ax * ax + ay * ay)));
    const lump = 0.72 + 0.9 * Math.max(-0.3, fbm2(u * 5.5 + c.seed, c.seed * 2.1, 3));
    const d = Math.hypot(x - c.bx - ax * u, y - c.by - ay * u) - c.w * (1.7 - 1.0 * u ** 0.8) * lump;
    // A soft union, so columns grow out of one another instead of crossing.
    const h = Math.max(0, 0.016 - Math.abs(d - best)) / 0.016;
    best = Math.min(d, best) - h * h * 0.004;
    k++;
  }
  return k ? best : 1;
}

function pillarField(x, y) {
  // Warped at several scales, so the outlines bulge, knot and never read as drawn capsules.
  const wx = x + 0.034 * fbm2(x * 7 + 2.2, y * 7 + 9.1, 3) + 0.007 * fbm2(x * 29 + 1.2, y * 29 + 7.1, 3);
  const wy = y + 0.034 * fbm2(x * 7 + 6.3, y * 7 + 3.7, 3) + 0.007 * fbm2(x * 29 + 5.3, y * 29 + 2.7, 3);
  return columnDistance(wx, wy) + 0.0028 * fbm2(x * 62 + 1.3, y * 62 + 4.8, 5, 0.55);
}

function pillars(x, y) {
  if (x < -0.12 || y < 0.03) return null;
  const d = pillarField(x, y);
  if (d > 0.06) return null;
  // The surface normal, to find which side of each column faces the star.
  const e = 0.0016;
  const gx = pillarField(x + e, y) - d;
  const gy = pillarField(x, y + e) - d;
  const glen = Math.hypot(gx, gy) || 1;
  const sx = PILLAR_STAR.x - x;
  const sy = PILLAR_STAR.y - y;
  const slen = Math.hypot(sx, sy) || 1;
  const facing = smoothstep(-0.1, 0.8, (gx * sx + gy * sy) / (glen * slen));
  // Thin at its edge and dissolving into the gas towards the foot, never a cut-out.
  const body = smoothstep(0.006, -0.024, d) * (1 - 0.6 * smoothstep(0.17, 0.3, y));
  const mottle = Math.min(1.2, Math.max(0.45, 0.8 + 0.7 * fbm2(x * 17 + 8.8, y * 17 + 2.6, 5, 0.52)));
  // The lit skin comes and goes: only knots and ridges catch the light.
  const breakup = smoothstep(-0.22, 0.32, fbm2(x * 74 + 3.4, y * 74 + 6.1, 4, 0.6));
  const near = 1 / (1 + (slen / 0.2) ** 2);
  return {
    tau: 1.3 * body * mottle,
    rim: Math.exp(-((d / 0.0048) ** 2)) * facing * near * (0.15 + 0.85 * breakup),
    flow: d > 0 ? Math.exp(-d / 0.014) * facing * near : body * Math.exp(d / 0.016) * facing * near,
    fog: body * (0.35 + 0.65 * Math.exp(d / 0.03)) * mottle,
  };
}

/** Where the gas is: one long wall curving round the hot stars, and a faint veil beyond it. */
function massAt(x, y, z) {
  const dx = x - 0.66;
  const dy = y - 0.36;
  const r = Math.sqrt(dx * dx + dy * dy + z * z * 0.8);
  const wall = Math.exp(-(((r - 0.46) / 0.17) ** 2));
  const veil = 0.74 * Math.exp(-(((x + 0.06) / 0.64) ** 2) - (((y - 0.05) / 0.3) ** 2) - z * z * 5);
  return wall * 1.25 + veil;
}

export const nebula = {
  name: 'Nebula',
  tone: 'dark',
  nearLossless: true,
  ss: 1,
  film: { exposure: 1.0, glare: 0.08, vignette: 0.12, grain: 0.3, saturation: 1.08 },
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
        let Tr = 1;
        let Tb = 1;
        let r = 0;
        let g = 0;
        let b = 0;
        // Jittered start hides the slices without dithering noise you could see.
        const jitter = hash2(col, row);
        for (let i = 0; i < STEPS; i++) {
          if (Tr < 0.01) break;
          const z = zFront + (i + jitter) * ds;
          const mass = massAt(x, y, z);
          if (mass < 0.02) continue;
          // Domain-warped fractal gas with sharp filaments. Structure is stretched along
          // the line of sight, so integrating through the cloud keeps it crisp.
          const zs = z * 0.018;
          const qx = fbm3(x * 2.3 + 13.4, y * 2.3 + 6.2, zs * 2.3 + 5.2, 5);
          const qy = fbm3(x * 2.3 + 4.9, y * 2.3 + 11.8, zs * 2.3 + 1.4, 5);
          const wx = x + 0.125 * qx + 0.018 * fbm3(x * 17, y * 17, zs * 17 + 3.3, 5, 0.6);
          const wy = y + 0.125 * qy + 0.018 * fbm3(x * 17 + 7.7, y * 17, zs * 17 + 1.1, 5, 0.6);
          const cloud = 0.5 + 1.15 * fbm3(wx * 3.6 + 1.1, wy * 3.6 + 4.2, zs * 3.6 + 2.2, 10, 0.6);
          const fil = ridged3(wx * 6.4 + 7.1, wy * 6.4 + 3.3, zs * 6.4 + 8.8, 9, 0.64);
          const gas = Math.max(0, mass * (cloud * 1.15 + fil * fil * 0.95) - 0.42);
          if (gas <= 0) continue;

          // Cold dust is a separate, sharper field that hugs the gas.
          const d0 = fbm3(wx * 7 + 13.1, wy * 7 + 2.4, zs * 7 + 9.9, 10, 0.64);
          const lane = d0 + 0.16 * fil;
          const dust = smoothstep(0.08, 0.25, lane) * Math.min(1, mass * 1.6);
          // Where starlight eats into a dust cloud the surface glows: a thin bright skin.
          const front = smoothstep(0.0, 0.07, lane) * (1 - smoothstep(0.07, 0.17, lane));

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
          const eHa = (density + 2.6 * front * gas * fall) * ha * (1 - 0.93 * oiii) * (1 - 0.86 * hollow) * (0.3 + 0.7 * fall);
          const eO = density * (oiii * 1.2 + hollow * 0.58);
          // Dust near a star scatters its blue light.
          const scatter = dust * gas * Math.min(1, ion * 0.03) * 0.34;
          // The warm glow of sulphur and nitrogen in the outer gas, and a dim red fog in the dust itself.
          const glowDust = dust * gas * (0.09 + 0.16 * fall);
          const dr = eHa * 1.2 + eO * 0.02 + scatter * 0.14 + glowDust;
          const dg = eHa * (0.1 + 0.3 * fall) + eO * 0.56 + scatter * 0.34 + glowDust * 0.42;
          const db = eHa * 0.1 + eO * 0.74 + scatter * 0.95 + glowDust * 0.2;
          r += Tr * dr * ds;
          g += T * dg * ds;
          b += Tb * db * ds;
          // Dust reddens what it dims: blue light dies first, so teal behind it turns to rust, not grey.
          const veilTau = gas * 1.6 * ds;
          const dustTau = dust * gas * 3.6 * ds;
          Tr *= Math.exp(-(veilTau + dustTau * 0.8));
          T *= Math.exp(-(veilTau + dustTau));
          Tb *= Math.exp(-(veilTau + dustTau * 1.2));
        }
        const idx = (row * W + col) * 4;
        const gain = 1.2;
        const pillar = pillars(x, y);
        if (pillar) {
          // Translucent, reddening what lies behind: never a black cut-out.
          const fade = Math.exp(-pillar.tau);
          r = r * fade ** 0.62 + 0.05 * pillar.fog + 0.28 * pillar.rim + 0.08 * pillar.flow;
          g = g * fade + 0.011 * pillar.fog + 0.18 * pillar.rim + 0.04 * pillar.flow;
          b = b * fade ** 1.3 + 0.009 * pillar.fog + 0.17 * pillar.rim + 0.04 * pillar.flow;
          Tr *= fade ** 0.62;
          T *= fade;
          Tb *= fade ** 1.3;
        }
        // A faint interstellar glow keeps the sky from being pure black.
        const n = 0.5 + 0.5 * fbm3(x * 1.4 + 2.2, y * 1.4 + 5.1, 0.3, 5);
        // Faint hydrogen haze reaches across the rest of the frame, so nothing simply ends.
        const haze = smoothstep(-0.28, 0.42, fbm3(x * 3.1 + 7.3, y * 3.1 + 1.7, 0.6, 7, 0.58)) ** 2 * (0.3 + 0.7 * smoothstep(-0.55, 0.15, x));
        r += 0.024 * haze;
        g += 0.0062 * haze;
        b += 0.0155 * haze;
        fb[idx] = r * gain + Tr * mix(0.0032, 0.0085, n);
        fb[idx + 1] = g * gain + T * mix(0.0034, 0.0058, n);
        fb[idx + 2] = b * gain + Tb * mix(0.0066, 0.0125, n);
        // Stars behind the cloud are dimmed by what the ray passed through.
        fb[idx + 3] = T;
      }
    }

    function stars() {
      // Light from the young stars themselves, spreading through the cavity they have cleared.
      for (let row = 0; row < H; row++) {
        const y = ((row + 0.5) / H - 0.5) * aspect;
        for (let col = 0; col < W; col++) {
          const x = (col + 0.5) / W - 0.5;
          let glow = 0;
          for (const st of HOT_STARS) {
            const q = (x - st.x) ** 2 + (y - st.y) ** 2;
            glow += st.l * (0.06 / (1 + q / 0.0009) + 0.028 * Math.exp(-Math.sqrt(q) / 0.1));
          }
          const k = (row * W + col) * 4;
          fb[k] += glow * 0.42;
          fb[k + 1] += glow * 0.82;
          fb[k + 2] += glow;
        }
      }
      // The field behind the cloud, thinned by whatever gas each star shines through.
      splatStars(fb, W, H, {
        seed: 1701,
        count: 1100000,
        flux: 125,
        magnitudeRange: [2.2, 11],
      });
      // Young stars in and in front of the gas: a loose thickening, densest near the hot ones.
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) fb[(y * W + x) * 4 + 3] = 1;
      }
      splatStars(fb, W, H, {
        seed: 7702,
        count: 190000,
        flux: 80,
        magnitudeRange: [1.6, 10.5],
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
          flux: (0.05 + 0.9 * m ** 6) * (0.25 + 0.75 * smoothstep(0.2, 0.6, fx)),
          tint: kelvinTint(3600 + 9000 * warm * warm),
          spikes: 0.005,
        });
      }
      // The young cluster the nebula is lit by, a knot of bright blue-white stars.
      const gauss = () => Math.sqrt(-2 * Math.log(1 - pick())) * Math.cos(6.2831853 * pick());
      for (let i = 0; i < 90; i++) {
        const home = HOT_STARS[Math.floor(pick() * pick() * HOT_STARS.length)];
        const spread = 0.012 + 0.05 * pick() ** 2;
        const hue = pick();
        flareStar(fb, W, H, {
          x: (home.x + gauss() * spread + 0.5) * W,
          y: ((home.y + gauss() * spread) / aspect + 0.5) * H,
          flux: 0.014 + 0.42 * pick() ** 5,
          tint: kelvinTint(hue < 0.14 ? 5200 : 13000 + 16000 * hue),
          spikes: 0.004,
        });
      }
      for (const st of HOT_STARS) {
        flareStar(fb, W, H, {
          x: (st.x + 0.5) * W,
          y: (st.y / aspect + 0.5) * H,
          flux: 1.15 * st.l * st.l,
          tint: kelvinTint(st.t),
          spikes: 0.01,
        });
      }
    }

    /** A one pixel tent over the frame, so per-pixel ray jitter isn't sharpened or stored as detail. */
    function settle() {
      const copy = new Float32Array(W * H * 3);
      for (let c = 0; c < 3; c++) {
        for (let i = 0; i < W * H; i++) copy[i * 3 + c] = fb[i * 4 + c];
      }
      for (let y = 0; y < H; y++) {
        const ya = Math.max(0, y - 1) * W;
        const yb = Math.min(H - 1, y + 1) * W;
        for (let x = 0; x < W; x++) {
          const xa = Math.max(0, x - 1);
          const xb = Math.min(W - 1, x + 1);
          const row = y * W;
          for (let c = 0; c < 3; c++) {
            const at = (r, q) => copy[(r + q) * 3 + c];
            fb[(row + x) * 4 + c] =
              (4 * at(row, x) + 2 * (at(row, xa) + at(row, xb) + at(ya, x) + at(yb, x)) + at(ya, xa) + at(ya, xb) + at(yb, xa) + at(yb, xb)) / 16;
          }
        }
      }
    }

    /** Pushes grey-brown mixtures toward crimson or teal, as narrowband palettes separate them. */
    function separate() {
      for (let i = 0; i < W * H; i++) {
        const k = i * 4;
        const red = fb[k];
        const g = fb[k + 1];
        const b = fb[k + 2];
        const c = (g + b) / 2;
        const sum = red + c;
        if (sum < 1e-6) continue;
        const t = (red - c) / sum;
        const pushed = Math.sign(t) * Math.abs(t) ** 0.6;
        // Where the two meet they shine pale instead of mixing to dirty brown.
        const bright = sum * (1 + 0.55 * Math.exp(-((t / 0.2) ** 2)));
        const nextRed = (bright * (1 + pushed)) / 2;
        const nextC = (bright * (1 - pushed)) / 2;
        fb[k] = nextRed;
        const scale = c > 1e-7 ? nextC / c : 1;
        fb[k + 1] = g * scale;
        fb[k + 2] = b * scale;
      }
    }

    return [
      { count: H, run: (row) => pixel(row) },
      { count: 1, run: settle },
      { count: 1, run: separate },
      { count: 1, run: () => clarity(fb, W, H, { radius: 42, amount: 0.25 }) },
      { count: 1, run: () => clarity(fb, W, H, { radius: 5, amount: 0.75 }) },
      { count: 1, run: stars },
    ];
  },
};
