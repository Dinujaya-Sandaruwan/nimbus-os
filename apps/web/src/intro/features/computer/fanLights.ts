import { type MeshBasicMaterial, MeshStandardMaterial } from 'three';

import { markLive } from '@/intro/shared/render/materials';

/** Radius of the round duct the blades turn in. */
export const DUCT = 0.0572;
/** The frosted ring in the mouth of the duct, and the smaller one round the hub, in metres from the axis. */
export const RIM_RING = { inner: DUCT - 0.0062, outer: DUCT - 0.0006 };
export const HUB_RING = { inner: 0.0187, outer: 0.0212 };

/** Addressable LEDs behind each ring. */
const RIM_LEDS = 18;
const HUB_LEDS = 8;
/** The hub ring is a smaller strip of the same LEDs, so it gives less light. */
const HUB_LEVEL = 0.55;
/** How dark a ring gets between two LEDs: the diffuser hides them, not quite. */
const BETWEEN_LEDS = 0.7;
/** How far the hottest line of a ring goes towards white. Saturated LEDs blow out at their brightest. */
const HOT_WHITE = 0.3;

const glsl = (value: number): string => value.toFixed(5);
const middle = ({ inner, outer }: { inner: number; outer: number }): string =>
  glsl((inner + outer) / 2);
const width = ({ inner, outer }: { inner: number; outer: number }): string =>
  glsl((outer - inner) / 2);

const COMMON = /* glsl */ `
  varying vec2 vLedAt;
  uniform float uLedHue;
  const float LED_TAU = 6.28318530718;
  /** One turn of the colour wheel, in the pure mixes an RGB LED makes. */
  vec3 ledColour(vec2 at) {
    float hue = uLedHue + atan(at.y, at.x) / LED_TAU;
    return clamp(abs(fract(hue + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
  }
`;

function passPosition(shader: { vertexShader: string }): void {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vLedAt;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLedAt = position.xy;');
}

const RING_LIGHT = /* glsl */ `
  uniform float uLedLevel;
  vec3 ledRing(vec2 at) {
    float r = length(at);
    bool hub = r < ${glsl((HUB_RING.outer + RIM_RING.inner) / 2)};
    float across = abs(r - (hub ? ${middle(HUB_RING)} : ${middle(RIM_RING)}))
      / (hub ? ${width(HUB_RING)} : ${width(RIM_RING)});
    float core = 1.0 - clamp(across, 0.0, 1.0);
    core = core * core * (3.0 - 2.0 * core);
    float beads = hub ? ${glsl(HUB_LEDS)} : ${glsl(RIM_LEDS)};
    float wave = 0.5 + 0.5 * cos(atan(at.y, at.x) * beads);
    float swell = mix(${glsl(BETWEEN_LEDS)}, 1.0, wave * wave);
    vec3 colour = mix(ledColour(at), vec3(1.0), ${glsl(HOT_WHITE)} * core * wave);
    return colour * uLedLevel * swell * (0.3 + 0.7 * core) * (hub ? ${glsl(HUB_LEVEL)} : 1.0);
  }
`;

/**
 * A fan's ARGB light, all of it one running colour wheel, as on the real thing:
 * every LED round a ring is a step along the wheel and the colours chase round.
 * The rings are frosted plastic that shows the LEDs behind it as faint swells,
 * hottest along their middle. `glow` is the light they throw on the blades and
 * frame, each part of it the colour of the LEDs beside it. No new shader is
 * needed when these change, so the press costs nothing to draw.
 */
export function createFanLight(glow: MeshBasicMaterial) {
  const hue = { value: 0 };
  const level = { value: 0 };
  const ring = markLive(
    new MeshStandardMaterial({ color: '#17181b', roughness: 0.85, metalness: 0 }),
  );
  ring.onBeforeCompile = (shader) => {
    shader.uniforms.uLedHue = hue;
    shader.uniforms.uLedLevel = level;
    passPosition(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}\n${RING_LIGHT}`)
      .replace(
        '#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance = ledRing(vLedAt);',
      );
  };
  ring.customProgramCacheKey = () => 'fan-ring-light';

  glow.onBeforeCompile = (shader) => {
    shader.uniforms.uLedHue = hue;
    passPosition(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${COMMON}`)
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb *= ledColour(vLedAt);',
      );
  };
  glow.customProgramCacheKey = () => 'fan-thrown-light';

  return {
    ring,
    /** `turn` is where the wheel stands, in turns; `ringLevel` and `glowLevel` how bright each is drawn. */
    paint(turn: number, ringLevel: number, glowLevel: number): void {
      hue.value = turn;
      level.value = ringLevel;
      glow.color.setScalar(glowLevel);
    },
  };
}

export type FanLight = ReturnType<typeof createFanLight>;
