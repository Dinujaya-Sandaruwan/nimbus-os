import { Color, type ColorRepresentation, ShaderMaterial, type Texture } from 'three';

import type { Daylight } from '@/intro/shared/render/daylight';

import { colorKeys, type Keys, levelKeys, outsideGain } from './windowViewKeys';

/** How one depth layer of the view is lit at night, at dusk and by day. */
export interface LayerLook {
  /** Light falling on the layer's lower part (multiplies its colours). */
  low: Keys<ColorRepresentation>;
  /** Light on its upper part: the sky's brightness, or the low sun on the roofs. */
  high: Keys<ColorRepresentation>;
  /** Where in the layer (0 bottom, 1 top) the light goes from low to high. */
  band: [number, number];
  /** Air between the window and the layer, and how thick it is. */
  haze: Keys<ColorRepresentation>;
  hazeAmount: Keys<number>;
  /** Share of the windows lit (each window has its own turn in the light map's alpha). */
  litShare: Keys<number>;
  /** How bright the lit windows are. */
  lightLevel: Keys<number>;
}

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const FRAGMENT = /* glsl */ `
  uniform sampler2D albedoMap;
  uniform sampler2D lightMap;
  uniform vec3 low;
  uniform vec3 high;
  uniform vec2 band;
  uniform vec3 haze;
  uniform float hazeAmount;
  uniform float litShare;
  uniform float lightLevel;
  uniform float gain;
  varying vec2 vUv;
  void main() {
    vec4 base = texture2D(albedoMap, vUv);
    if (base.a < 0.02) discard;
    vec4 lamp = texture2D(lightMap, vUv);
    // Each window's turn to switch on is in the light map's alpha. The step
    // is soft: seen at an angle, the map's mip levels blend neighbouring
    // turns, and a hard cut flipped whole runs of windows as the camera moved.
    float on = 1.0 - smoothstep(litShare - 0.03, litShare + 0.03, lamp.a);
    vec3 color = base.rgb * mix(low, high, smoothstep(band.x, band.y, vUv.y));
    color = mix(color, haze, hazeAmount);
    color += lamp.rgb * on * lightLevel * (1.0 - hazeAmount * 0.6);
    gl_FragColor = vec4(color * gain, base.a);
  }`;

/**
 * Material for one flat layer of the view (trees, the street, the skyline).
 * Its colours are painted once in flat light and lit here for the time of
 * day, with lit windows from a second map that switch on one by one at dusk.
 */
export function layerMaterial(
  albedo: Texture,
  lights: Texture,
  look: LayerLook,
): { material: ShaderMaterial; daylight: Daylight } {
  const low = colorKeys(look.low);
  const high = colorKeys(look.high);
  const haze = colorKeys(look.haze);
  const hazeAmount = levelKeys(look.hazeAmount);
  const litShare = levelKeys(look.litShare);
  const lightLevel = levelKeys(look.lightLevel);
  const uniforms = {
    albedoMap: { value: albedo },
    lightMap: { value: lights },
    low: { value: new Color() },
    high: { value: new Color() },
    band: { value: look.band },
    haze: { value: new Color() },
    hazeAmount: { value: 0 },
    litShare: { value: 0 },
    lightLevel: { value: 0 },
    gain: { value: 1 },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    transparent: true,
    depthWrite: false,
  });
  return {
    material,
    daylight: (t) => {
      low(t, uniforms.low.value);
      high(t, uniforms.high.value);
      haze(t, uniforms.haze.value);
      uniforms.hazeAmount.value = hazeAmount(t);
      uniforms.litShare.value = litShare(t);
      uniforms.lightLevel.value = lightLevel(t);
      uniforms.gain.value = outsideGain(t);
    },
  };
}
