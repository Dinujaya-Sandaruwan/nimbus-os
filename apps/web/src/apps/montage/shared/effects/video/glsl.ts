/**
 * GLSL the video effects share. Targets hold premultiplied colour, so
 * colour effects work on straight colour and premultiply again after.
 */
import type { Target } from '../../render/compositor';
import { PASS_HEADER } from '../../render/compositor';
import type { FxContext } from '../types';

export const HELPERS = /* glsl */ `
vec3 straight(vec4 c) { return c.a > 0.0 ? c.rgb / c.a : vec3(0.0); }
vec4 premul(vec3 rgb, float a) { return vec4(clamp(rgb, 0.0, 1.0) * a, a); }
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
/** The pixel this fragment covers, top left at 0. */
vec2 pixel() { return v_uv * u_size; }
vec4 at(vec2 px) { return texture(u_input, px / u_size); }
/** Transparent outside the picture. */
vec4 inside(vec2 px) {
  vec2 uv = px / u_size;
  return any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0))) ? vec4(0.0) : texture(u_input, uv);
}
`;

/** A whole-picture pass with the helpers. */
export function shader(uniforms: string, body: string): string {
  return `${PASS_HEADER}${HELPERS}${uniforms}\nvoid main() {\n${body}\n}\n`;
}

/**
 * A pass that changes each pixel's straight colour `c` (and alpha `a`)
 * on its own.
 */
export function colorShader(uniforms: string, body: string): string {
  return shader(
    uniforms,
    `vec4 src = texture(u_input, v_uv);
     vec3 c = straight(src);
     float a = src.a;
     ${body}
     outColor = premul(c, a);`,
  );
}

const BLUR = shader(
  /* glsl */ `
uniform vec2 u_dir;
uniform float u_sigma;
uniform float u_step;
uniform bool u_repeat;
vec4 tap(vec2 px) { return u_repeat ? at(px) : inside(px); }`,
  /* glsl */ `
  vec2 p = pixel();
  vec4 sum = texture(u_input, v_uv);
  float total = 1.0;
  for (int i = 1; i <= 48; i++) {
    float x = float(i) * u_step;
    if (x > u_sigma * 3.0) break;
    float w = exp(-x * x / (2.0 * u_sigma * u_sigma));
    sum += (tap(p + u_dir * x) + tap(p - u_dir * x)) * w;
    total += 2.0 * w;
  }
  outColor = sum / total;`,
);

/**
 * A Gaussian blur of `radius` target pixels (about three deviations),
 * across, down or both. Past the picture it repeats the edge pixels or
 * fades to transparent.
 */
export function blur(
  fx: FxContext,
  input: Target,
  radius: number,
  options: { horizontal?: boolean; vertical?: boolean; repeatEdges?: boolean } = {},
): Target {
  const { horizontal = true, vertical = true, repeatEdges = false } = options;
  if (radius < 0.5) return input;
  const sigma = radius / 3;
  // At most 48 taps a side; wider blurs space them out.
  const step = Math.max(1, (sigma * 3) / 48);
  let result = input;
  const uniforms = { u_sigma: sigma, u_step: step, u_repeat: repeatEdges };
  if (horizontal) result = fx.run(BLUR, [result], { ...uniforms, u_dir: [1, 0] });
  if (vertical) result = fx.run(BLUR, [result], { ...uniforms, u_dir: [0, 1] });
  return result;
}

/** Draws `top` (premultiplied) over `base`. */
export const OVER = shader(
  'uniform sampler2D u_input1;',
  `vec4 base = texture(u_input, v_uv);
   vec4 top = texture(u_input1, v_uv);
   outColor = top + base * (1.0 - top.a);`,
);

/** Mixes the original (u_input) with the changed picture (u_input1) by u_amount. */
export const MIX = shader(
  'uniform sampler2D u_input1; uniform float u_amount;',
  'outColor = mix(texture(u_input, v_uv), texture(u_input1, v_uv), u_amount);',
);

export function rgb(value: readonly number[]): [number, number, number] {
  return [value[0] ?? 0, value[1] ?? 0, value[2] ?? 0];
}
