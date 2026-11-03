// Aurora: curtains of light over a still lake, snow-covered mountains and spruce.
//
// The aurora is modelled where it really is: thin folded sheets at 100-300 km of
// altitude over a curved earth, projected into the image element by element. Its
// rays follow the field lines, so they converge in perspective by themselves. The
// lake mirrors what is above it through a per-pixel wave model.

import { hexToLinear, mix, smoothstep } from '../core/color.mjs';
import { erodedFbm2, fbm2, hash2, perlin2, ridged2 } from '../core/noise.mjs';
import { direction } from '../core/sky.mjs';
import { splatStars } from '../core/stars.mjs';
import { renderTerrainColumn } from '../core/terrain.mjs';

const EARTH = 6371;
const CAMERA_HEIGHT = 2.6;

/** A 1D function sampled once so each ray step is only a lookup. */
function table1D(from, to, step, fn) {
  const n = Math.ceil((to - from) / step) + 2;
  const values = new Float32Array(n);
  for (let i = 0; i < n; i++) values[i] = fn(from + i * step);
  return (x) => {
    const f = (x - from) / step;
    const i = Math.floor(f);
    if (i < 0) return values[0];
    if (i >= n - 1) return values[n - 1];
    return values[i] + (values[i + 1] - values[i]) * (f - i);
  };
}

/** A small gaussian blur along each row, which is the direction rays can be sampled too thinly. */
function softenHorizontally(buffer, W, H, sigma) {
  const radius = Math.ceil(sigma * 3);
  const kernel = [];
  let sum = 0;
  for (let i = -radius; i <= radius; i++) {
    const k = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel.push(k);
    sum += k;
  }
  const line = new Float32Array(W);
  for (let y = 0; y < H; y++) {
    const row = y * W;
    for (let x = 0; x < W; x++) {
      let v = 0;
      for (let i = -radius; i <= radius; i++) {
        v += buffer[row + Math.min(W - 1, Math.max(0, x + i))] * kernel[i + radius];
      }
      line[x] = v / sum;
    }
    buffer.set(line, row);
  }
}

/**
 * One auroral arc: a long curve on the ground that a sheet of light stands on.
 * It advances along a line and folds back on itself like a hanging curtain, which
 * is what makes the bright overlaps where the sheet runs along the line of sight.
 */
function makeArc({ seed, from, to, fold, period, wander, brightness, base }) {
  const s = seed * 17.3;
  const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
  const ux = (to[0] - from[0]) / length;
  const uz = (to[1] - from[1]) / length;
  const drift = table1D(0, length, 2, (t) => wander * fbm2(t * 0.0021 + s, s * 0.37, 3));
  const swing = table1D(0, length, 2, (t) => 0.42 + 0.95 * (0.5 + 0.5 * fbm2(t * 0.0026 + s + 4.1, s * 0.61, 2)));
  const turn = table1D(0, length, 2, (t) => (t / period + 0.5 * fbm2(t * 0.0034 + s + 8.3, s * 0.13, 2)) * Math.PI * 2);
  const wobble = table1D(0, length, 0.25, (t) => 18 * fbm2(t * 0.019 + s, s + 3.1, 3, 0.5) + 2.4 * fbm2(t * 0.11 + s, s + 7.7, 3));
  const shift = table1D(0, length, 0.25, (t) => 18 * fbm2(t * 0.017 + s + 2.7, s + 5.9, 3, 0.5));
  /** Where the sheet stands at a distance along the arc, written to out as [x, z]. */
  function at(t, out) {
    const phase = turn(t);
    const amp = fold * swing(t);
    const across = drift(t) + amp * Math.sin(phase) + wobble(t);
    const along = t + 0.72 * amp * Math.cos(phase) + shift(t);
    out[0] = from[0] + ux * along - uz * across;
    out[1] = from[1] + uz * along + ux * across;
  }
  // Brightness along the sheet: bunched rays in some stretches, a smooth glow in others.
  const SPAN = 9000;
  const rays = table1D(0, SPAN, 0.05, (a) => {
    const contrast = smoothstep(-0.25, 0.3, fbm2(a * 0.0085 + s, s * 1.7, 2));
    // A warped coordinate, so rays bunch and spread instead of falling on noise's even lattice.
    const q = a + 16 * fbm2(a * 0.021 + s + 6.6, s * 0.43, 3) + 4 * fbm2(a * 0.13 + s + 1.4, s * 0.77, 2);
    const b = 0.5 + 0.5 * perlin2(q * 0.083 + s, s * 2.1);
    const c = 0.5 + 0.5 * perlin2(q * 0.27 + s, s * 3.3);
    // The finest rays come and go in patches.
    const patch = smoothstep(-0.05, 0.3, fbm2(a * 0.031 + s + 3.9, s * 1.3, 2));
    const d = 0.5 + 0.5 * perlin2(q * 0.79 + s, s * 4.7);
    return 1 + contrast * (b * b * b * 2.1 + c * c * c * 1.5 * (0.35 + 0.65 * patch) + d * d * 0.42 * patch - 0.62);
  });
  const reach = table1D(0, SPAN, 0.5, (a) => {
    const b = 0.5 + 0.5 * fbm2(a * 0.014 + s + 2.2, s * 0.9, 3);
    // Neighbouring rays stop at different heights, so they never read as a row of equal bars.
    const c = 0.5 + 0.5 * perlin2(a * 0.21 + s + 9.4, s * 1.9);
    return (20 + 74 * b * b) * (0.55 + 0.95 * c);
  });
  const strength = table1D(0, SPAN, 0.5, (a) => {
    const n = 0.5 + 0.5 * fbm2(a * 0.0036 + s + 4.4, s * 0.21, 3);
    return 0.32 + 0.68 * smoothstep(0.24, 0.68, n);
  });
  const lower = table1D(0, SPAN, 0.2, (a) =>
    base + 7 * perlin2(a * 0.011 + s, s + 2.4) + 2 * perlin2(a * 0.06 + s, s + 5.4) + 0.6 * perlin2(a * 0.3 + s, s + 7.4),
  );
  const waveA = table1D(0, SPAN, 0.2, (a) => 6.3 * fbm2(a * 0.012 + s, s + 9.1, 2));
  const waveB = table1D(0, SPAN, 0.2, (a) => 6.3 * fbm2(a * 0.031 + s, s + 1.9, 2));
  return { length, at, rays, reach, strength, lower, waveA, waveB, brightness };
}

function mountains(x, z) {
  if (z < 2200) return 0;
  const edge = smoothstep(2200, 9000, z);
  const px = x * 0.000115 + 1.3;
  const pz = z * 0.000115 + 4.1;
  const warpX = fbm2(px * 2.1 + 9.1, pz * 2.1 + 3.1, 3) * 0.08;
  const warpZ = fbm2(px * 2.1 + 2.2, pz * 2.1 + 7.7, 3) * 0.08;
  const ridges = ridged2(px + warpX, pz + warpZ, 11, 0.52);
  const body = 0.5 + 0.5 * erodedFbm2(px * 3.2 + 3.3, pz * 3.2 + 8.8, 9, 0.5);
  const massif = 0.45 + 0.55 * perlin2(x * 0.00005 + 3.7, 0.6);
  return edge * edge * massif * (2500 * ridges * ridges + 620 * body) - (1 - edge) * 2;
}

export const aurora = {
  name: 'Aurora',
  tone: 'dark',
  nearLossless: true,
  ss: 2,
  film: { exposure: 1.0, glare: 0.075, vignette: 0.16, grain: 0.8 },
  createPasses({ W, H, ss, fb }) {
    const focal = W * 0.62;
    const horizon = Math.round(H * 0.71);
    const camera = { x: 0, y: CAMERA_HEIGHT, z: 0, yaw: 0 };
    const pixel = 1 / focal;

    // Rays follow the field lines, which lean away towards the magnetic zenith above the frame.
    const LEAN_X = -0.03;
    const LEAN_Z = 0.42;

    const moon = direction(-118, 21);
    const moonLight = hexToLinear('#b8caff').map((c) => c * 0.42);
    const glowColor = [0.05, 0.24, 0.13];
    const skyUp = [0.04, 0.066, 0.12];

    const GREEN = [0.1, 1.0, 0.42];
    const RED = [0.86, 0.06, 0.26];
    const PINK = [1.0, 0.16, 0.42];

    /**
     * Walks each arc and pours its light into a buffer along the field line at every
     * step, each element weighted by the solid angle it covers. Folds, perspective and
     * the glare where a sheet is seen edge on all follow from that.
     */
    function curtains() {
      const arcs = [
        makeArc({ seed: 3, from: [-1500, 1120], to: [1060, 470], fold: 74, period: 210, wander: 150, brightness: 1.5, base: 100 }),
        makeArc({ seed: 8, from: [-1700, 1050], to: [2000, 1000], fold: 90, period: 340, wander: 140, brightness: 0.4, base: 108 }),
      ];
      const R = new Float32Array(W * horizon);
      const G = new Float32Array(W * horizon);
      const B = new Float32Array(W * horizon);
      const THICK = 2.6;
      const step = 0.012 * (3840 / W);
      const pos = [0, 0];
      const add = (buf, i, v) => {
        buf[i] += v;
      };
      for (const arc of arcs) {
        let arcLen = 0;
        pos[0] = 0;
        arc.at(0, pos);
        let px = pos[0];
        let pz = pos[1];
        let n = 0;
        for (let t = step; t < arc.length; t += step) {
          n++;
          arc.at(t, pos);
          const seg = Math.hypot(pos[0] - px, pos[1] - pz);
          const nx = (pos[1] - pz) / (seg || 1);
          const nz = -(pos[0] - px) / (seg || 1);
          px = pos[0];
          pz = pos[1];
          arcLen += seg;
          const a = arcLen;
          // The sheet's thickness, from a low-discrepancy sequence so it stays free of speckle.
          const u1 = (n * 0.6180339887) % 1;
          const u2 = (n * 0.7548776662) % 1;
          const off = (u1 + u2 - 1) * THICK * 2;
          const X0 = px + nx * off;
          const Z0 = pz + nz * off;
          if (Z0 < 40) continue;
          const lean = (Z0 + LEAN_Z * 150) * 0.806 * 1.35;
          if (Math.abs(X0) > lean + 260) continue;
          const st = arc.strength(a) * arc.brightness;
          const lowerAlt = arc.lower(a);
          const reach = arc.reach(a);
          const wA = arc.waveA(a);
          const wB = arc.waveB(a);
          const dist0 = Math.hypot(X0, Z0);
          const dAlt = Math.max(0.1, (1.2 * dist0) / focal);
          const top = Math.min(lowerAlt + 260, 330);
          for (let alt = lowerAlt - 44 + dAlt * u1; alt < top; alt += dAlt) {
            // Rays are never ruled lines: the sheet ripples a little on its way up.
            const up = alt - 100;
            const sway = 1.1 * Math.sin(alt * 0.026 + wA) + 0.3 * Math.sin(alt * 0.071 + wB);
            const X = X0 + LEAN_X * up + nz * sway * -1;
            const Z = Z0 + LEAN_Z * up + nx * sway;
            if (Z < 30) continue;
            const s2 = X * X + Z * Z;
            const s = Math.sqrt(s2);
            const tanE = (alt - s2 / (2 * EARTH)) / s;
            const vx = X / Z;
            const row = horizon - tanE * Math.sqrt(1 + vx * vx) * focal - 0.5;
            if (row < 0) break;
            const col = W / 2 + vx * focal - 0.5;
            if (row >= horizon - 1 || col < 0 || col >= W - 1) continue;
            const v = alt - lowerAlt;
            // A ray drifts along the sheet as it climbs, and blurs into the glow above.
            const rayV = mix(arc.rays(a + 0.05 * Math.max(0, v) * sway), 1, smoothstep(10, 150, v) * 0.55);
            const rise = smoothstep(-2.2, 1.6, v) + 0.05 * Math.exp(Math.min(0, v) / 9);
            const fall = Math.exp(-Math.max(0, v - 3) / reach);
            // The lower border is the brightest part of a real curtain: a thin folded ribbon.
            const hem = 1.5 * Math.exp(-Math.max(0, v) / 2.6);
            const green = (fall + hem) * smoothstep(320, 215, alt);
            const red = Math.exp(-(((alt - 232) / 56) ** 2)) * (0.04 + 0.07 * rayV * rayV);
            const pink = Math.exp(-Math.max(0, v) / 2.0) * 0.14;
            const dist2 = s2 + alt * alt;
            const e = (rise * rayV * st * seg * dAlt * focal * focal) / dist2;
            const er = e * (GREEN[0] * green + RED[0] * red + PINK[0] * pink);
            const eg = e * (GREEN[1] * green + RED[1] * red + PINK[1] * pink);
            const eb = e * (GREEN[2] * green + RED[2] * red + PINK[2] * pink);
            const c0 = Math.floor(col);
            const r0 = Math.floor(row);
            const tx = col - c0;
            const ty = row - r0;
            const i = r0 * W + c0;
            const w00 = (1 - tx) * (1 - ty);
            const w10 = tx * (1 - ty);
            const w01 = (1 - tx) * ty;
            const w11 = tx * ty;
            add(R, i, er * w00);
            add(G, i, eg * w00);
            add(B, i, eb * w00);
            add(R, i + 1, er * w10);
            add(G, i + 1, eg * w10);
            add(B, i + 1, eb * w10);
            add(R, i + W, er * w01);
            add(G, i + W, eg * w01);
            add(B, i + W, eb * w01);
            add(R, i + W + 1, er * w11);
            add(G, i + W + 1, eg * w11);
            add(B, i + W + 1, eb * w11);
          }
        }
      }
      // Air and a long exposure soften every ray a little.
      const sigma = 1.6 * (W / 3840);
      for (const buffer of [R, G, B]) softenHorizontally(buffer, W, horizon, sigma);
      const gain = 0.34;
      for (let i = 0; i < W * horizon; i++) {
        const k = i * 4;
        const cover = fb[k + 3];
        if (cover <= 0) continue;
        fb[k] += R[i] * gain * cover;
        fb[k + 1] += G[i] * gain * cover;
        fb[k + 2] += B[i] * gain * cover;
      }
    }

    function background(out, dx, dy) {
      const up = Math.max(0, dy);
      // A dark sky with faint airglow, brighter along the horizon.
      const air = Math.exp(-up * 7);
      const air2 = Math.exp(-up * 26);
      out[0] = 0.0042 + 0.012 * air + 0.012 * air2;
      out[1] = 0.0085 + 0.024 * air + 0.034 * air2;
      out[2] = 0.0185 + 0.04 * air + 0.03 * air2;
    }

    function shade(out, t, x, y, z) {
      if (y < 0.5) {
        // The lake: filled in by the reflection pass.
        out[0] = 0;
        out[1] = 0;
        out[2] = 0;
        return;
      }
      const foot = Math.max(1.5, t * pixel);
      const e = foot * 3.2;
      const gx = (mountains(x + e, z) - mountains(x - e, z)) / (2 * e);
      const gz = (mountains(x, z + e) - mountains(x, z - e)) / (2 * e);
      const inv = 1 / Math.sqrt(1 + gx * gx + gz * gz);
      const nx = -gx * inv;
      const ny = inv;
      const nz = -gz * inv;
      const steep = 1 - ny;
      // Snow sticks above the tree line and on anything not too steep.
      const altitude = y + 240 * fbm2(x * 0.0012 + 4.4, z * 0.0012 + 2.2, 4);
      const rockN = fbm2(x * 0.004, z * 0.004 + 3.3, 5);
      const snow = smoothstep(420, 780, altitude) * (1 - smoothstep(0.2 + 0.1 * rockN, 0.52 + 0.1 * rockN, steep));
      const forest = (1 - smoothstep(330, 700, altitude)) * smoothstep(0.1, 0.5, 0.5 + 0.6 * rockN);
      let albedo = mix(0.1, 0.8, snow);
      albedo = mix(albedo, 0.06, forest);
      const moonDiffuse = Math.max(0, nx * moon[0] + ny * moon[1] + nz * moon[2]);
      const aOcc = 0.6 + 0.4 * ny;
      const wash = 0.65 + 0.35 * (-nz * 0.8 + 0.2);
      out[0] = albedo * (moonLight[0] * moonDiffuse + aOcc * skyUp[0] * 1.2 + glowColor[0] * 0.34 * wash);
      out[1] = albedo * (moonLight[1] * moonDiffuse + aOcc * skyUp[1] * 1.2 + glowColor[1] * 0.34 * wash);
      out[2] = albedo * (moonLight[2] * moonDiffuse + aOcc * skyUp[2] * 1.2 + glowColor[2] * 0.34 * wash);
      const density = t * 0.00006;
      const tR = Math.exp(-density * 0.7);
      const tG = Math.exp(-density * 0.95);
      const tB = Math.exp(-density * 1.3);
      out[0] = out[0] * tR + 0.012 * (1 - tR);
      out[1] = out[1] * tG + 0.024 * (1 - tG);
      out[2] = out[2] * tB + 0.042 * (1 - tB);
    }

    // The tree line: spruce silhouettes in depth layers, drawn per sample.
    const treeLayers = [
      { spacing: 4, height: 18, seed: 3, tint: [0.0062, 0.0125, 0.0165], bank: 15, density: 0.98 },
      { spacing: 7, height: 34, seed: 11, tint: [0.0034, 0.0072, 0.0092], bank: 14, density: 0.95 },
      { spacing: 23, height: 74, seed: 23, tint: [0.0019, 0.0036, 0.0048], bank: 10, density: 0.42 },
    ];

    /** How much forest stands at this stretch of shore: it frames the sides. */
    function forestAt(u, layer) {
      const reach = [0.0, 0.08, 0.31][layer];
      const open = smoothstep(reach, reach + 0.12, Math.abs(u + 0.07));
      return open * (0.72 + 0.28 * perlin2(u * 9.3 + layer * 3, layer * 1.7));
    }

    /** Inside test for one spruce at (px, above) in reference pixels. */
    function insideTree(px, above, layer, cfg) {
      const cell = Math.floor(px / cfg.spacing);
      for (let c = cell - 4; c <= cell + 4; c++) {
        const h1 = hash2(c, cfg.seed);
        const h2 = hash2(c + 91, cfg.seed * 3);
        const h3 = hash2(c + 37, cfg.seed * 5);
        if (h3 > cfg.density) continue;
        const cx = (c + h1) * cfg.spacing;
        const fill = forestAt(cx / 3840 - 0.5, layer);
        if (fill <= 0.05) continue;
        const stand = 0.62 + 0.76 * (0.5 + 0.5 * fbm2(cx * 0.0029 + layer * 5.1, cfg.seed * 0.7, 3));
        const treeH = cfg.height * stand * (0.34 + 1.05 * h2 * h2) * (0.5 + 0.5 * fill);
        if (above > treeH) continue;
        const f = above / treeH;
        const whorls = 9 + 8 * h2;
        const saw = f * whorls + h1 * 7;
        const w = saw - Math.floor(saw);
        // Each whorl of branches juts out and droops around a dense crown.
        const spread = (0.56 + 0.44 * (1 - w) ** 1.4) * (1 - f) ** 0.8;
        const ragged = 0.55 + 0.9 * hash2(Math.floor(saw), c + 5);
        const half = treeH * (0.1 + 0.07 * h3) * spread * ragged + 0.5;
        if (Math.abs(px - cx) < half) return true;
      }
      return false;
    }

    function treesRow(col) {
      const scale = W / 3840;
      const n = 3;
      const minRow = Math.max(0, Math.floor(horizon - 260 * scale));
      for (let row = minRow; row < horizon; row++) {
        const idx = (row * W + col) * 4;
        let r = fb[idx];
        let g = fb[idx + 1];
        let b = fb[idx + 2];
        for (let layer = 0; layer < treeLayers.length; layer++) {
          const cfg = treeLayers[layer];
          let hit = 0;
          for (let j = 0; j < n; j++) {
            for (let i = 0; i < n; i++) {
              const px = (col + (i + 0.5) / n) / scale;
              const above = (horizon - (row + (j + 0.5) / n)) / scale;
              const bank = cfg.bank * (0.5 + 0.5 * perlin2(px * 0.004 + layer * 3, layer * 1.3));
              if (above < bank || insideTree(px, above - bank, layer, cfg)) hit++;
            }
          }
          if (hit) {
            const c = hit / (n * n);
            const lit = 1 + 0.5 * perlin2(col * 0.08 / scale, row * 0.16 / scale);
            r = mix(r, cfg.tint[0] * lit, c);
            g = mix(g, cfg.tint[1] * lit, c);
            b = mix(b, cfg.tint[2] * lit, c);
          }
        }
        // A strip of snow along the shore, broken by rocks, between the trees and the water.
        const above0 = (horizon - (row + 0.5)) / scale;
        const px0 = (col + 0.5) / scale;
        const strip = 3.5 + 7 * perlin2(px0 * 0.003 + 3.1, 1.4) + 3 * perlin2(px0 * 0.05, 2.8) + 1.2 * perlin2(px0 * 0.3, 5.1);
        if (above0 < strip) {
          const rock = smoothstep(0.14, 0.3, fbm2(px0 * 0.045 + 1.2, above0 * 0.16 + 5.5, 5, 0.6));
          const glow = 0.8 + 0.5 * perlin2(px0 * 0.012 + 7.7, above0 * 0.1);
          const k = Math.min(1, (strip - above0) * 1.1 * scale + 0.25);
          r = mix(r, mix(0.013, 0.0035, rock) * glow, k);
          g = mix(g, mix(0.026, 0.006, rock) * glow, k);
          b = mix(b, mix(0.036, 0.0075, rock) * glow, k);
        }
        fb[idx] = r;
        fb[idx + 1] = g;
        fb[idx + 2] = b;
      }
    }

    function sampleFb(x, y, c) {
      const fx = Math.min(W - 1.001, Math.max(0, x - 0.5));
      const fy = Math.min(horizon - 1.001, Math.max(0, y - 0.5));
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      const tx = fx - x0;
      const ty = fy - y0;
      const a = fb[(y0 * W + x0) * 4 + c];
      const b = fb[(y0 * W + x0 + 1) * 4 + c];
      const d = fb[((y0 + 1) * W + x0) * 4 + c];
      const e = fb[((y0 + 1) * W + x0 + 1) * 4 + c];
      return a + (b - a) * tx + (d - a + (a - b + e - d) * tx) * ty;
    }

    /** One row of lake: a mirror broken by small wind ripples. */
    function lakeRow(index) {
      const row = horizon + index;
      const below = row + 0.5 - horizon;
      const distance = (CAMERA_HEIGHT * focal) / below;
      const slope = below / focal;
      const cosT = slope / Math.sqrt(1 + slope * slope);
      const fresnel = Math.min(0.72, (0.02 + 0.98 * (1 - cosT) ** 5) * 1.3);
      const scaleLake = W / 3840;
      const samples = 15;
      for (let col = 0; col < W; col++) {
        let r = 0;
        let g = 0;
        let b = 0;
        const wx = ((col + 0.5 - W / 2) / focal) * distance;
        // Cat's paws: wind-roughened patches scatter the reflection and dull it.
        const paw = smoothstep(-0.12, 0.3, fbm2(wx * 0.012 + 3.3, distance * 0.05 + 8.1, 4));
        for (let k = 0; k < samples; k++) {
          const nudge = (k + 0.5) / samples - 0.5;
          // World-space ripples: compressed in depth by perspective, as on real water.
          const n1 = fbm2(wx * 0.45 + 2.2, distance * (2.2 + nudge * 0.2) + 1.1, 4);
          const n2 = perlin2(wx * 0.06 + 7.1, distance * 0.28 + 3.3);
          const tilt = (n1 * 0.62 + n2 * 0.38) * (0.028 + 0.03 * paw);
          const sideways = n2 * 0.006 + nudge * 0.012 * paw + n1 * 0.008;
          const spread = nudge * (scaleLake * (26 + Math.min(260, below * 0.5 / scaleLake)) + scaleLake * 150 * paw);
          const ry = horizon - below + tilt * focal * 0.55 + spread;
          const rx = col + 0.5 + sideways * focal * 0.2;
          r += sampleFb(rx, ry, 0);
          g += sampleFb(rx, ry, 1);
          b += sampleFb(rx, ry, 2);
        }
        const idx = (row * W + col) * 4;
        const mirror = fresnel * (1 - 0.34 * paw);
        fb[idx] = (r / samples) * mirror + 0.0014 * (1 - mirror);
        fb[idx + 1] = (g / samples) * mirror + 0.0024 * (1 - mirror);
        fb[idx + 2] = (b / samples) * mirror + 0.0034 * (1 - mirror);
      }
    }

    const cfg = {
      W,
      H,
      ss,
      focal,
      horizon,
      camera,
      height: mountains,
      slope: 2.2,
      tNear: 8,
      tFar: 60000,
      shade,
      background,
    };
    return [
      { count: W, run: (col) => renderTerrainColumn(col, cfg, fb) },
      { count: 1, run: curtains },
      { count: W, run: (col) => treesRow(col) },
      { count: H - horizon, run: (i) => lakeRow(i) },
      // Stars go in last: ripples scatter their reflections into nothing a lens would record.
      {
        count: 1,
        run: () =>
          splatStars(fb, W, H, {
            seed: 4242,
            count: 420000,
            flux: 30,
            dim: (px, py) => {
              const up = (horizon - py) / focal;
              return up <= 0 ? 0 : smoothstep(0.03, 0.14, up);
            },
          }),
      },
    ];
  },
};
