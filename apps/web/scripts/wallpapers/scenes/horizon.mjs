// Horizon: forested ridges receding into dawn mist, seen through a long lens.
//
// A real terrain with rows of ridges and tree-covered flanks. Valley fog follows
// height and glows towards the low sun, so each ridge separates from the one
// behind it the way layered mountains do in the first light.

import { fbm2, perlin2, ridged2, worley2, cell } from '../core/noise.mjs';
import { mix, smoothstep } from '../core/color.mjs';
import { direction } from '../core/sky.mjs';
import { renderTerrainColumn } from '../core/terrain.mjs';

const RIDGE = 5400;

function baseHeight(x, z) {
  const warp = 2600 * fbm2(x * 0.00011 + 2.3, z * 0.00011 + 7.1, 3);
  const w = z + warp;
  const crest = 0.5 + 0.5 * Math.cos((w / RIDGE) * Math.PI * 2 + 1.1);
  const row = crest ** 1.4;
  const size = 0.6 + 0.4 * fbm2(x * 0.00019 + 8.8, Math.floor(w / RIDGE + 0.3) * 3.3, 3);
  const far = smoothstep(26000, 120000, z) * (0.6 + 1.05 * fbm2(x * 0.000062 + 1.7, 3.3, 5, 0.42));
  const spurs = ridged2(x * 0.00036 + 1.9, z * 0.00036 + 4.4, 4, 0.42);
  const roll = fbm2(x * 0.0022 + 3.3, z * 0.0022 + 9.4, 3, 0.4);
  return 180 + row * 720 * size + spurs * spurs * 400 + roll * 52 + far * 2300;
}

/** Terrain with its tree canopy, as detailed as the distance can show. */
function height(x, z, t = 0) {
  let h = baseHeight(x, z);
  if (t < 16000) {
    const fade = 1 - smoothstep(8000, 16000, t);
    h += fade * (9 * perlin2(x * 0.024 + 1.2, z * 0.024 + 3.7) + 6 * perlin2(x * 0.06, z * 0.06));
    if (t < 6500) {
      worley2(x * 0.09, z * 0.09);
      const crown = 1 - Math.min(1, cell.f1 * 1.45);
      h += (1 - smoothstep(4500, 6500, t)) * (crown * crown * 9 + 5 * cell.id);
    }
  }
  return h;
}

export const horizon = {
  name: 'Horizon',
  tone: 'light',
  nearLossless: true,
  ss: 2,
  film: { exposure: 1.02, glare: 0.05, vignette: 0.06, grain: 0.5, saturation: 1.12 },
  createPasses({ W, H, ss, fb }) {
    const focal = W * 1.5;
    const horizonRow = H * 0.6;
    const camera = { x: 1400, y: 1420, z: -1600, yaw: 0 };
    const pixel = 1 / focal;
    // The sun has just cleared the far range, out of frame to the right: it rakes the slopes.
    const L = direction(29, 6.5);
    const sunC = [3.0, 1.75, 0.85];
    const ambient = [0.24, 0.33, 0.62];
    const hazeCol = [0, 0, 0];
    const FOG_H = 300;
    const FOG_D = 0.000072;
    const fogAtEye = Math.exp(-(camera.y - 500) / FOG_H);
    // First light: colour by elevation, as graded from dawn photographs.
    const STOPS = [
      [0, 1.02, 0.7, 0.5],
      [0.07, 0.9, 0.7, 0.6],
      [0.17, 0.6, 0.62, 0.7],
      [0.3, 0.36, 0.5, 0.76],
      [0.42, 0.2, 0.36, 0.7],
    ];
    function gradient(y, out) {
      let i = 0;
      while (i < STOPS.length - 2 && y > STOPS[i + 1][0]) i++;
      const a = STOPS[i];
      const b = STOPS[i + 1];
      const t = smoothstep(a[0], b[0], y);
      out[0] = mix(a[1], b[1], t);
      out[1] = mix(a[2], b[2], t);
      out[2] = mix(a[3], b[3], t);
    }

    function phase(mu) {
      const g = 0.72;
      return (1 - g * g) / (4 * Math.PI * (1 + g * g - 2 * g * mu) ** 1.5);
    }

    function background(out, dx, dy, dz) {
      gradient(Math.max(0, dy), out);
      const mu = dx * L[0] + dy * L[1] + dz * L[2];
      // The sun low in thick air: a soft apricot ball and a wide glow around it.
      const angle = Math.acos(Math.min(1, mu));
      const disc = smoothstep(0.0076, 0.0034, angle) * 1.25;
      const halo = 0.72 * Math.exp(-angle * 46) + 0.34 * Math.exp(-angle * 12) + 0.62 * Math.exp(-angle * 3.8);
      out[0] += disc * 1.0 + halo * 1.0;
      out[1] += disc * 0.8 + halo * 0.68;
      out[2] += disc * 0.58 + halo * 0.3;
      // High thin cloud on a plane, long streaks that gather towards the horizon.
      const elev = Math.max(0.006, dy);
      const k = 1 / (elev + 0.024);
      const cx = dx * k * 0.22;
      const cz = dz * k * 0.22;
      const warp = fbm2(cx * 0.34 + 3.1, cz * 0.2 + 8.7, 4);
      const large = fbm2((cx + warp * 0.3) * 0.42 + 2.2, (cz + warp * 0.4) * 0.15 + 6.6, 6, 0.52);
      // Ice cloud is fibrous: long hair-fine strands combed the same way, wisping off at the ends.
      const hair = fbm2((cx + warp * 0.3) * 0.62 + 5.3, (cz + warp * 0.4) * 5 + 1.2, 8, 0.62);
      const fine = fbm2((cx + warp * 0.3) * 3.1 + 7.4, (cz + warp * 0.4) * 1.1 + 4.2, 7, 0.6);
      const cover = smoothstep(0.03, 0.5, large + 0.3 * fine + 0.22 * hair) * smoothstep(0.022, 0.1, dy) * (0.72 + 0.7 * hair);
      if (cover > 0) {
        const lit = 0.75 + 1.05 * Math.max(0, mu) ** 18;
        const c = Math.min(1, cover * 0.26);
        out[0] = mix(out[0], 1.22 * lit, c);
        out[1] = mix(out[1], 0.82 * lit, c);
        out[2] = mix(out[2], 0.74 * lit, c);
      }
    }

    function shade(out, t, x, y, z, dx, dy, dz) {
      const foot = Math.max(0.6, t * pixel);
      const e = Math.max(foot * 3, 16);
      let gx = (height(x + e, z, t) - height(x - e, z, t)) / (2 * e);
      let gz = (height(x, z + e, t) - height(x, z - e, t)) / (2 * e);
      // A hit on the brink can average in the hidden far side: shade the near side instead.
      if (-gx * dx + dy - gz * dz > 0) {
        const bx = x - dx * e * 3;
        const bz = z - dz * e * 3;
        gx = (height(bx + e, bz, t) - height(bx - e, bz, t)) / (2 * e);
        gz = (height(bx, bz + e, t) - height(bx, bz - e, t)) / (2 * e);
      }
      const inv = 1 / Math.sqrt(1 + gx * gx + gz * gz);
      const nx = -gx * inv;
      const ny = inv;
      const nz = -gz * inv;
      const ndl = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
      // The far side of a ridge from a low sun: a soft horizon shadow.
      const ahead = height(x + L[0] * 900, z + L[2] * 900, 1e5) - y;
      const shadow = 1 - smoothstep(-40, 70, ahead);
      // Conifers with paler broadleaf drifts and a slow hue change across a slope.
      const drift = 0.5 + 0.5 * fbm2(x * 0.0009 + 4.4, z * 0.0009 + 1.1, 5);
      const patch = 0.5 + 0.5 * perlin2(x * 0.011 + 1.4, z * 0.011 + 8.2);
      // Canopy: individual crowns close up, thinning into a slow mottle with distance.
      const crowns = fbm2(x * 0.09 + 2.2, z * 0.09 + 6.1, 4, 0.6);
      const tree = (0.55 + 0.9 * cell.id * smoothstep(9000, 3000, t)) * (1 + 0.55 * crowns * smoothstep(9000, 2500, t));
      const aR = mix(0.03, 0.058, drift) * tree;
      const aG = mix(0.05, 0.078, patch * 0.5 + drift * 0.3) * tree;
      const aB = mix(0.066, 0.07, drift) * tree;
      const sky0 = 0.42 + 0.58 * ny;
      out[0] = aR * (sunC[0] * ndl * shadow + ambient[0] * sky0);
      out[1] = aG * (sunC[1] * ndl * shadow + ambient[1] * sky0);
      out[2] = aB * (sunC[2] * ndl * shadow + ambient[2] * sky0);

      // Height fog, integrated analytically along the ray.
      const ky = dy / FOG_H;
      const b = Math.abs(ky) < 1e-7 ? t : (1 - Math.exp(-ky * t)) / ky;
      const mist = 0.82 + 0.75 * fbm2(x * 0.00045 + 1.4, z * 0.00045 + 9.2, 6, 0.58);
      const optical = FOG_D * fogAtEye * b * mist + t * 0.0000095;
      const mu = dx * L[0] + dy * L[1] + dz * L[2];
      // Haze never outshines the sky behind it, or a far ridge near the sun turns white.
      const forward = Math.min(0.32, phase(mu));
      const tR = Math.exp(-optical * 0.82);
      const tG = Math.exp(-optical * 1.0);
      const tB = Math.exp(-optical * 1.22);
      hazeCol[0] = 0.8 + forward * 1.5;
      hazeCol[1] = 0.7 + forward * 0.8;
      hazeCol[2] = 0.78 + forward * 0.28;
      out[0] = out[0] * tR + hazeCol[0] * (1 - tR);
      out[1] = out[1] * tG + hazeCol[1] * (1 - tG);
      out[2] = out[2] * tB + hazeCol[2] * (1 - tB);
    }

    const cfg = {
      W,
      H,
      ss,
      focal,
      horizon: horizonRow,
      camera,
      height,
      slope: 1.3,
      tNear: 900,
      tFar: 260000,
      shade,
      background,
    };
    return [{ count: W, run: (col) => renderTerrainColumn(col, cfg, fb) }];
  },
};
