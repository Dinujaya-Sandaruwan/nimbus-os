// Physically based single-scattering atmosphere (Rayleigh, Mie and ozone).
//
// The in-scattered radiance depends only on the view's elevation and its
// azimuth from the sun, so it is solved once into a table and looked up per
// pixel. That gives real sky colour and a real horizon, not a designed gradient.

const EARTH = 6360e3;
const TOP = 6460e3;
const RAYLEIGH = [5.802e-6, 13.558e-6, 33.1e-6];
const OZONE = [0.65e-6, 1.881e-6, 0.085e-6];

const ELEVATIONS = 128;
const AZIMUTHS = 72;

function exitDistance(oy, dy) {
  // Ray from height oy above the centre of the earth, along cosine dy.
  const b = oy * dy;
  const c = oy * oy - TOP * TOP;
  return -b + Math.sqrt(Math.max(0, b * b - c));
}

/** Optical depth from a height along a direction: Rayleigh, Mie and ozone. */
function opticalDepth(radius, cosine, out) {
  const length = exitDistance(radius, cosine);
  const steps = 10;
  const dt = length / steps;
  out[0] = 0;
  out[1] = 0;
  out[2] = 0;
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * dt;
    const r = Math.sqrt(radius * radius + t * t + 2 * radius * t * cosine);
    const h = r - EARTH;
    if (h < 0) {
      out[0] = 1e12;
      out[1] = 1e12;
      out[2] = 1e12;
      return out;
    }
    out[0] += Math.exp(-h / 8000) * dt;
    out[1] += Math.exp(-h / 1200) * dt;
    out[2] += Math.max(0, 1 - Math.abs(h - 25000) / 15000) * dt;
  }
  return out;
}

/**
 * @param {object} options
 * @param {number[]} options.sun unit vector towards the sun or moon
 * @param {number} options.intensity brightness of the light source
 * @param {number} [options.mie] haze: 1 is a clear day
 * @param {number} [options.g] how forward-peaked the haze scatters
 * @param {number[]} [options.tint] colour of the light source
 */
export function createSky({ sun, intensity, mie = 1, g = 0.8, tint = [1, 1, 1] }) {
  const mieS = 3.996e-6 * mie;
  const mieE = 4.44e-6 * mie;
  const table = new Float32Array(ELEVATIONS * AZIMUTHS * 3);
  const sunEl = Math.asin(sun[1]);
  const sinEl = Math.sin(sunEl);
  const cosSunEl = Math.cos(sunEl);
  const depth = [0, 0, 0];
  const depthSun = [0, 0, 0];

  for (let e = 0; e < ELEVATIONS; e++) {
    // More table rows close to the horizon, where the colour changes fastest.
    const v = (e + 0.5) / ELEVATIONS;
    const el = v * v * (Math.PI / 2);
    const cosEl = Math.cos(el);
    const dy = Math.sin(el);
    for (let a = 0; a < AZIMUTHS; a++) {
      const az = ((a + 0.5) / AZIMUTHS) * Math.PI;
      const dx = Math.sin(az) * cosEl;
      const dz = Math.cos(az) * cosEl;
      const mu = dy * sinEl + dz * cosSunEl;
      const phaseR = (3 / (16 * Math.PI)) * (1 + mu * mu);
      const phaseM =
        ((3 / (8 * Math.PI)) * ((1 - g * g) * (1 + mu * mu))) /
        ((2 + g * g) * (1 + g * g - 2 * g * mu) ** 1.5);
      const length = exitDistance(EARTH + 1, dy);
      const steps = 32;
      let odR = 0;
      let odM = 0;
      let odO = 0;
      let r0 = 0;
      let g0 = 0;
      let b0 = 0;
      for (let i = 0; i < steps; i++) {
        // Quadratic spacing keeps samples in the dense air near the ground.
        const u = (i + 0.5) / steps;
        const t = length * u * u;
        const dt = (length * 2 * u) / steps;
        const px = t * dx;
        const py = EARTH + 1 + t * dy;
        const pz = t * dz;
        const radius = Math.sqrt(px * px + py * py + pz * pz);
        const h = radius - EARTH;
        const dR = Math.exp(-h / 8000) * dt;
        const dM = Math.exp(-h / 1200) * dt;
        const dO = Math.max(0, 1 - Math.abs(h - 25000) / 15000) * dt;
        odR += dR;
        odM += dM;
        odO += dO;
        const cosSun = (py * sinEl + pz * cosSunEl) / radius;
        opticalDepth(radius, cosSun, depthSun);
        if (depthSun[0] > 1e11) continue;
        for (let c = 0; c < 3; c++) {
          const tau =
            RAYLEIGH[c] * (odR + depthSun[0]) +
            mieE * (odM + depthSun[1]) +
            OZONE[c] * (odO + depthSun[2]);
          const att = Math.exp(-tau);
          const s = att * (RAYLEIGH[c] * phaseR * dR + mieS * phaseM * dM);
          if (c === 0) r0 += s;
          else if (c === 1) g0 += s;
          else b0 += s;
        }
      }
      const idx = (e * AZIMUTHS + a) * 3;
      table[idx] = r0 * intensity * tint[0];
      table[idx + 1] = g0 * intensity * tint[1];
      table[idx + 2] = b0 * intensity * tint[2];
    }
  }

  const sunAz = Math.atan2(sun[0], sun[2]);

  /** Sky radiance for a unit direction, written to out. */
  function radiance(dx, dy, dz, out) {
    const el = Math.asin(dy < 0 ? 0 : dy > 1 ? 1 : dy);
    const v = Math.sqrt(el / (Math.PI / 2));
    let az = Math.abs(Math.atan2(dx, dz) - sunAz);
    if (az > Math.PI) az = Math.PI * 2 - az;
    const fe = v * ELEVATIONS - 0.5;
    const fa = (az / Math.PI) * AZIMUTHS - 0.5;
    const e0 = fe < 0 ? 0 : fe >= ELEVATIONS - 1 ? ELEVATIONS - 2 : Math.floor(fe);
    const a0 = fa < 0 ? 0 : fa >= AZIMUTHS - 1 ? AZIMUTHS - 2 : Math.floor(fa);
    const te = Math.min(1, Math.max(0, fe - e0));
    const ta = Math.min(1, Math.max(0, fa - a0));
    const i00 = (e0 * AZIMUTHS + a0) * 3;
    const i01 = i00 + 3;
    const i10 = i00 + AZIMUTHS * 3;
    const i11 = i10 + 3;
    for (let c = 0; c < 3; c++) {
      const top = table[i00 + c] + (table[i01 + c] - table[i00 + c]) * ta;
      const bot = table[i10 + c] + (table[i11 + c] - table[i10 + c]) * ta;
      out[c] = top + (bot - top) * te;
    }
    return out;
  }

  /** How much direct light survives the atmosphere along a direction. */
  function transmittance(dy, out) {
    opticalDepth(EARTH + 1, Math.max(dy, 0.005), depth);
    for (let c = 0; c < 3; c++) {
      out[c] = Math.exp(-(RAYLEIGH[c] * depth[0] + mieE * depth[1] + OZONE[c] * depth[2]));
    }
    return out;
  }

  // Irradiance onto an upward-facing surface, for ambient light.
  const irradiance = [0, 0, 0];
  const sample = [0, 0, 0];
  const n = 48;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const cosT = (j + 0.5) / n;
      const sinT = Math.sqrt(1 - cosT * cosT);
      const phi = ((i + 0.5) / n) * Math.PI * 2;
      radiance(sinT * Math.sin(phi), cosT, sinT * Math.cos(phi), sample);
      for (let c = 0; c < 3; c++) irradiance[c] += sample[c] * cosT;
    }
  }
  for (let c = 0; c < 3; c++) irradiance[c] *= (2 * Math.PI) / (n * n);

  return { radiance, transmittance, irradiance };
}

/** Unit vector from an azimuth (degrees right of the view) and an elevation. */
export function direction(azimuthDeg, elevationDeg) {
  const a = (azimuthDeg * Math.PI) / 180;
  const e = (elevationDeg * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
}
