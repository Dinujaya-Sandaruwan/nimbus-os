/**
 * Lumetri Color, Premiere's one-stop grade: Basic Correction, Creative
 * (a look LUT, then the finishing touches),
 * Curves, Color Wheels, HSL Secondary and Vignette, in that order, in one
 * pass.
 * White balance and exposure work in linear light; the rest on display
 * values, as a colourist's controls do.
 */
import type { EffectDef, FxContext, ParamDef, Values } from '../types';
import { bool, num, str, vec } from '../types';
import { lutTable } from './cube';
import { curvesInUse, curveTable, STRAIGHT, TABLE_SIZE } from './curves';
import { shader } from './glsl';

const WHITE = [1, 1, 1] as const;

const slider = (key: string, name: string, min = -100, max = 100, fallback = 0): ParamDef => ({
  key,
  name,
  kind: 'number',
  default: fallback,
  min,
  max,
  hardMin: min,
  hardMax: max,
});

const color = (key: string, name: string, fallback: readonly number[] = WHITE): ParamDef => ({
  key,
  name,
  kind: 'color',
  default: fallback,
});

const curve = (key: string, name: string, fallback: readonly number[] = []): ParamDef => ({
  key,
  name,
  kind: 'curve',
  default: fallback,
  hidden: true,
});

/** The settings in the order the Lumetri Color panel shows them, by section. */
export const LUMETRI_SECTIONS: readonly { title: string; params: readonly ParamDef[] }[] = [
  {
    title: 'Basic Correction',
    params: [
      slider('temperature', 'Temperature'),
      slider('tint', 'Tint'),
      { ...slider('exposure', 'Exposure', -5, 5), step: 0.1 },
      slider('contrast', 'Contrast'),
      slider('highlights', 'Highlights'),
      slider('shadows', 'Shadows'),
      slider('whites', 'Whites'),
      slider('blacks', 'Blacks'),
      slider('saturation', 'Saturation', 0, 200, 100),
      slider('vibrance', 'Vibrance'),
    ],
  },
  {
    title: 'Creative',
    params: [
      // The look, a .cube LUT kept as text (see cube.ts); the panel chooses it.
      { key: 'look', name: 'Look', kind: 'text', default: '', hidden: true },
      slider('lookIntensity', 'Intensity', 0, 200, 100),
      slider('faded', 'Faded Film', 0, 100),
      slider('sharpen', 'Sharpen'),
      color('shadowTint', 'Shadow Tint'),
      color('highlightTint', 'Highlight Tint'),
      slider('tintBalance', 'Tint Balance'),
    ],
  },
  {
    title: 'Curves',
    params: [
      curve('curveMaster', 'Master Curve', STRAIGHT),
      curve('curveRed', 'Red Curve', STRAIGHT),
      curve('curveGreen', 'Green Curve', STRAIGHT),
      curve('curveBlue', 'Blue Curve', STRAIGHT),
      curve('hueSat', 'Hue vs Saturation'),
      curve('hueHue', 'Hue vs Hue'),
      curve('hueLuma', 'Hue vs Luma'),
      curve('lumaSat', 'Luma vs Saturation'),
    ],
  },
  {
    title: 'Color Wheels',
    params: [
      color('shadowColor', 'Shadows'),
      slider('shadowLevel', 'Shadows Level'),
      color('midtoneColor', 'Midtones'),
      slider('midtoneLevel', 'Midtones Level'),
      color('highlightColor', 'Highlights'),
      slider('highlightLevel', 'Highlights Level'),
    ],
  },
  {
    title: 'HSL Secondary',
    params: [
      { key: 'hsl', name: 'HSL Secondary', kind: 'boolean', default: false },
      color('hslKey', 'Key Color', [1, 0, 0]),
      slider('hslRange', 'Hue Range', 0, 100, 10),
      slider('hslSoftness', 'Softness', 0, 100, 10),
      { key: 'hslHue', name: 'Hue Shift', kind: 'angle', default: 0 },
      slider('hslSaturation', 'Key Saturation', 0, 200, 100),
      slider('hslBrightness', 'Key Brightness'),
    ],
  },
  {
    title: 'Vignette',
    params: [
      { ...slider('vignette', 'Amount', -5, 5), step: 0.1 },
      slider('vignetteMidpoint', 'Midpoint', 0, 100, 50),
      slider('vignetteRoundness', 'Roundness'),
      slider('vignetteFeather', 'Feather', 0, 100, 50),
    ],
  },
];

const luma = (c: readonly number[]) =>
  0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);

/** How far a tint colour leans from grey: white, grey and black don't tint. */
function lean(c: readonly number[], strength: number): [number, number, number] {
  const l = luma(c);
  return [0, 1, 2].map((i) => ((c[i] ?? 0) - l) * strength) as [number, number, number];
}

/** RGB hue in turns, 0 for grey. */
export function hueOf(c: readonly number[]): number {
  const [r = 0, g = 0, b = 0] = c;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h / 6 + 1) % 1;
}

/** What the settings mean to the shader. */
export function lumetriUniforms(v: Values, aspect: number) {
  const look = lutTable(str(v, 'look'));
  const temperature = (num(v, 'temperature') / 100) * 0.35;
  const tint = (num(v, 'tint') / 100) * 0.3;
  // Warmer adds red and takes blue; positive tint leans magenta. Kept at the same brightness.
  const balance = [
    (1 + temperature) * (1 + tint / 2),
    1 - tint / 2,
    (1 - temperature) * (1 + tint / 2),
  ];
  const scale = 1 / luma(balance);
  return {
    u_balance: balance.map((b) => b * scale),
    u_exposure: 2 ** num(v, 'exposure'),
    u_contrast: 1 + num(v, 'contrast') / 100,
    u_highlights: (num(v, 'highlights') / 100) * 0.3,
    u_shadows: (num(v, 'shadows') / 100) * 0.3,
    u_white: 1 - (num(v, 'whites') / 100) * 0.25,
    u_black: -(num(v, 'blacks') / 100) * 0.15,
    u_saturation: num(v, 'saturation', 100) / 100,
    u_vibrance: num(v, 'vibrance') / 100,
    u_look: look !== null,
    u_lookSize: look?.size ?? 2,
    u_lookIntensity: num(v, 'lookIntensity', 100) / 100,
    u_faded: num(v, 'faded') / 100,
    u_sharpen: (num(v, 'sharpen') / 100) * 1.5,
    u_shadowTint: lean(vec(v, 'shadowTint', WHITE), 0.35),
    u_highlightTint: lean(vec(v, 'highlightTint', WHITE), 0.35),
    u_tintSplit: 0.5 + (num(v, 'tintBalance') / 100) * 0.35,
    u_wheelShadows: lean(vec(v, 'shadowColor', WHITE), 0.4),
    u_wheelMids: lean(vec(v, 'midtoneColor', WHITE), 0.4),
    u_wheelHighlights: lean(vec(v, 'highlightColor', WHITE), 0.4),
    u_wheelLevels: [
      (num(v, 'shadowLevel') / 100) * 0.3,
      (num(v, 'midtoneLevel') / 100) * 0.3,
      (num(v, 'highlightLevel') / 100) * 0.3,
    ],
    u_hsl: bool(v, 'hsl'),
    u_keyHue: hueOf(vec(v, 'hslKey', [1, 0, 0])),
    u_keyRange: (num(v, 'hslRange', 10) / 100) * 0.5,
    u_keySoft: (num(v, 'hslSoftness', 10) / 100) * 0.5,
    u_hslHue: num(v, 'hslHue') / 360,
    u_hslSaturation: num(v, 'hslSaturation', 100) / 100,
    u_hslBrightness: (num(v, 'hslBrightness') / 100) * 0.5,
    u_vignette: num(v, 'vignette') / 5,
    u_vignetteMid: 0.15 + (num(v, 'vignetteMidpoint', 50) / 100) * 0.9,
    u_vignetteRound: 0.5 + num(v, 'vignetteRoundness') / 200,
    u_vignetteFeather: 0.02 + (num(v, 'vignetteFeather', 50) / 100) * 0.9,
    u_aspect: aspect,
    u_curves: curvesInUse(v),
  };
}

const LUMETRI = shader(
  /* glsl */ `
uniform vec3 u_balance; uniform float u_exposure; uniform float u_contrast;
uniform float u_highlights; uniform float u_shadows; uniform float u_white; uniform float u_black;
uniform float u_saturation; uniform float u_vibrance;
uniform float u_faded; uniform float u_sharpen;
uniform vec3 u_shadowTint; uniform vec3 u_highlightTint; uniform float u_tintSplit;
uniform vec3 u_wheelShadows; uniform vec3 u_wheelMids; uniform vec3 u_wheelHighlights; uniform vec3 u_wheelLevels;
uniform bool u_hsl; uniform float u_keyHue; uniform float u_keyRange; uniform float u_keySoft;
uniform float u_hslHue; uniform float u_hslSaturation; uniform float u_hslBrightness;
uniform float u_vignette; uniform float u_vignetteMid; uniform float u_vignetteRound;
uniform float u_vignetteFeather; uniform float u_aspect;
uniform bool u_curves; uniform sampler2D u_input1;
uniform bool u_look; uniform float u_lookSize; uniform float u_lookIntensity; uniform sampler2D u_input2;
/** A baked curve's texel at level x (0 to 1) of row 0 (tone) or 1 (hue). */
vec4 curve(float x, float row) {
  return texture(u_input1, vec2((clamp(x, 0.0, 1.0) * ${String(TABLE_SIZE - 1)}.0 + 0.5) / ${String(TABLE_SIZE)}.0, (row + 0.5) / 2.0));
}
/** The look LUT's output for c: blue slices side by side, red across and green down each. */
vec3 look(vec3 c) {
  float n = u_lookSize;
  vec3 at = clamp(c, 0.0, 1.0) * (n - 1.0);
  float b0 = min(floor(at.b), n - 2.0);
  vec2 inSlice = vec2(at.r + 0.5, at.g + 0.5);
  vec3 lo = texture(u_input2, vec2(inSlice.x + b0 * n, inSlice.y) / vec2(n * n, n)).rgb;
  vec3 hi = texture(u_input2, vec2(inSlice.x + (b0 + 1.0) * n, inSlice.y) / vec2(n * n, n)).rgb;
  return mix(lo, hi, at.b - b0);
}
vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + 1e-10)), d / (q.x + 1e-10), q.x);
}
vec3 hsv2rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}`,
  /* glsl */ `
  vec2 p = pixel();
  vec4 src = texture(u_input, v_uv);
  vec3 c = straight(src);
  float a = src.a;
  if (u_sharpen != 0.0) {
    vec3 around = (straight(at(p + vec2(1.0, 0.0))) + straight(at(p - vec2(1.0, 0.0)))
      + straight(at(p + vec2(0.0, 1.0))) + straight(at(p - vec2(0.0, 1.0)))) * 0.25;
    c += (c - around) * u_sharpen;
  }
  // Basic Correction: white balance and exposure in linear light.
  vec3 lin = pow(max(c, 0.0), vec3(2.2)) * u_balance * u_exposure;
  c = pow(lin, vec3(1.0 / 2.2));
  c = (c - u_black) / max(u_white - u_black, 0.01);
  c = (c - 0.45) * u_contrast + 0.45;
  float l = luma(c);
  c += u_highlights * smoothstep(0.45, 1.0, l) + u_shadows * (1.0 - smoothstep(0.0, 0.55, l));
  l = luma(c);
  float spread = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
  c = mix(vec3(l), c, 1.0 + u_vibrance * (1.0 - clamp(spread, 0.0, 1.0)));
  c = mix(vec3(luma(c)), c, u_saturation);
  // Creative: the look, then the finishing touches.
  if (u_look) c = mix(c, look(c), u_lookIntensity);
  c = mix(c, 0.12 + c * 0.8, u_faded);
  l = clamp(luma(c), 0.0, 1.0);
  float lows = 1.0 - smoothstep(u_tintSplit - 0.3, u_tintSplit + 0.3, l);
  c += u_shadowTint * lows + u_highlightTint * (1.0 - lows);
  // Curves: master then each channel, then the hue curves by the colour's own hue.
  if (u_curves) {
    c = clamp(c, 0.0, 1.0);
    c = vec3(curve(c.r, 0.0).a, curve(c.g, 0.0).a, curve(c.b, 0.0).a);
    c = vec3(curve(c.r, 0.0).r, curve(c.g, 0.0).g, curve(c.b, 0.0).b);
    vec3 hsv = rgb2hsv(c);
    vec4 byHue = curve(hsv.x, 1.0);
    float byLuma = curve(luma(c), 1.0).a;
    // Greys have no hue, so the hue curves reach them only as far as they have colour.
    float colourful = smoothstep(0.0, 0.2, hsv.y);
    hsv.x = fract(hsv.x + (byHue.g - 0.5) * colourful);
    hsv.y = clamp(hsv.y * byHue.r * 2.0 * byLuma * 2.0, 0.0, 1.0);
    c = hsv2rgb(hsv) + (byHue.b - 0.5) * colourful;
  }
  // Color Wheels: shadows, midtones and highlights, each a tint and a level.
  float ws = (1.0 - l) * (1.0 - l);
  float wh = l * l;
  float wm = 1.0 - ws - wh;
  c += (u_wheelShadows + u_wheelLevels.x) * ws + (u_wheelMids + u_wheelLevels.y) * wm
    + (u_wheelHighlights + u_wheelLevels.z) * wh;
  // HSL Secondary: correct only the hues near the key.
  if (u_hsl) {
    vec3 hsv = rgb2hsv(clamp(c, 0.0, 1.0));
    float d = abs(fract(hsv.x - u_keyHue + 0.5) - 0.5);
    float key = (1.0 - smoothstep(u_keyRange, u_keyRange + u_keySoft + 0.0001, d))
      * smoothstep(0.04, 0.15, hsv.y);
    vec3 moved = hsv2rgb(vec3(fract(hsv.x + u_hslHue), clamp(hsv.y * u_hslSaturation, 0.0, 1.0),
      hsv.z)) + u_hslBrightness;
    c = mix(c, moved, key);
  }
  // Vignette: darker (or lighter) toward the edges.
  if (u_vignette != 0.0) {
    vec2 d = (v_uv - 0.5) * 2.0;
    d.x *= mix(1.0, u_aspect, u_vignetteRound);
    float r = length(d) / mix(1.4142, length(vec2(u_aspect, 1.0)), u_vignetteRound);
    float fall = smoothstep(u_vignetteMid - u_vignetteFeather * 0.5, u_vignetteMid + u_vignetteFeather * 0.5, r);
    c = u_vignette < 0.0 ? c * (1.0 + u_vignette * fall) : mix(c, vec3(1.0), u_vignette * fall);
  }
  outColor = premul(c, a);`,
);

/** A 1 × 1 stand-in while there's no look, so the shader always has a texture to bind. */
const NO_LOOK = new Float32Array([0, 0, 0, 1]);

function lookTable(fx: FxContext, encoded: string) {
  const look = lutTable(encoded);
  return look ? fx.table(look.data, look.size * look.size, look.size) : fx.table(NO_LOOK, 1, 1);
}

export const LUMETRI_EFFECTS: EffectDef[] = [
  {
    type: 'lumetri',
    name: 'Lumetri Color',
    category: 'video',
    group: 'Color Correction',
    params: LUMETRI_SECTIONS.flatMap((section) => section.params),
    render: (fx, input, v) =>
      fx.run(
        LUMETRI,
        [input, fx.table(curveTable(v), TABLE_SIZE, 2), lookTable(fx, str(v, 'look'))],
        lumetriUniforms(v, fx.width / fx.height),
      ),
  },
];
