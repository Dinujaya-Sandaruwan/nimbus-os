// Star fields and the Milky Way, measured in photographic terms: magnitudes on a
// power law (many faint stars, very few bright ones), black-body tints and a
// small point spread function, so they read as a long exposure of a real sky.

import { kelvinTint, mix, smoothstep } from './color.mjs';
import { fbm2, perlin2, random } from './noise.mjs';

/**
 * Brightness of the Milky Way at a point in the image, written to out.
 * Coordinates are in image widths, centred. Returns the band's star density in 0-1.
 */
export function milkyWay(u, v, band, out) {
  const ca = Math.cos(band.angle);
  const sa = Math.sin(band.angle);
  const along = (u - band.x) * ca + (v - band.y) * sa;
  const across0 = -(u - band.x) * sa + (v - band.y) * ca;
  const across = across0 + 0.03 * fbm2(along * 1.6 + 4.1, 0.7, 3);
  const b = across / band.width;
  const core = Math.exp(-b * b);
  const wide = Math.exp(-b * b * 0.2);
  const lengthwise = 0.34 + 0.66 * Math.exp(-((along - band.bulge) ** 2) / (0.36 * 0.36));
  const clouds = 0.62 + 0.38 * fbm2(u * 7 + 2.3, v * 7 + 8.1, 8, 0.56);
  // Dust lanes: warped, stretched along the band and only cutting into its core.
  const wx = fbm2(u * 4 + 11.2, v * 4 + 3.1, 5) * 0.075;
  const wy = fbm2(u * 4 + 1.9, v * 4 + 17.4, 5) * 0.075;
  const lanes = fbm2((along + wx) * 3.2 + 3.3, (across0 + wy) * 17 + 1.1, 8, 0.58);
  const ragged = perlin2(u * 70, v * 70) * 0.06;
  const dust = smoothstep(0.03, 0.34, lanes + ragged) * Math.exp(-b * b * 2.4);
  const mottled = 0.86 + 0.14 * fbm2(u * 90, v * 90, 3);
  const light = (core * clouds * 0.92 + wide * 0.12) * lengthwise * (1 - (band.dust ?? 0.5) * dust) * mottled;
  const warm = core * lengthwise * lengthwise;
  out[0] = light * (0.6 + 0.72 * warm);
  out[1] = light * (0.78 + 0.14 * warm);
  out[2] = light * (1.02 - 0.5 * warm);
  return (core * lengthwise * (1 - 0.8 * dust)) ** 1.1;
}

/**
 * Splats stars additively into fb (RGBA floats), where alpha is sky coverage.
 *
 * @param {object} options
 * @param {number} options.count stars at full density
 * @param {number} options.flux linear brightness of a magnitude-0 star
 * @param {(u:number,v:number)=>number} [options.density] 0-1 acceptance over the image
 * @param {(x:number,y:number)=>number} [options.dim] 0-1 multiplier for extinction
 */
export function splatStars(fb, W, H, { seed, count, flux, density, dim, magnitudeRange = [1.2, 9.5] }) {
  const rand = random(seed);
  const scale = W / 3840;
  const [mMin, mMax] = magnitudeRange;
  const aspect = H / W;
  for (let i = 0; i < count; i++) {
    const px = rand() * W;
    const py = rand() * H;
    // Star counts grow by about 10^0.5 per magnitude.
    const uniform = rand();
    const lo = 10 ** (0.5 * mMin);
    const hi = 10 ** (0.5 * mMax);
    const m = 2 * Math.log10(lo + uniform * (hi - lo));
    const tempRoll = rand();
    const accept = rand();
    const jitter = rand();
    const u = px / W - 0.5;
    const v = (py / H - 0.5) * aspect;
    // Stars gather in loose drifts and thin out between them, even away from any band.
    const drift = 0.62 + 1.1 * fbm2(u * 6.5 + 3.3, v * 6.5 + 1.7, 4);
    if (accept > (density ? density(u, v) : 1) * drift) continue;
    const row = Math.min(H - 1, Math.floor(py));
    const coverage = fb[(row * W + Math.floor(px)) * 4 + 3];
    if (coverage <= 0) continue;
    const attenuation = dim ? dim(px, py) : 1;
    if (attenuation <= 0) continue;

    const T = 3000 + 9000 * tempRoll * tempRoll * (0.6 + 0.4 * jitter);
    const hue = kelvinTint(T);
    // Film records most stars close to white: only the bright ones show much colour.
    const chroma = 0.3 + 0.5 * smoothstep(5, 1.5, m);
    const tint = [mix(1, hue[0], chroma), mix(1, hue[1], chroma), mix(1, hue[2], chroma)];
    const brightness = flux * 10 ** (-0.4 * m) * attenuation;
    // Bright stars bloom on film; faint ones stay near the seeing disc.
    const sigma = Math.max(0.5, (0.5 + 0.15 * Math.max(0, 4.5 - m)) * Math.sqrt(scale));
    const radius = Math.ceil(sigma * 3.2);
    const x0 = Math.floor(px);
    const y0 = Math.floor(py);
    const norm = 1 / (2 * Math.PI * sigma * sigma);
    for (let y = y0 - radius; y <= y0 + radius; y++) {
      if (y < 0 || y >= H) continue;
      for (let x = x0 - radius; x <= x0 + radius; x++) {
        if (x < 0 || x >= W) continue;
        const dx = x + 0.5 - px;
        const dy = y + 0.5 - py;
        const g = norm * Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma));
        const idx = (y * W + x) * 4;
        const a = fb[idx + 3] * g * brightness * scale;
        fb[idx] += a * tint[0];
        fb[idx + 1] += a * tint[1];
        fb[idx + 2] += a * tint[2];
      }
    }
  }
}

/**
 * One bright star through a telescope: a tight core, a soft halo, and the faint
 * diffraction spikes from the secondary mirror's supports.
 */
export function flareStar(fb, W, H, { x, y, flux, tint, spikes = 0.012, angle = 0.4 }) {
  const scale = W / 3840;
  const core = 1.5 * Math.max(0.6, Math.sqrt(flux)) * scale + 0.5;
  const halo = core * 7;
  const reach = Math.ceil(Math.max(halo * 4, 340 * scale * Math.min(1.4, Math.sqrt(flux) * 0.5)));
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const peak = flux * 2.2;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  for (let py = Math.max(0, y0 - reach); py <= Math.min(H - 1, y0 + reach); py++) {
    for (let px = Math.max(0, x0 - reach); px <= Math.min(W - 1, x0 + reach); px++) {
      const dx = px + 0.5 - x;
      const dy = py + 0.5 - y;
      const r2 = dx * dx + dy * dy;
      const u = Math.abs(dx * ca + dy * sa);
      const v = Math.abs(-dx * sa + dy * ca);
      const taper = Math.max(0, 1 - Math.sqrt(r2) / reach) ** 2;
      const width = 0.9 * scale + 0.45;
      const spike =
        (Math.exp(-(v * v) / (width * width)) * Math.exp(-u / (reach * 0.3)) +
          Math.exp(-(u * u) / (width * width)) * Math.exp(-v / (reach * 0.3))) *
        taper;
      const a =
        peak *
        (Math.exp(-r2 / (2 * core * core)) +
          0.05 * Math.exp(-r2 / (2 * halo * halo)) +
          spikes * spike);
      const idx = (py * W + px) * 4;
      fb[idx] += a * tint[0];
      fb[idx + 1] += a * tint[1];
      fb[idx + 2] += a * tint[2];
    }
  }
}
