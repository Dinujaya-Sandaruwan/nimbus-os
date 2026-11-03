// The "camera" end of the pipeline: glare, vignette, a filmic tone curve, sRGB
// encoding and dither just before 8-bit quantisation, so no gradient can band.

const ACES = {
  // Stephen Hill's fit of the ACES RRT + ODT.
  in: [0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777],
  out: [1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602],
};

const curve = (v) => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);

function linearToSrgb(c) {
  if (c <= 0) return 0;
  if (c >= 1) return 1;
  return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
}

function downsample(src, w, h) {
  const nw = Math.max(1, w >> 1);
  const nh = Math.max(1, h >> 1);
  const dst = new Float32Array(nw * nh * 3);
  for (let y = 0; y < nh; y++) {
    for (let x = 0; x < nw; x++) {
      const x0 = x * 2;
      const y0 = y * 2;
      const x1 = Math.min(w - 1, x0 + 1);
      const y1 = Math.min(h - 1, y0 + 1);
      for (let c = 0; c < 3; c++) {
        dst[(y * nw + x) * 3 + c] =
          0.25 *
          (src[(y0 * w + x0) * 3 + c] +
            src[(y0 * w + x1) * 3 + c] +
            src[(y1 * w + x0) * 3 + c] +
            src[(y1 * w + x1) * 3 + c]);
      }
    }
  }
  return { data: dst, w: nw, h: nh };
}

/** Adds the bilinear, tent-filtered upsample of `low` into `high`. */
function upsampleAdd(low, lw, lh, high, hw, hh, weight) {
  for (let y = 0; y < hh; y++) {
    const fy = ((y + 0.5) / hh) * lh - 0.5;
    const y0 = Math.max(0, Math.floor(fy));
    const y1 = Math.min(lh - 1, y0 + 1);
    const ty = Math.max(0, fy - y0);
    for (let x = 0; x < hw; x++) {
      const fx = ((x + 0.5) / hw) * lw - 0.5;
      const x0 = Math.max(0, Math.floor(fx));
      const x1 = Math.min(lw - 1, x0 + 1);
      const tx = Math.max(0, fx - x0);
      const i = (y * hw + x) * 3;
      for (let c = 0; c < 3; c++) {
        const a = low[(y0 * lw + x0) * 3 + c];
        const b = low[(y0 * lw + x1) * 3 + c];
        const d = low[(y1 * lw + x0) * 3 + c];
        const e = low[(y1 * lw + x1) * 3 + c];
        const top = a + (b - a) * tx;
        const bot = d + (e - d) * tx;
        high[i + c] += (top + (bot - top) * ty) * weight;
      }
    }
  }
}

/** Multi-scale glare: what real lenses and film do around anything bright. */
function glare(rgb, W, H, strength, levels) {
  const chain = [{ data: rgb, w: W, h: H }];
  for (let i = 0; i < levels; i++) {
    const last = chain[chain.length - 1];
    chain.push(downsample(last.data, last.w, last.h));
  }
  for (let i = chain.length - 1; i > 1; i--) {
    upsampleAdd(chain[i].data, chain[i].w, chain[i].h, chain[i - 1].data, chain[i - 1].w, chain[i - 1].h, 0.7);
  }
  const total = (1 - 0.7 ** levels) / 0.3;
  for (let i = 0; i < rgb.length; i++) rgb[i] *= 1 - strength;
  upsampleAdd(chain[1].data, chain[1].w, chain[1].h, rgb, W, H, strength / total);
}

function pixelHash(x, y, c) {
  let h = Math.imul(x, 0x1b873593) ^ Math.imul(y, 0xcc9e2d51) ^ Math.imul(c + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/**
 * Lifts local contrast in linear light, the way a raw developer's clarity slider does.
 * A ratio, not a difference, so it can't dig black holes in the dark parts of a frame.
 * radius is in pixels of a 3840 wide frame; amount is the power on the local ratio.
 */
export function clarity(fb, W, H, { radius: base, amount, floor = 0.55, ceiling = 1.8 }) {
  const radius = Math.max(1, Math.round((base * W) / 3840));
  const size = 2 * radius + 1;
  const blur = new Float32Array(W * H);
  const line = new Float32Array(Math.max(W, H));
  for (let c = 0; c < 3; c++) {
    for (let y = 0; y < H; y++) {
      let sum = 0;
      for (let x = -radius; x <= radius; x++) sum += fb[(y * W + Math.min(W - 1, Math.max(0, x))) * 4 + c];
      for (let x = 0; x < W; x++) {
        line[x] = sum / size;
        sum += fb[(y * W + Math.min(W - 1, x + radius + 1)) * 4 + c] - fb[(y * W + Math.max(0, x - radius)) * 4 + c];
      }
      blur.set(line.subarray(0, W), y * W);
    }
    for (let x = 0; x < W; x++) {
      let sum = 0;
      for (let y = -radius; y <= radius; y++) sum += blur[Math.min(H - 1, Math.max(0, y)) * W + x];
      for (let y = 0; y < H; y++) {
        line[y] = sum / size;
        sum += blur[Math.min(H - 1, y + radius + 1) * W + x] - blur[Math.max(0, y - radius) * W + x];
      }
      for (let y = 0; y < H; y++) {
        const k = (y * W + x) * 4 + c;
        fb[k] *= Math.min(ceiling, Math.max(floor, (Math.max(0, fb[k]) / Math.max(1e-5, line[y])) ** amount));
      }
    }
  }
}

/**
 * Turns the linear HDR framebuffer (RGBA floats) into 8-bit sRGB.
 *
 * @param {Float32Array} fb RGBA floats
 * @param {object} [o]
 * @param {number} [o.exposure]
 * @param {number} [o.glare] share of light scattered by the lens
 * @param {number} [o.vignette] brightness lost at the image's corners
 * @param {number} [o.grain] standard deviation of film grain, in 8-bit steps
 * @param {number} [o.saturation]
 * @param {number} [o.toe] lifts (above 1) or deepens (below 1) shadows
 */
export function develop(fb, W, H, o = {}) {
  const { exposure = 1, glare: glareAmount = 0.05, vignette = 0.12, grain = 0.6, saturation = 1, toe = 1 } = o;
  const rgb = new Float32Array(W * H * 3);
  for (let i = 0, n = W * H; i < n; i++) {
    rgb[i * 3] = fb[i * 4];
    rgb[i * 3 + 1] = fb[i * 4 + 1];
    rgb[i * 3 + 2] = fb[i * 4 + 2];
  }
  if (glareAmount > 0) glare(rgb, W, H, glareAmount, 7);

  const output = new Uint8Array(W * H * 3);
  const [a, b, c, d, e, f, g, h, k] = ACES.in;
  const [oa, ob, oc, od, oe, of, og, oh, ok] = ACES.out;
  const halfDiag = Math.hypot(W / 2, H / 2);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const r2 = ((x + 0.5 - W / 2) ** 2 + (y + 0.5 - H / 2) ** 2) / (halfDiag * halfDiag);
      const v = exposure * (1 - vignette * r2 * r2 * 0.5 - vignette * r2 * 0.5);
      let R = rgb[i] * v;
      let G = rgb[i + 1] * v;
      let B = rgb[i + 2] * v;
      if (saturation !== 1) {
        const l = 0.2126 * R + 0.7152 * G + 0.0722 * B;
        R = Math.max(0, l + (R - l) * saturation);
        G = Math.max(0, l + (G - l) * saturation);
        B = Math.max(0, l + (B - l) * saturation);
      }
      const ir = a * R + b * G + c * B;
      const ig = d * R + e * G + f * B;
      const ib = g * R + h * G + k * B;
      const cr = curve(ir);
      const cg = curve(ig);
      const cb = curve(ib);
      let sr = linearToSrgb(oa * cr + ob * cg + oc * cb);
      let sg = linearToSrgb(od * cr + oe * cg + of * cb);
      let sb = linearToSrgb(og * cr + oh * cg + ok * cb);
      if (toe !== 1) {
        sr = sr ** toe;
        sg = sg ** toe;
        sb = sb ** toe;
      }
      // Film grain is monochrome and strongest in the mid-tones. Sum of two
      // hashes is triangular; four is close enough to Gaussian.
      const l = 0.3 * sr + 0.59 * sg + 0.11 * sb;
      const n =
        (pixelHash(x, y, 7) + pixelHash(x, y, 8) + pixelHash(x, y, 9) + pixelHash(x, y, 10) - 2) *
        1.73 *
        grain *
        (0.55 + 1.3 * l * (1 - l) * 2);
      // One dither value for all three channels: it breaks up banding just as well,
      // adds no colour noise, and lossless coding can subtract it out between channels.
      const t = pixelHash(x, y, 0) - 0.5;
      output[i] = dither(sr * 255 + n + t);
      output[i + 1] = dither(sg * 255 + n + t);
      output[i + 2] = dither(sb * 255 + n + t);
    }
  }
  return output;
}

function dither(value) {
  // With noise of one quantisation step already added, rounding cannot band.
  const q = Math.floor(value + 0.5);
  return q < 0 ? 0 : q > 255 ? 255 : q;
}
