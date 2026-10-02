/**
 * Premiere's blend modes, as the Opacity effect lists them, and the GLSL
 * that mixes a layer onto what's below it. Colours are blended straight
 * (not premultiplied) and composited with the W3C compositing formula.
 */

export interface BlendMode {
  id: string;
  label: string;
}

/** In menu order, in the groups the menu separates. */
export const BLEND_MODE_GROUPS: BlendMode[][] = [
  [
    { id: 'normal', label: 'Normal' },
    { id: 'dissolve', label: 'Dissolve' },
  ],
  [
    { id: 'darken', label: 'Darken' },
    { id: 'multiply', label: 'Multiply' },
    { id: 'color-burn', label: 'Color Burn' },
    { id: 'linear-burn', label: 'Linear Burn' },
    { id: 'darker-color', label: 'Darker Color' },
  ],
  [
    { id: 'lighten', label: 'Lighten' },
    { id: 'screen', label: 'Screen' },
    { id: 'color-dodge', label: 'Color Dodge' },
    { id: 'linear-dodge', label: 'Linear Dodge (Add)' },
    { id: 'lighter-color', label: 'Lighter Color' },
  ],
  [
    { id: 'overlay', label: 'Overlay' },
    { id: 'soft-light', label: 'Soft Light' },
    { id: 'hard-light', label: 'Hard Light' },
    { id: 'vivid-light', label: 'Vivid Light' },
    { id: 'linear-light', label: 'Linear Light' },
    { id: 'pin-light', label: 'Pin Light' },
    { id: 'hard-mix', label: 'Hard Mix' },
  ],
  [
    { id: 'difference', label: 'Difference' },
    { id: 'exclusion', label: 'Exclusion' },
    { id: 'subtract', label: 'Subtract' },
    { id: 'divide', label: 'Divide' },
  ],
  [
    { id: 'hue', label: 'Hue' },
    { id: 'saturation', label: 'Saturation' },
    { id: 'color', label: 'Color' },
    { id: 'luminosity', label: 'Luminosity' },
  ],
];

export const BLEND_MODES: BlendMode[] = BLEND_MODE_GROUPS.flat();

/** The number the blend shader knows a mode by; unknown modes blend normally. */
export function blendIndex(id: string): number {
  return Math.max(
    0,
    BLEND_MODES.findIndex((m) => m.id === id),
  );
}

/** Fragment shader: `u_base` under `u_layer`, mixed by `i_mode` at `u_opacity`. */
export const BLEND_SHADER = /* glsl */ `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;
uniform sampler2D u_base;
uniform sampler2D u_layer;
uniform int i_mode;
uniform float u_opacity;

float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
vec3 clipColor(vec3 c) {
  float l = lum(c);
  float n = min(min(c.r, c.g), c.b);
  float x = max(max(c.r, c.g), c.b);
  if (n < 0.0) c = l + (c - l) * l / max(l - n, 1e-5);
  if (x > 1.0) c = l + (c - l) * (1.0 - l) / max(x - l, 1e-5);
  return c;
}
vec3 setLum(vec3 c, float l) { return clipColor(c + (l - lum(c))); }
float sat(vec3 c) { return max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b); }
vec3 setSat(vec3 c, float s) {
  float n = min(min(c.r, c.g), c.b);
  float x = max(max(c.r, c.g), c.b);
  return x > n ? (c - n) * s / (x - n) : vec3(0.0);
}
float softLight(float b, float s) {
  float d = b <= 0.25 ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b);
  return s <= 0.5 ? b - (1.0 - 2.0 * s) * b * (1.0 - b) : b + (2.0 * s - 1.0) * (d - b);
}
float burn(float b, float s) { return b >= 1.0 ? 1.0 : s <= 0.0 ? 0.0 : 1.0 - min(1.0, (1.0 - b) / s); }
float dodge(float b, float s) { return b <= 0.0 ? 0.0 : s >= 1.0 ? 1.0 : min(1.0, b / (1.0 - s)); }
float hardLight(float b, float s) { return s <= 0.5 ? b * 2.0 * s : 1.0 - (1.0 - b) * (1.0 - (2.0 * s - 1.0)); }
float vivid(float b, float s) { return s <= 0.5 ? burn(b, 2.0 * s) : dodge(b, 2.0 * s - 1.0); }
float pin(float b, float s) { return s <= 0.5 ? min(b, 2.0 * s) : max(b, 2.0 * s - 1.0); }

vec3 blend(vec3 b, vec3 s, int mode) {
  switch (mode) {
    case 2: return min(b, s);
    case 3: return b * s;
    case 4: return vec3(burn(b.r, s.r), burn(b.g, s.g), burn(b.b, s.b));
    case 5: return max(b + s - 1.0, 0.0);
    case 6: return lum(s) < lum(b) ? s : b;
    case 7: return max(b, s);
    case 8: return b + s - b * s;
    case 9: return vec3(dodge(b.r, s.r), dodge(b.g, s.g), dodge(b.b, s.b));
    case 10: return min(b + s, 1.0);
    case 11: return lum(s) > lum(b) ? s : b;
    case 12: return vec3(hardLight(s.r, b.r), hardLight(s.g, b.g), hardLight(s.b, b.b));
    case 13: return vec3(softLight(b.r, s.r), softLight(b.g, s.g), softLight(b.b, s.b));
    case 14: return vec3(hardLight(b.r, s.r), hardLight(b.g, s.g), hardLight(b.b, s.b));
    case 15: return vec3(vivid(b.r, s.r), vivid(b.g, s.g), vivid(b.b, s.b));
    case 16: return clamp(b + 2.0 * s - 1.0, 0.0, 1.0);
    case 17: return vec3(pin(b.r, s.r), pin(b.g, s.g), pin(b.b, s.b));
    case 18: return step(1.0, b + s);
    case 19: return abs(b - s);
    case 20: return b + s - 2.0 * b * s;
    case 21: return max(b - s, 0.0);
    case 22: return min(b / max(s, 1e-5), 1.0);
    case 23: return setLum(setSat(s, sat(b)), lum(b));
    case 24: return setLum(setSat(b, sat(s)), lum(b));
    case 25: return setLum(s, lum(b));
    case 26: return setLum(b, lum(s));
    default: return s;
  }
}

float noise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec4 base = texture(u_base, v_uv);
  vec4 layer = texture(u_layer, v_uv);
  float as = layer.a * u_opacity;
  if (i_mode == 1) {
    // Dissolve: each pixel is either all layer or all base, by chance.
    as = noise(gl_FragCoord.xy) < as ? 1.0 : 0.0;
    as *= step(0.001, layer.a);
  }
  float ab = base.a;
  vec3 cs = layer.a > 0.0 ? layer.rgb / layer.a : vec3(0.0);
  vec3 cb = ab > 0.0 ? base.rgb / ab : vec3(0.0);
  vec3 mixed = (1.0 - ab) * cs + ab * clamp(blend(cb, cs, i_mode), 0.0, 1.0);
  outColor = vec4(as * mixed + ab * cb * (1.0 - as), as + ab * (1.0 - as));
}
`;
