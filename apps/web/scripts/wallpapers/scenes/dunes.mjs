// Dunes and Midnight Dunes: one rendered sand sea, lit by the sun and by the moon.
//
// The heightfield is a pair of asymmetric crest fields: long gentle windward
// slopes, then a crease and a steep slip face at the sand's angle of repose.
// Crest lines wander, fade and join each other because the fields are warped and
// their amplitude varies. Fine wind ripples are band-limited to the pixel footprint
// in shading, so they read clearly up close and melt away into the distance.

import { clamp01, mix, smax, smoothstep } from '../core/color.mjs';
import { fbm2, hash2, perlin2 } from '../core/noise.mjs';
import { createSky, direction } from '../core/sky.mjs';
import { milkyWay, splatStars } from '../core/stars.mjs';
import { renderTerrainColumn } from '../core/terrain.mjs';

const TAN_REPOSE = 0.66;
const WIND = (172 * Math.PI) / 180;
const CA = Math.cos(WIND);
const SA = Math.sin(WIND);
const WIND_B = (214 * Math.PI) / 180;
const CB = Math.cos(WIND_B);
const SB = Math.sin(WIND_B);
const MAX_H = 95;
const MOON_WARM = [1, 0.9, 0.74];
const MOON_BLUE = [0.28, 0.5, 1];
const MOON_CORONA = [0.86, 0.91, 1];
const MOON_HALO = [0.46, 0.64, 1];
const MOON_AMBER = [1, 0.56, 0.26];
const MOON_ROSE = [0.62, 0.36, 0.72];
const RIPPLES = [
  { wavelength: 1.35, amp: 0.016 },
  { wavelength: 0.44, amp: 0.024 },
  { wavelength: 0.14, amp: 0.0034 },
];

/** One crest field: rise along the windward side, crease, then a slip face. */
function crest(phase, period, amp) {
  const f = phase - Math.floor(phase);
  const s = f * period;
  const slip = Math.min((amp / TAN_REPOSE) * 1.04, period * 0.5);
  if (s < slip) {
    const t = s / slip;
    // A straight avalanche face that eases out into the trough.
    return amp * (1 - t) * (1 - t * 0.12);
  }
  const w = (s - slip) / (period - slip);
  // Concave at the toe, then convex and gentle up to the brink.
  return amp * (0.5 * w + 0.5 * w * w) ** 1.12;
}

function height(x, z) {
  const q1 = fbm2(x * 0.00125 + 3.1, z * 0.00125 + 7.7, 3);
  const q2 = fbm2(x * 0.00125 - 5.2, z * 0.00125 + 1.3, 3);
  const wx = x + 320 * q1;
  const wz = z + 320 * q2;

  const u = wx * CA + wz * SA;
  const v = -wx * SA + wz * CA;
  const wander =
    0.5 * perlin2(v * 0.0021 + 9.4, u * 0.0006 + 2.2) +
    0.075 * perlin2(v * 0.011 + 1.2, u * 0.003 + 3.7) +
    0.012 * perlin2(v * 0.05, u * 0.012);
  // Far off, crests run along the line of sight: saddles and wander keep them from looking like slabs.
  const distant = smoothstep(700, 1900, z);
  const saddle = distant > 0 ? 1 + distant * 0.75 * fbm2(v * 0.006 + 3.3, u * 0.002 + 8.1, 3) : 1;
  const ampA = 50 * saddle * (0.34 + 0.8 * (0.5 + 0.5 * fbm2(v * 0.0034 + 12.1, u * 0.0024 + 4.2, 2)));
  const a = crest(u / 270 + wander + distant * 0.22 * perlin2(v * 0.0052 + 5.5, 1.7), 270, ampA);

  const ub = wx * CB + wz * SB;
  const vb = -wx * SB + wz * CB;
  const wanderB =
    0.46 * perlin2(vb * 0.0026 - 4.2, ub * 0.0007 + 6.1) + 0.05 * perlin2(vb * 0.014, ub * 0.004);
  const ampB = 24 * smoothstep(-0.25, 0.45, perlin2(vb * 0.0019 + 2.7, ub * 0.0019 - 1.3));
  const b = crest(ub / 210 + wanderB, 210, ampB);

  const base = 11 * fbm2(x * 0.0007 + 0.4, z * 0.0007 + 9.2, 2);
  return base + smax(a, b, 7);
}

/** Ripples cross the wind, and their lines bend with the shape of the dune. */
function ripplePhase(x, z, h) {
  const warp = fbm2(x * 0.014 + 3.3, z * 0.014 + 1.9, 4);
  const warp2 = perlin2(x * 0.05 + 7.1, z * 0.05 + 2.6);
  const warp3 = perlin2(x * 0.19 + 1.7, z * 0.19 + 8.4);
  return x * CA + z * SA + 7 * warp + 0.22 * warp2 + 0.012 * warp3 + 1.25 * h;
}

/** Slope of the sawtooth ripple profile: long stoss side, short lee side. */
function rippleSlope(p, band, lee = 0.28) {
  const f = p - Math.floor(p);
  const rise = 1 / (1 - lee);
  const fall = -1 / lee;
  // Smooth the corners by the footprint so the profile never aliases.
  const e = Math.max(0.04, band);
  const a = smoothstep(lee - e, lee + e, f);
  const b = smoothstep(1 - e, 1, f);
  return mix(fall, rise, a) * (1 - b) + fall * b;
}

function makeScene({ name, tone, film, light, night, quality, nearLossless }) {
  return {
    name,
    tone,
    film,
    quality,
    nearLossless,
    ss: 2,
    createPasses({ W, H, ss, fb }) {
      const focal = W * 0.78;
      const horizon = H * 0.4;
      const camera = { x: 300, y: height(300, -200) + 12, z: -200, yaw: 0 };
      const pixel = 1 / focal;

      const L = direction(light.azimuth, light.elevation);
      const sky = createSky({ sun: L, intensity: light.skyIntensity, mie: light.mie, g: 0.82 });
      // Moonlit air is a dim copy of a daytime sky, not a low-sun sunset: keep its
      // brightness but not its colour, and let the eye's night shift do the rest.
      const trans = night ? [1, 1, 1] : sky.transmittance(L[1], [0, 0, 0]);
      const sun = trans.map((v, c) => v * light.intensity * light.tint[c]);
      const nightSky = night?.skyColor;
      const irradiance = nightSky
        ? nightSky.map((c) => c * 0.3 * (sky.irradiance[0] + sky.irradiance[1] + sky.irradiance[2]))
        : sky.irradiance;
      const ambient = irradiance.map((v, c) => (v / Math.PI) * light.ambient * light.fill[c]);
      const haze = [0, 0, 0];
      const mw = [0, 0, 0];
      const band = { angle: -0.72, x: -0.08, y: -0.06, width: 0.14, bulge: -0.1, dust: night?.dust };

      function skyColor(dx, dy, dz, out) {
        sky.radiance(dx, dy, dz, out);
        if (nightSky) {
          const l = 0.3 * (out[0] + out[1] + out[2]);
          out[0] = l * nightSky[0];
          out[1] = l * nightSky[1];
          out[2] = l * nightSky[2];
          moonGlow(dx, dy, dz, out);
        }
        return out;
      }

      /** Distance from the moon measured on the image, so the wide lens can't stretch its disc. */
      function moonDistance(dx, dy, dz) {
        if (dz < 0.2) return 3;
        return Math.hypot(dx / dz - L[0] / L[2], dy / dz - L[1] / L[2]);
      }

      /** Air lit by a low moon: a tight corona, a wide blue aureole, amber along the horizon. */
      function moonGlow(dx, dy, dz, out) {
        const a = moonDistance(dx, dy, dz);
        const corona = 1 / (1 + (a / 0.035) ** 2) ** 1.05;
        const halo = Math.exp(-a / 0.13);
        const aureole = Math.exp(-a / 0.42);
        const low = Math.exp(-Math.max(0, dy) * 15);
        const amber = low * Math.exp(-a / 0.8);
        const belt = low * low * (1 - Math.exp(-a / 0.8));
        for (let c = 0; c < 3; c++) {
          // The amber replaces the blue it sits in, or the two would mix to mauve.
          out[c] =
            out[c] * (1 - Math.min(1, amber * 1.6)) +
            night.corona * corona * MOON_CORONA[c] +
            night.halo * halo * MOON_HALO[c] +
            night.aureole * aureole * MOON_BLUE[c] +
            night.amber * amber * MOON_AMBER[c] +
            night.belt * belt * MOON_ROSE[c];
        }
      }

      /** The moon's own disc, faintly marked and overexposed like a real long exposure. */
      function moonDisc(out, dx, dy, dz) {
        const a = moonDistance(dx, dy, dz);
        const r = night.moonRadius;
        if (a > r * 1.3) return;
        const cover = 1 - smoothstep(r * 0.94, r * 1.06, a);
        const seas = 0.92 + 0.26 * fbm2((dx - L[0]) / r + 4.1, (dy - L[1]) / r + 2.7, 5, 0.55);
        const b = night.moonLight * seas;
        out[0] = mix(out[0], b * MOON_WARM[0], cover);
        out[1] = mix(out[1], b * MOON_WARM[1], cover);
        out[2] = mix(out[2], b * MOON_WARM[2], cover);
      }

      /** Sky colour, with high cirrus on a plane that converges to the horizon. */
      function background(out, dx, dy, dz, px, py) {
        skyColor(dx, dy, dz, out);
        if (light.clouds > 0) {
          const elev = Math.max(0.004, dy);
          const k = 1 / (elev + 0.05);
          const cx = dx * k * 0.55;
          const cz = dz * k * 0.55;
          const warp = fbm2(cx * 0.8 + 3.1, cz * 0.8 + 1.7, 4);
          const n = fbm2((cx + warp * 0.5) * 2.2 + 11, (cz * 0.38 + warp * 0.25) * 2.2 + 5, 9, 0.56);
          const fibre = fbm2((cx + warp * 0.5) * 16 + 3.4, (cz * 0.3 + warp * 0.25) * 16 + 7.2, 6, 0.6);
          const streak = smoothstep(0.02, 0.5, n + 0.08 + 0.1 * fibre) * (0.76 + 0.5 * fibre) * smoothstep(0.004, 0.14, dy) * light.clouds;
          const mu = dx * L[0] + dy * L[1] + dz * L[2];
          const lit = 0.42 + 0.5 * Math.max(0, mu) ** 6;
          const opacity = Math.min(1, streak * 0.6);
          out[0] = mix(out[0], lit * sun[0] + out[0] * 0.3, opacity);
          out[1] = mix(out[1], lit * sun[1] + out[1] * 0.3, opacity);
          out[2] = mix(out[2], lit * sun[2] + out[2] * 0.35, opacity);
        }
        if (night) {
          milkyWay(px / W - 0.5, (py - H / 2) / W, band, mw);
          // Airglow lies low over the desert, and the band fades into it.
          const air = Math.exp(-Math.max(0, dy) * 9);
          out[0] += 0.013 * air;
          out[1] += 0.021 * air;
          out[2] += 0.036 * air;
          const lift = night.milkyWay * smoothstep(0.0, 0.16, dy);
          out[0] += mw[0] * lift * night.mwTint[0];
          out[1] += mw[1] * lift * night.mwTint[1];
          out[2] += mw[2] * lift * night.mwTint[2];
          moonDisc(out, dx, dy, dz);
        }
        return out;
      }

      /** What the sky and the lit floor give ground the moon can't reach: more low on a face and on any face turned to the open sky. */
      function nightFill(shadow, ndl, skyBack, h0, floorGlow, side) {
        const unlit = 1 - shadow * smoothstep(-night.wrap, 0, ndl);
        // Shadow is never one flat tone: open sky above, and light thrown up off the lit floor.
        return night.shadowFill * unlit * Math.max(0.05, 0.3 + 1.1 * skyBack + 0.75 * (1 - smoothstep(3, 38, h0)) + 0.9 * floorGlow + 1.7 * side);
      }

      function shade(out, t, x0, y0, z0, dx, dy, dz) {
        const foot = t * pixel;
        const e = Math.max(0.05, foot);
        let x = x0;
        let y = y0;
        let z = z0;
        let gx = (height(x + e, z) - height(x - e, z)) / (2 * e);
        let gz = (height(x, z + e) - height(x, z - e)) / (2 * e);
        // A hit right on a crest can average in the hidden far side: shade the
        // near side instead, or the skyline picks up dark dashes.
        if (-gx * dx + dy - gz * dz > 0) {
          const back = e * 3;
          x -= dx * back;
          z -= dz * back;
          y = height(x, z);
          gx = (height(x + e, z) - height(x - e, z)) / (2 * e);
          gz = (height(x, z + e) - height(x, z - e)) / (2 * e);
        }
        const h0 = height(x, z);
        const steep = Math.sqrt(gx * gx + gz * gz);

        // Ripples live on the windward side: the avalanche faces are combed smooth.
        const nd = 1 / Math.sqrt(1 + steep * steep);
        const cosView = Math.max(0.03, Math.abs((-gx * dx + dy - gz * dz) * nd));
        const footAlong = foot / cosView;
        const patch = 0.55 + 0.45 * perlin2(x * 0.013 + 5.3, z * 0.013 + 8.1);
        const windward = 1 - smoothstep(0.34, 0.56, steep);
        // Wind scours the high ground nearly smooth, and ripples are strongest low on the slope.
        const rippleMask = windward * (0.35 + 0.65 * patch) * (1 - 0.62 * smoothstep(14, 48, h0)) * light.ripples;

        // Each ripple scale is band-limited to the pixel footprint in phase units.
        const hLen = Math.max(1e-4, Math.hypot(dx, dz));
        const ax = dx / hLen;
        const az = dz / hLen;
        const p0 = ripplePhase(x, z, h0);
        const eps = Math.max(0.05, foot);
        const dpx = (ripplePhase(x + eps, z, h0) - p0) / eps;
        const dpz = (ripplePhase(x, z + eps, h0) - p0) / eps;
        const alongP = (dpx * ax + dpz * az) * footAlong;
        const crossP = (dpx * az - dpz * ax) * foot;
        const footP = Math.sqrt(alongP * alongP + crossP * crossP);

        let bumpX = 0;
        let bumpZ = 0;
        let crestDark = 0;
        if (rippleMask > 0.001) {
          for (let i = 0; i < RIPPLES.length; i++) {
            const { wavelength, amp } = RIPPLES[i];
            const fp = footP / wavelength;
            const pass = Math.exp(-(fp * 2.4) * (fp * 2.4));
            if (pass < 0.003) continue;
            // Winding the phase round the zeros of a noise pair makes dislocations:
            // a ripple ends and its neighbours close up, the Y-joints of real sand.
            const fork = 1 / (wavelength * 9);
            const w1 = perlin2(x * fork + 3.7 + i * 9.1, z * fork + 1.3);
            const w2 = perlin2(x * fork + 8.2, z * fork + 6.4 + i * 4.3);
            const p = p0 / wavelength + 0.4 * i + (Math.atan2(w1, w2) / (2 * Math.PI)) * 1;
            // Lines fade along their length, with no two running the same way for long.
            const along = (x * -SA + z * CA) / (wavelength * 22);
            const across = (x * CA + z * SA) / (wavelength * 3.5);
            const own = 0.5 + 0.5 * perlin2(along + i * 7.7, across + i * 3.1);
            const patchy = smoothstep(0.12, 0.66, own);
            const slope = (rippleSlope(p, fp * 0.5, night?.rippleLee) * amp * patchy * pass * rippleMask) / wavelength;
            // Heavy dark grains settle in the troughs and pale ones ride the crests.
            if (i === 1) {
              const f = p - Math.floor(p);
              crestDark = (0.5 - Math.abs(f - 0.5)) * 2 * patchy * pass * rippleMask;
            }
            bumpX += slope * dpx;
            bumpZ += slope * dpz;
          }
        }

        // Slip faces: avalanche tongues running straight down the slope.
        const slipMask = smoothstep(0.42, 0.6, steep);
        const contour = x * -SA + z * CA;
        const downhill = x * CA + z * SA;
        const tongue =
          0.6 * perlin2(contour * 0.07 + 3.1, downhill * 0.006) +
          0.3 * perlin2(contour * 0.24 + 8.7, downhill * 0.02) +
          0.1 * perlin2(contour * 0.9, downhill * 0.07);
        if (slipMask > 0.001) {
          const flute =
            perlin2((contour + 0.6) * 0.07 + 3.1, downhill * 0.006) * 0.042 +
            perlin2((contour + 0.6) * 0.24 + 8.7, downhill * 0.02) * 0.072 +
            perlin2((contour + 0.6) * 0.9, downhill * 0.07) * 0.09;
          const dT = (flute - tongue * 0.1) * 0.9 * slipMask;
          bumpX += -SA * dT;
          bumpZ += CA * dT;
        }
        // Wind has worked the open slopes into low swells, which a low moon rakes across.
        if (night?.swell) {
          const open = night.swell * (1 - slipMask);
          const swellAt = (px, pz) =>
            2.2 * fbm2(px * 0.012 + 1.3, pz * 0.021 + 7.7, 2) + 0.07 * fbm2(px * 0.1 + 3.6, pz * 0.17 + 2.4, 2);
          const s0 = swellAt(x, z);
          gx += ((swellAt(x + 0.7, z) - s0) / 0.7) * open;
          gz += ((swellAt(x, z + 0.7) - s0) / 0.7) * open;
        }
        // Where the light barely grazes the dune, ripples would flip between fully
        // lit and unlit: real sand's roughness softens that into a gentler relief.
        const base = 1 / Math.sqrt(1 + gx * gx + gz * gz);
        const baseNdl = (-gx * L[0] + L[1] - gz * L[2]) * base;
        const relief = 0.4 + 0.6 * smoothstep(0.02, 0.32, baseNdl);
        gx += bumpX * relief;
        gz += bumpZ * relief;
        const inv = 1 / Math.sqrt(1 + gx * gx + gz * gz);
        const nx = -gx * inv;
        const ny = inv;
        const nz = -gz * inv;

        // Direct light, with a real march for cast shadows.
        const ndl = nx * L[0] + ny * L[1] + nz * L[2];
        let shadow = 1;
        if (ndl > -(night?.wrap ?? 0)) {
          let d = 0.3 + foot * 2;
          const tan = L[1] / Math.hypot(L[0], L[2]);
          const rate = 1.2 - tan;
          for (let i = 0; i < 200 && d < 2400; i++) {
            const ry = y + L[1] * d + 0.08;
            if (ry > MAX_H) break;
            const gap = ry - height(x + L[0] * d, z + L[2] * d);
            shadow = Math.min(shadow, (gap / d) * (night?.edge ?? 30) + 0.5);
            if (shadow <= 0) {
              shadow = 0;
              break;
            }
            d += Math.max(0.25 + d * 0.006, gap / rate);
          }
          shadow = clamp01(shadow);
          shadow = shadow * shadow * (3 - 2 * shadow);
        }

        // Ambient occlusion from how far the ground rises around this point.
        let occ = 0;
        for (let i = 0; i < 2; i++) {
          const r = i === 0 ? 7 : 42;
          const hA = height(x + r, z);
          const hB = height(x - r, z);
          const hC = height(x, z + r);
          const hD = height(x, z - r);
          occ += Math.max(0, (hA + hB + hC + hD) * 0.25 - h0) / r;
        }
        const ao = 1 / (1 + occ * 5);

        // Sand: warm, with slow colour drift, redder troughs and a pale brink.
        const drift = 0.5 + 0.5 * fbm2(x * 0.0035 + 6.3, z * 0.0035 + 2.2, 4);
        const tone = 0.5 + 0.5 * perlin2(x * 0.05 + 2.2, z * 0.05 + 1.3);
        // Grains: single speckles close up, a fine mottling further out.
        const speckleFade = 1 - smoothstep(0.03, 0.16, foot);
        const speck = speckleFade > 0 ? perlin2(x * 83 + 4.2, z * 83 + 9.1) + 0.6 * perlin2(x * 37 - z * 29, x * 29 + z * 37) : 0;
        const mottle = perlin2(x * 2.3 + 1.1, z * 2.3 + 4.7) * (1 - smoothstep(0.2, 0.7, foot));
        const gx1 = x * 0.8 + z * 0.6;
        const gz1 = -x * 0.6 + z * 0.8;
        const dark = speckleFade > 0 && hash2(Math.floor(gx1 * 150), Math.floor(gz1 * 150)) > 0.9 ? 0.2 * speckleFade : 0;
        const fine = (1 + 0.42 * speck * speckleFade + 0.05 * mottle + 0.1 * (crestDark - 0.42)) * (1 - dark);
        const rise = smoothstep(4, 46, h0);
        const streak = 1 + 0.42 * tongue * slipMask;
        let aR = (mix(0.66, 0.78, drift) + 0.03 * tone) * fine * streak;
        let aG = mix(0.36, 0.45, drift * 0.55 + rise * 0.45) * fine * streak;
        let aB = mix(0.15, 0.24, drift * 0.4 + rise * 0.6) * fine * streak;
        if (night) {
          // The eye loses colour by moonlight, and film nearly so.
          const grey = 0.3 * aR + 0.6 * aG + 0.1 * aB;
          aR = mix(aR, grey, night.grey);
          aG = mix(aG, grey, night.grey);
          aB = mix(aB, grey, night.grey);
          // Sand lies in slow drifts of paler and darker grain, seen at every distance.
          const lay = 1 + 0.22 * (drift - 0.5) + 0.07 * perlin2(x * 0.17 + 3.4, z * 0.17 + 6.2) + 0.04 * perlin2(x * 0.71 + 8.3, z * 0.71 + 2.1);
          const flutes = 1 + 0.9 * tongue * slipMask;
          aR *= lay * flutes;
          aG *= lay * flutes;
          aB *= lay * flutes;
        }

        // Sand is rough and bright towards the light (a retroreflective lift).
        const backscatter = 1 + 0.15 * Math.max(0, -(dx * L[0] + dy * L[1] + dz * L[2]));
        // By moonlight sand's roughness carries light round each ripple, so a lee flank turns
        // dim instead of drawing a dark line.
        const wrap = night?.wrap ?? 0;
        let diffuse = Math.max(0, (ndl + wrap) / (1 + wrap)) ** 0.85 * shadow * backscatter;
        if (night) {
          // Towards a low moon, sand throws its light forward: slopes under the moon
          // glow and a sheen runs along them, while ground facing away falls dark.
          const towards = Math.max(0, dx * L[0] + dy * L[1] + dz * L[2]);
          const hx = L[0] - dx;
          const hy = L[1] - dy;
          const hz = L[2] - dz;
          const hl = 1 / Math.hypot(hx, hy, hz);
          const ndh = Math.max(0, (nx * hx + ny * hy + nz * hz) * hl);
          diffuse *= night.away + night.towards * towards ** 3;
          diffuse += night.sheen * ndh ** 90 * shadow * Math.max(0, ndl) ** 0.5;
        }
        // Skylight from the open sky behind the camera models what the sun can't reach.
        const skyBack = Math.max(0, nx * 0.2 + ny * 0.62 - nz * 0.76);
        const skyUp = (0.32 + 0.34 * ny + 0.62 * skyBack * skyBack) * ao + (night ? nightFill(shadow, ndl, skyBack, h0, smoothstep(26, 2, h0) * (0.55 + 0.45 * drift), nx) : 0);
        // Light bounced between the dunes, warmest low on a face above lit sand.
        const bounce = (0.3 + 0.7 * (1 - ny)) * (1 - 0.85 * rise) * light.bounce;
        out[0] = aR * (sun[0] * diffuse + ambient[0] * skyUp + sun[0] * aR * bounce);
        out[1] = aG * (sun[1] * diffuse + ambient[1] * skyUp + sun[1] * aG * bounce);
        out[2] = aB * (sun[2] * diffuse + ambient[2] * skyUp + sun[2] * aB * bounce);

        // Atmospheric perspective: the sky's horizon colour in this direction.
        skyColor(dx, 0.015, dz, haze);
        // Far dunes melt into the air faster, so a distant shadow can't read as a dark slab.
        const density = light.haze * t * (1 + 1.8 * smoothstep(900, 2600, t));
        const tR = Math.exp(-density * 0.72);
        const tG = Math.exp(-density * 0.98);
        const tB = Math.exp(-density * 1.4);
        out[0] = out[0] * tR + haze[0] * (1 - tR);
        out[1] = out[1] * tG + haze[1] * (1 - tG);
        out[2] = out[2] * tB + haze[2] * (1 - tB);
      }

      const cfg = {
        W,
        H,
        ss,
        focal,
        horizon,
        camera,
        height,
        slope: 1.15,
        tNear: 6,
        tFar: 24000,
        shade,
        background,
      };
      const passes = [{ count: W, run: (col) => renderTerrainColumn(col, cfg, fb) }];
      if (night) {
        passes.push({
          count: 1,
          run: () =>
            splatStars(fb, W, H, {
              seed: 90210,
              count: night.starCount,
              flux: night.starFlux,
              density: (u, v) => (night.starBase ?? 0.3) + (1 - (night.starBase ?? 0.3)) * milkyWay(u, v, band, mw),
              dim: (px, py) => {
                const up = (horizon - py) / focal;
                return up <= 0 ? 0 : smoothstep(0, 0.12, up);
              },
            }),
        });
      }
      return passes;
    },
  };
}

export const dunes = makeScene({
  name: 'Dunes',
  tone: 'light',
  quality: 98,
  film: { exposure: 1.06, glare: 0.04, vignette: 0.1, grain: 0.55 },
  light: {
    azimuth: 72,
    elevation: 15,
    intensity: 5.2,
    tint: [1, 0.96, 0.9],
    skyIntensity: 34,
    mie: 1.15,
    ambient: 1.12,
    fill: [0.92, 1, 1.42],
    ripples: 1,
    bounce: 0.34,
    haze: 0.00034,
    clouds: 0.75,
  },
});

export const midnight = makeScene({
  name: 'Midnight Dunes',
  tone: 'dark',
  nearLossless: true,
  film: { exposure: 1.0, glare: 0.09, vignette: 0.3, grain: 0.35, saturation: 1.12 },
  light: {
    azimuth: 27,
    elevation: 9,
    intensity: 0.95,
    tint: [0.4, 0.63, 1],
    skyIntensity: 1.7,
    mie: 1,
    ambient: 3.6,
    fill: [0.8, 0.95, 1.32],
    ripples: 1.15,
    bounce: 0.22,
    haze: 0.00042,
    clouds: 0,
  },
  night: {
    skyColor: [0.2, 0.42, 1],
    milkyWay: 0.36,
    mwTint: [0.8, 0.94, 1.32],
    dust: 0.46,
    starBase: 0.14,
    starCount: 1100000,
    starFlux: 56,
    grey: 0.7,
    shadowFill: 1.45,
    rippleLee: 0.36,
    swell: 0.5,
    edge: 110,
    wrap: 0.06,
    away: 0.33,
    towards: 2.5,
    sheen: 1.6,
    moonRadius: 0.0105,
    moonLight: 5,
    corona: 0.16,
    halo: 0.04,
    aureole: 0.04,
    amber: 0.13,
    belt: 0.012,
  },
});
