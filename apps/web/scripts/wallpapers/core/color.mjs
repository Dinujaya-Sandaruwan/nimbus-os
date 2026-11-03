// Small colour and interpolation helpers shared by the scenes. All colours are
// linear light unless a name says otherwise.

export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const mix = (a, b, t) => a + (b - a) * t;

export function smoothstep(a, b, x) {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** Polynomial smooth maximum: rounds the valley where two surfaces meet. */
export function smax(a, b, k) {
  const h = clamp01(0.5 + (0.5 * (a - b)) / k);
  return b + (a - b) * h + k * h * (1 - h);
}

export function smin(a, b, k) {
  const h = clamp01(0.5 + (0.5 * (b - a)) / k);
  return b + (a - b) * h - k * h * (1 - h);
}

/** Turns an sRGB hex colour into linear [r, g, b]. */
export function hexToLinear(hex) {
  const v = parseInt(hex.replace('#', ''), 16);
  const decode = (c) => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return [decode((v >> 16) & 255), decode((v >> 8) & 255), decode(v & 255)];
}

const planck = (lambda, T) => 1 / (lambda ** 5 * (Math.exp(0.014388 / (lambda * T)) - 1));

/**
 * Colour of a black body: Planck's law sampled at the wavelengths of the
 * primaries, in absolute terms so that hotter really is much brighter. Divide by
 * a reference temperature's green channel to set the exposure.
 */
export function blackbody(T, out) {
  out[0] = planck(611e-9, T);
  out[1] = planck(549e-9, T);
  out[2] = planck(464e-9, T);
  return out;
}

/** Star-like colour with brightness divided out, so green is 1. */
export function kelvinTint(T) {
  const c = blackbody(T, [0, 0, 0]);
  return [c[0] / c[1], 1, c[2] / c[1]];
}
