/**
 * Premiere's video transitions as GPU passes. Each reads the picture
 * going out (`u_input`) and the one coming in (`u_input1`), both the size
 * of the sequence, and mixes them `u_progress` of the way through.
 * Pictures are premultiplied, so mixing them straight is correct.
 */
import type { ParamDef, Values } from '../effects/types';
import { num, str, vec } from '../effects/types';
import { PASS_HEADER } from '../render/compositor';
import type { TransitionDef } from './types';

const HELPERS = /* glsl */ `
uniform sampler2D u_input1;
uniform float u_progress;
bool within(vec2 uv) { return all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0))); }
vec4 outAt(vec2 uv) { return within(uv) ? texture(u_input, uv) : vec4(0.0); }
vec4 inAt(vec2 uv) { return within(uv) ? texture(u_input1, uv) : vec4(0.0); }
`;

/** Wipes and irises: an edge between the pictures, softened and outlined. */
const EDGE = /* glsl */ `
uniform float u_feather;
uniform float u_border;
uniform vec3 u_borderColor;
/** The picture coming in where \`d\` (target pixels from the edge) is below 0. */
vec4 edge(float d) {
  float t = clamp(0.5 - d / max(u_feather, 1.0), 0.0, 1.0);
  vec4 c = mix(outAt(v_uv), inAt(v_uv), t);
  if (u_border > 0.0) c = mix(c, vec4(u_borderColor, 1.0), clamp(u_border * 0.5 + 0.5 - abs(d), 0.0, 1.0));
  return c;
}
/** How far past the frame an edge travels, so it's fully gone at either end. */
float reach() { return u_feather * 0.5 + u_border + 1.0; }
`;

function transition(uniforms: string, body: string, edge = false): string {
  return `${PASS_HEADER}${HELPERS}${edge ? EDGE : ''}${uniforms}
void main() {
  float p = u_progress;
  vec2 px = v_uv * u_size;
${body}
}
`;
}

const DIRECTIONS = [
  { value: 'west', label: 'From West to East', vector: [1, 0] },
  { value: 'east', label: 'From East to West', vector: [-1, 0] },
  { value: 'north', label: 'From North to South', vector: [0, 1] },
  { value: 'south', label: 'From South to North', vector: [0, -1] },
] as const;

const DIAGONALS = [
  {
    value: 'northwest',
    label: 'From North West to South East',
    vector: [Math.SQRT1_2, Math.SQRT1_2],
  },
  {
    value: 'northeast',
    label: 'From North East to South West',
    vector: [-Math.SQRT1_2, Math.SQRT1_2],
  },
  {
    value: 'southwest',
    label: 'From South West to North East',
    vector: [Math.SQRT1_2, -Math.SQRT1_2],
  },
  {
    value: 'southeast',
    label: 'From South East to North West',
    vector: [-Math.SQRT1_2, -Math.SQRT1_2],
  },
] as const;

const ALL_DIRECTIONS = [...DIRECTIONS, ...DIAGONALS];

function direction(options: readonly { value: string; label: string }[]): ParamDef {
  return {
    key: 'direction',
    name: 'Direction',
    kind: 'choice',
    default: 'west',
    options: options.map(({ value, label }) => ({ value, label })),
  };
}

/** Which way the picture coming in travels, as a unit vector (y down). */
function travel(values: Values): readonly number[] {
  const found = ALL_DIRECTIONS.find((d) => d.value === str(values, 'direction', 'west'));
  return found?.vector ?? [1, 0];
}

const ORIENTATION: ParamDef = {
  key: 'orientation',
  name: 'Orientation',
  kind: 'choice',
  default: 'vertical',
  options: [
    { value: 'vertical', label: 'Vertical' },
    { value: 'horizontal', label: 'Horizontal' },
  ],
};

const vertical = (values: Values) => str(values, 'orientation', 'vertical') === 'vertical';

const EDGE_PARAMS: readonly ParamDef[] = [
  {
    key: 'feather',
    name: 'Feather',
    kind: 'number',
    default: 0,
    min: 0,
    max: 200,
    hardMin: 0,
    step: 1,
    unit: 'px',
    animatable: false,
  },
  {
    key: 'border',
    name: 'Border Width',
    kind: 'number',
    default: 0,
    min: 0,
    max: 50,
    hardMin: 0,
    step: 1,
    unit: 'px',
    animatable: false,
  },
  {
    key: 'borderColor',
    name: 'Border Color',
    kind: 'color',
    default: [0, 0, 0],
    animatable: false,
  },
];

const CENTER: ParamDef = {
  key: 'center',
  name: 'Center',
  kind: 'point',
  default: (c) => [c.sequenceWidth / 2, c.sequenceHeight / 2],
  animatable: false,
};

function edgeUniforms(values: Values, scale: number) {
  return {
    u_feather: num(values, 'feather') * scale,
    u_border: num(values, 'border') * scale,
    u_borderColor: vec(values, 'borderColor', [0, 0, 0]),
  };
}

/** An iris: the picture coming in grows out of the centre in a shape. */
function iris(type: string, name: string, shape: string): TransitionDef {
  return {
    type,
    name,
    category: 'video',
    group: 'Iris',
    params: [CENTER, ...EDGE_PARAMS],
    shader: transition(
      'uniform vec2 u_center;',
      `vec2 d = abs(px - u_center);
  vec2 e = max(u_center, u_size - u_center);
  float size = min(e.x, e.y);
  ${shape}
  float grow = mix(-reach() / size, 1.0 + reach() / size, p);
  outColor = edge((r - grow) * size);`,
      true,
    ),
    uniforms: (values, scale) => {
      const [x = 0, y = 0] = vec(values, 'center', [0, 0]);
      return { u_center: [x * scale, y * scale], ...edgeUniforms(values, scale) };
    },
  };
}

const DIP =
  'outColor = p < 0.5 ? mix(outAt(v_uv), u_color, p * 2.0) : mix(u_color, inAt(v_uv), p * 2.0 - 1.0);';

export const VIDEO_TRANSITIONS: readonly TransitionDef[] = [
  {
    type: 'cross-dissolve',
    name: 'Cross Dissolve',
    category: 'video',
    group: 'Dissolve',
    params: [],
    shader: transition('', 'outColor = mix(outAt(v_uv), inAt(v_uv), p);'),
  },
  {
    type: 'additive-dissolve',
    name: 'Additive Dissolve',
    category: 'video',
    group: 'Dissolve',
    params: [],
    shader: transition(
      '',
      'outColor = min(outAt(v_uv) * min(1.0, 2.0 - 2.0 * p) + inAt(v_uv) * min(1.0, 2.0 * p), vec4(1.0));',
    ),
  },
  {
    type: 'film-dissolve',
    name: 'Film Dissolve',
    category: 'video',
    group: 'Dissolve',
    params: [],
    // Mixes in linear light, as film exposures add up.
    shader: transition(
      '',
      `vec4 a = outAt(v_uv);
  vec4 b = inAt(v_uv);
  vec3 lin = mix(pow(a.rgb, vec3(2.2)), pow(b.rgb, vec3(2.2)), p);
  outColor = vec4(pow(lin, vec3(1.0 / 2.2)), mix(a.a, b.a, p));`,
    ),
  },
  {
    type: 'dip-to-black',
    name: 'Dip to Black',
    category: 'video',
    group: 'Dissolve',
    params: [],
    shader: transition('const vec4 u_color = vec4(0.0, 0.0, 0.0, 1.0);', DIP),
  },
  {
    type: 'dip-to-white',
    name: 'Dip to White',
    category: 'video',
    group: 'Dissolve',
    params: [],
    shader: transition('const vec4 u_color = vec4(1.0);', DIP),
  },
  {
    type: 'push',
    name: 'Push',
    category: 'video',
    group: 'Slide',
    params: [direction(DIRECTIONS)],
    shader: transition(
      'uniform vec2 u_travel;',
      `vec2 a = v_uv - u_travel * p;
  outColor = within(a) ? outAt(a) : inAt(v_uv + u_travel * (1.0 - p));`,
    ),
    uniforms: (values) => ({ u_travel: travel(values) }),
  },
  {
    type: 'slide',
    name: 'Slide',
    category: 'video',
    group: 'Slide',
    params: [direction(DIRECTIONS)],
    shader: transition(
      'uniform vec2 u_travel;',
      `vec2 b = v_uv + u_travel * (1.0 - p);
  outColor = within(b) ? inAt(b) : outAt(v_uv);`,
    ),
    uniforms: (values) => ({ u_travel: travel(values) }),
  },
  {
    type: 'split',
    name: 'Split',
    category: 'video',
    group: 'Slide',
    params: [ORIENTATION],
    // The picture going out splits down the middle and its halves slide apart.
    shader: transition(
      'uniform bool u_vertical;',
      `float x = u_vertical ? v_uv.x : v_uv.y;
  float open = p * 0.5;
  float source = x < 0.5 - open ? x + open : x > 0.5 + open ? x - open : -1.0;
  vec2 uv = u_vertical ? vec2(source, v_uv.y) : vec2(v_uv.x, source);
  outColor = source < 0.0 ? inAt(v_uv) : outAt(uv);`,
    ),
    uniforms: (values) => ({ u_vertical: vertical(values) }),
  },
  {
    type: 'wipe',
    name: 'Wipe',
    category: 'video',
    group: 'Wipe',
    params: [direction(ALL_DIRECTIONS), ...EDGE_PARAMS],
    shader: transition(
      'uniform vec2 u_travel;',
      `float c1 = dot(vec2(u_size.x, 0.0), u_travel);
  float c2 = dot(vec2(0.0, u_size.y), u_travel);
  float c3 = dot(u_size, u_travel);
  float low = min(min(0.0, c1), min(c2, c3));
  float high = max(max(0.0, c1), max(c2, c3));
  outColor = edge(dot(px, u_travel) - mix(low - reach(), high + reach(), p));`,
      true,
    ),
    uniforms: (values, scale) => ({ u_travel: travel(values), ...edgeUniforms(values, scale) }),
  },
  {
    type: 'barn-doors',
    name: 'Barn Doors',
    category: 'video',
    group: 'Wipe',
    params: [ORIENTATION, ...EDGE_PARAMS],
    shader: transition(
      'uniform bool u_vertical;',
      `float half_ = (u_vertical ? u_size.x : u_size.y) * 0.5;
  float along = u_vertical ? px.x : px.y;
  outColor = edge(abs(along - half_) - mix(-reach(), half_ + reach(), p));`,
      true,
    ),
    uniforms: (values, scale) => ({ u_vertical: vertical(values), ...edgeUniforms(values, scale) }),
  },
  {
    type: 'clock-wipe',
    name: 'Clock Wipe',
    category: 'video',
    group: 'Wipe',
    params: [CENTER, ...EDGE_PARAMS],
    shader: transition(
      'uniform vec2 u_center;',
      `vec2 d = px - u_center;
  float turn = atan(d.x, -d.y) / 6.2831853;
  if (turn < 0.0) turn += 1.0;
  float radius = max(length(d), 1.0);
  outColor = p >= 1.0 ? inAt(v_uv) : edge((turn - p) * radius * 6.2831853);`,
      true,
    ),
    uniforms: (values, scale) => {
      const [x = 0, y = 0] = vec(values, 'center', [0, 0]);
      return { u_center: [x * scale, y * scale], ...edgeUniforms(values, scale) };
    },
  },
  iris('iris-box', 'Iris Box', 'float r = max(d.x / e.x, d.y / e.y);'),
  iris('iris-cross', 'Iris Cross', 'float r = min(d.x / e.x, d.y / e.y);'),
  iris('iris-diamond', 'Iris Diamond', 'float r = (d.x / e.x + d.y / e.y) * 0.5;'),
  iris('iris-round', 'Iris Round', 'float r = length(d) / length(e);'),
  {
    type: 'cross-zoom',
    name: 'Cross Zoom',
    category: 'video',
    group: 'Zoom',
    params: [],
    // Zooms into the picture going out, then out of the one coming in, blurred with speed.
    shader: transition(
      '',
      `float zoom = 1.0 + 3.0 * (1.0 - abs(p * 2.0 - 1.0));
  float streak = (zoom - 1.0) * 0.015;
  vec4 a = vec4(0.0);
  vec4 b = vec4(0.0);
  for (int i = 0; i < 16; i++) {
    float s = zoom * (1.0 + streak * float(i) / 15.0);
    vec2 uv = 0.5 + (v_uv - 0.5) / s;
    a += outAt(uv);
    b += inAt(uv);
  }
  outColor = mix(a, b, smoothstep(0.45, 0.55, p)) / 16.0;`,
    ),
  },
];
