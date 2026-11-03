// Ember: the last coal-red light under a cloud deck, over a black-sand shore.
//
// The sun is just under the horizon, so it lights the clouds from below and only
// the sides of each lump that face it catch fire. Clouds are real layers in
// perspective, lit by marching towards the sun through their own relief. Basalt
// stacks stand against the glow, and the wet sand mirrors all of it.

import { mix, smoothstep } from '../core/color.mjs';
import { fbm2, perlin2, ridged2 } from '../core/noise.mjs';

const SUN = { x: 0.34, z: 0.94 };
const WIND_C = Math.cos(0.5);
const WIND_S = Math.sin(0.5);

/** Billowed fractal noise whose octaves fade out before they would alias at this footprint. */
function billow(x, y, octaves, foot) {
  let total = 0;
  let norm = 0;
  let a = 1;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    // An octave too fine to show settles to its mean, so cover doesn't change with distance.
    const fade = smoothstep(0.7, 0.2, f * foot);
    const detail = fade > 0 ? 1 - 2 * Math.abs(perlin2(x * f + i * 7.3, y * f - i * 3.1)) : 0;
    total += a * (fade * detail + (1 - fade) * 0.42);
    norm += a;
    a *= 0.47;
    f *= 2.03;
  }
  return norm ? total / norm : 0;
}

/** How far the altocumulus hangs below its base at a point, in km of thickness units. */
function lumps(x, z, foot) {
  const u = x * WIND_C + z * WIND_S;
  const v = -x * WIND_S + z * WIND_C;
  const qx = fbm2(u * 0.06 + 4.1, v * 0.06 + 1.7, 4);
  const qz = fbm2(u * 0.06 + 9.3, v * 0.06 + 6.2, 4);
  const wu = u + 2.6 * qx;
  const wv = v + 2.6 * qz;
  // Long banks with clear lanes between them.
  const bank = fbm2(wu * 0.03 + 2.2, wv * 0.075 + 7.7, 5, 0.52);
  const cover = smoothstep(-0.14, 0.46, bank);
  // Lumps stretched across the wind, and billows on the lumps.
  const body = billow(wu * 0.3, wv * 0.4, 11, foot * 0.4);
  const value = cover * 1.2 - 0.74 + 0.68 * body;
  return value > 0 ? value : 0;
}

/** Ice cloud, high up: hair-fine strands combed along the wind. */
function cirrus(x, z) {
  const u = x * WIND_C - z * WIND_S;
  const v = x * WIND_S + z * WIND_C;
  const warp = fbm2(u * 0.012 + 1.2, v * 0.012 + 5.5, 3);
  const large = fbm2(u * 0.014 + warp * 0.6, v * 0.04 + 3.1, 5);
  const hair = fbm2(u * 0.03 + warp * 0.3, v * 0.5 + 2.7, 7, 0.6);
  return smoothstep(0.02, 0.42, large + 0.22 * hair) * (0.45 + 0.9 * Math.max(0, hair + 0.3));
}

/** A serrated basalt outline from its broad shape, in view-tangent units above the horizon. */
function outline(px, shape) {
  const rough = ridged2(px * 22 + 1.4, 3.3, 8, 0.58) - 0.45;
  // Columns: flat-sided steps along the top.
  const q = px * 130;
  const step = (Math.floor(q) + smoothstep(0.86, 1, q - Math.floor(q))) / 130;
  const stepped = perlin2(step * 90 + 2.2, 7.7);
  return shape + (0.02 * rough + 0.0045 * stepped) * Math.min(1, shape * 26);
}

function hump(px, center, half, height) {
  const q = (px - center) / half;
  const a = Math.abs(q);
  if (a >= 1) return 0;
  // Near-vertical sides and a broken top that tilts, like a block left standing.
  return height * (1 + 0.1 * q) * smoothstep(1, 0.6, a) ** 0.5;
}

export const ember = {
  name: 'Ember',
  tone: 'dark',
  nearLossless: true,
  ss: 2,
  film: { exposure: 0.95, glare: 0.08, vignette: 0.12, grain: 0.6, saturation: 1.0 },
  createPasses({ W, H, ss, fb }) {
    const focal = W * 0.74;
    const horizon = H * 0.68;
    const pixel = 1 / focal;
    const EYE = 0.0021;
    const BASE = 2.6;
    const HIGH = 9;

    const out = [0, 0, 0];
    const sky = [0, 0, 0];

    function clearSky(dirX, dy, dirZ) {
      const up = Math.max(0, dy);
      const toSun = Math.max(0, dirX * SUN.x + dirZ * SUN.z);
      const glow = toSun ** 7;
      const low = Math.exp(-up * 5.4);
      const band = Math.exp(-up * 20);
      const zen = smoothstep(0, 0.7, up);
      const m = glow;
      sky[0] = mix(0.05, 0.017, zen) + low * mix(0.09, 0.56, m) + band * mix(0.1, 2.5, m);
      sky[1] = mix(0.07, 0.04, zen) + low * mix(0.055, 0.17, m) + band * mix(0.05, 0.86, m);
      sky[2] = mix(0.13, 0.1, zen) + low * mix(0.07, 0.05, m) + band * mix(0.03, 0.16, m);
    }

    function shadeSky(dirX, dy, dirZ) {
      clearSky(dirX, dy, dirZ);
      let r = sky[0];
      let g = sky[1];
      let b = sky[2];
      const horizonR = r;
      const horizonG = g;
      const horizonB = b;

      // High ice catches the sun longest, in rose and gold.
      const tH = HIGH / (dy + 0.03);
      const hx = dirX * tH;
      const hz = dirZ * tH;
      const ice = cirrus(hx, hz) * smoothstep(0.015, 0.08, dy);
      if (ice > 0) {
        const along = hx * SUN.x + hz * SUN.z;
        const warm = smoothstep(-30, 90, along);
        const c = ice * 0.66;
        r = mix(r, 1.05 * mix(0.55, 1.15, warm), c);
        g = mix(g, 1.05 * mix(0.12, 0.42, warm), c);
        b = mix(b, 1.05 * mix(0.2, 0.17, warm), c);
      }

      // The altocumulus deck, seen from underneath.
      const t = BASE / (dy + 0.016);
      const x = dirX * t + 3.1;
      const z = dirZ * t;
      const foot = t * pixel * Math.sqrt(0.32 / Math.max(0.02, dy));
      const s = lumps(x, z, foot);
      if (s > 0) {
        // A surface facing the sun brightens; a lump between here and the sun blocks it.
        const e = Math.max(0.09, foot * 1.5);
        const facing = (s - lumps(x + SUN.x * e, z + SUN.z * e, foot)) / e;
        const across = (lumps(x - SUN.z * e, z + SUN.x * e, foot) - s) / e;
        let shade = 1;
        let reach = 0.14;
        for (let i = 0; i < 7; i++) {
          const blocker = lumps(x + SUN.x * reach, z + SUN.z * reach, Math.max(foot, reach * 0.14));
          // The light ray climbs slowly towards the sun, so near lumps shadow most.
          const clearance = (reach * 0.14 + 0.1 - (blocker - s) * 1.25) * 4.5;
          shade = Math.min(shade, Math.max(0, Math.min(1, clearance)));
          reach *= 2.05;
        }
        const along = x * SUN.x + z * SUN.z;
        // Light arrives crimson overhead and gold towards the sun.
        const warmth = smoothstep(-7, 26, along);
        // The light weakens with angle from the sun: only the low deck really burns.
        const power = (0.3 + 1.1 * smoothstep(-8, 26, along)) * Math.exp(-Math.max(0, along - 40) / 110) * (0.26 + 0.74 * Math.exp(-dy * 3.4));
        const lit = (0.25 + 0.75 * shade) * power * Math.max(0, 0.27 + 0.2 * facing + 0.03 * across) * (0.62 + 0.38 * Math.exp(-s * 1.6));
        const lr = lit * mix(2.2, 3.6, warmth);
        const lg = lit * mix(0.28, 1.28, warmth);
        const lb = lit * mix(0.14, 0.34, warmth);
        // Ambient under the deck: bluish slate, thin parts glow with what is behind them.
        const opacity = 1 - Math.exp(-s * 5.5);
        const ambient = 0.6 + 0.4 * Math.exp(-s * 2.2);
        const cr = 0.066 * ambient + lr;
        const cg = 0.05 * ambient + lg;
        const cb = 0.08 * ambient + lb;
        r = mix(r, cr, opacity);
        g = mix(g, cg, opacity);
        b = mix(b, cb, opacity);
      }

      // Aerial perspective swallows the far deck into the horizon band.
      const hazed = 1 - Math.exp(-t / 44);
      out[0] = mix(r, horizonR, hazed);
      out[1] = mix(g, horizonG, hazed);
      out[2] = mix(b, horizonB, hazed);
    }

    /** Height above the horizon of the near basalt: a headland and its stacks. */
    function nearRock(px) {
      // Reynisdrangar-like spires: broken towers rather than smooth domes.
      const shape = Math.max(
        hump(px, 0.668, 0.027, 0.05),
        hump(px, 0.629, 0.012, 0.024),
        hump(px, 0.726, 0.0055, 0.015),
        px > 0.76 ? (0.14 * smoothstep(0.76, 0.93, px) ** 0.75 + 0.012) * (0.85 + 0.3 * fbm2(px * 9 + 2.2, 4.1, 4, 0.55)) : 0,
      );
      return shape > 0 ? outline(px, shape) : 0;
    }
    /** A paler headland much further along the coast. */
    function farRock(px) {
      const shape =
        0.031 * Math.exp(-(((px - 0.23) / 0.052) ** 2)) +
        0.019 * Math.exp(-(((px - 0.335) / 0.05) ** 2)) +
        0.012 * Math.exp(-(((px - 0.125) / 0.04) ** 2)) -
        0.0016;
      if (shape <= 0) return 0;
      return shape + 0.007 * Math.min(1, shape * 80) * (ridged2(px * 11 + 7.2, 1.3, 6, 0.52) - 0.45);
    }

    function skySample(col, row) {
      const vx = (col - W / 2) / focal;
      const up = (horizon - row) / focal;
      const len = Math.sqrt(1 + vx * vx + up * up);
      const dx = vx / len;
      const dy = up / len;
      const dz = 1 / len;
      const px = col / W;
      const near = nearRock(px);
      const far = farRock(px);
      shadeSky(dx, dy, dz);
      if (far > 0 && up < far) {
        const k = Math.exp(-(up / 0.0065));
        const fold = 0.72 + 0.56 * fbm2(px * 60 + 4.2, up * 150 + 1.1, 5, 0.55);
        out[0] = mix(0.06 * fold, 0.34, k);
        out[1] = mix(0.03 * fold, 0.13, k);
        out[2] = mix(0.047 * fold, 0.075, k);
      }
      if (near > 0 && up < near) {
        // Spray and distance lift the rock's foot; the side facing the sun takes a little colour.
        const seam = 0.5 + 0.5 * perlin2(px * 620, up * 80);
        const ledge = 0.5 + 0.5 * perlin2(px * 90 + 3.1, up * 300 + 1.7);
        const rim = smoothstep(0.012, 0, near - up);
        const v = 0.55 + 0.45 * seam * ledge;
        const mist = Math.exp(-(up / 0.0032));
        out[0] = mix(0.015 * v + 0.012 * rim, 0.2, mist);
        out[1] = mix(0.012 * v + 0.0035 * rim, 0.08, mist);
        out[2] = mix(0.02 * v + 0.0024 * rim, 0.06, mist);
      }
    }

    function skyRow(row) {
      const weight = 1 / (ss * ss);
      const top = Math.ceil(horizon);
      if (row >= top) return;
      for (let col = 0; col < W; col++) {
        let R = 0;
        let G = 0;
        let B = 0;
        for (let j = 0; j < ss; j++) {
          for (let i = 0; i < ss; i++) {
            skySample(col + (i + 0.5) / ss, row + (j + 0.5) / ss);
            R += out[0];
            G += out[1];
            B += out[2];
          }
        }
        const idx = (row * W + col) * 4;
        fb[idx] = R * weight;
        fb[idx + 1] = G * weight;
        fb[idx + 2] = B * weight;
      }
    }

    function mirror(col, row, target) {
      const y = Math.max(0.5, Math.min(horizon - 1.5, row)) - 0.5;
      const x = Math.max(0, Math.min(W - 1.001, col - 0.5));
      const y0 = Math.floor(y);
      const x0 = Math.floor(x);
      const ty = y - y0;
      const tx = x - x0;
      for (let c = 0; c < 3; c++) {
        const a = fb[(y0 * W + x0) * 4 + c];
        const b = fb[(y0 * W + x0 + 1) * 4 + c];
        const d = fb[((y0 + 1) * W + x0) * 4 + c];
        const e = fb[((y0 + 1) * W + x0 + 1) * 4 + c];
        target[c] = mix(mix(a, b, tx), mix(d, e, tx), ty);
      }
    }

    const reflected = [0, 0, 0];

    /** One sample of the shore: reflection off water and wet sand, by where it lands on the plane. */
    function groundSample(col, row) {
      const vx = (col - W / 2) / focal;
      const down = (row - horizon) / focal;
      const z = EYE / Math.max(down, 1e-5);
      const x = vx * z;

      // Where the last wave reached, in km of ground, wandering along the beach.
      const shore = 0.0165 + 0.0035 * fbm2(x * 12 + 2.1, 3.3, 4) + 0.0016 * fbm2(x * 70 + 4.4, 6.6, 4);
      const past = z - shore;
      const water = smoothstep(-0.00035, 0.00035, past);

      // Waves in the sea and rills in the draining sand tilt the mirror.
      let tiltY = 0;
      let tiltX = 0;
      if (water > 0) {
        // Waves smaller than a pixel in depth can't tilt the mirror row by row: they fade out
        // into the long vertical smear of the glitter path below.
        const zFoot = (z * z * pixel) / EYE;
        const fine = smoothstep(0.42, 0.1, 1200 * zFoot);
        const broad = smoothstep(0.42, 0.1, 320 * zFoot);
        const n = fbm2(x * 240 + 1.1, z * 1200 + 4.2, 4, 0.5) * 0.5 * fine + fbm2(x * 60 + 7.3, z * 320 + 2.2, 4, 0.5) * 0.5 * broad;
        const n2 = fbm2(x * 60 + 5.5, z * 320 + 9.1, 3, 0.5) * broad;
        const fadeWave = smoothstep(0, 0.008, past);
        tiltY += n * (0.012 + 0.03 * smoothstep(0, 0.8, down)) * (0.25 + 0.75 * fadeWave);
        tiltX += n2 * 0.0025 * (0.25 + 0.75 * fadeWave);
      }
      const sandSeed = 1 - water;
      let rough = 0;
      let film = 1;
      if (sandSeed > 0) {
        // Drainage: thin braided rills running back down the beach to the sea.
        const flowU = x * 2200 + 3.1 * fbm2(x * 240 + 2.2, z * 240 + 1.3, 4);
        const flowV = z * 620;
        const rill = ridged2(flowU, flowV, 6, 0.56);
        const ripple = fbm2(x * 3400 + 1.4, z * 7600 + 3.9, 5, 0.55);
        const patches = fbm2(x * 340 + 8.2, z * 220 + 2.6, 6, 0.55);
        film = smoothstep(-0.4, 0.1, patches + 0.2 + (past + 0.002) * 80);
        rough = (1 - film) * 0.012;
        tiltY += sandSeed * (ripple * (0.004 + 0.02 * (1 - film)) + (rill - 0.5) * 0.006 * (1 - film * 0.75));
        tiltX += sandSeed * ripple * 0.012;
      }

      const srcRow = horizon - (row - horizon) - (tiltY - rough * perlin2(x * 900, z * 900)) * focal;
      const srcCol = col + tiltX * focal;
      // Many small facets see the sky above and below the mirror point, more so at a graze.
      const smear = (0.0045 + 0.018 * Math.exp(-down * 7)) * focal * water + 0.0012 * focal;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumW = 0;
      for (let k = -4; k <= 4; k++) {
        const w = 5 - Math.abs(k);
        // Each facet leans its own way, so an edge in the mirror frays instead of stepping.
        const lean = perlin2(x * 170 + k * 3.7, z * 1500 + k * 1.3) * water * focal * (0.0016 + 0.009 * Math.exp(-down * 9));
        mirror(srcCol + lean, srcRow + (k / 4) * smear, reflected);
        sumR += reflected[0] * w;
        sumG += reflected[1] * w;
        sumB += reflected[2] * w;
        sumW += w;
      }
      reflected[0] = sumR / sumW;
      reflected[1] = sumG / sumW;
      reflected[2] = sumB / sumW;

      const f0 = 0.022;
      const cosI = Math.min(1, down * 2.2 + 0.08);
      const fresnel = f0 + (1 - f0) * (1 - cosI) ** 5;
      const wetK = mix(mix(0.16, 1, film), 1, water);
      const R = Math.min(1, fresnel * 1.35 + 0.2) * wetK;

      // Black basalt sand under the film, lit only by the glowing sky.
      const speck = 0.75 + 0.5 * perlin2(x * 12000, z * 21000) * smoothstep(0.0009, 0.0002, z * pixel);
      const toGlow = Math.max(0, 1 - Math.abs(vx - 0.33) * 1.2);
      const sandR = (0.03 + 0.03 * toGlow) * speck;
      const sandG = (0.02 + 0.01 * toGlow) * speck;
      const sandB = (0.024 + 0.006 * toGlow) * speck;

      out[0] = reflected[0] * R + sandR * (1 - R);
      out[1] = reflected[1] * R + sandG * (1 - R);
      out[2] = reflected[2] * R + sandB * (1 - R);

      // Spent foam: a lacy line at the edge and a couple of slow breakers out on the sea.
      const edge = Math.exp(-((past / 0.00028) ** 2));
      const lace = smoothstep(-0.05, 0.3, fbm2(x * 1800 + 2.2, z * 5200 + 7.1, 5, 0.6));
      const lines =
        Math.exp(-(((z - 0.042 - 0.012 * fbm2(x * 7 + 1.2, 5.1, 3)) / (0.0012 + 0.0002 * z * 100)) ** 2)) +
        0.8 * Math.exp(-(((z - 0.092 - 0.03 * fbm2(x * 3.6 + 8.2, 2.1, 3)) / 0.0032) ** 2));
      const foamN = smoothstep(0.02, 0.32, fbm2(x * 800 + 3.1, z * 2100 + 1.3, 5, 0.58) + 0.35 * fbm2(x * 45 + 7.1, 2.2, 3));
      const foam = Math.min(1, edge * lace * 0.8 + lines * foamN * 0.9);
      if (foam > 0) {
        const g = 0.2 + 0.8 * toGlow;
        out[0] = mix(out[0], 0.5 * g + 0.05, foam * 0.72);
        out[1] = mix(out[1], 0.2 * g + 0.04, foam * 0.72);
        out[2] = mix(out[2], 0.11 * g + 0.055, foam * 0.72);
      }
    }

    function groundRow(row) {
      const weight = 1 / (ss * ss);
      if (row < Math.ceil(horizon) - 1) return;
      for (let col = 0; col < W; col++) {
        let R = 0;
        let G = 0;
        let B = 0;
        for (let j = 0; j < ss; j++) {
          for (let i = 0; i < ss; i++) {
            const y = row + (j + 0.5) / ss;
            if (y > horizon) {
              groundSample(col + (i + 0.5) / ss, y);
            } else {
              skySample(col + (i + 0.5) / ss, y);
            }
            R += out[0];
            G += out[1];
            B += out[2];
          }
        }
        const idx = (row * W + col) * 4;
        fb[idx] = R * weight;
        fb[idx + 1] = G * weight;
        fb[idx + 2] = B * weight;
      }
    }

    return [
      { count: H, run: (r) => skyRow(r) },
      { count: H, run: (r) => groundRow(r) },
    ];
  },
};
