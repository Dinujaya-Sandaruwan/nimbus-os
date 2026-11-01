import {
  AdditiveBlending,
  Color,
  type Mesh,
  type Object3D,
  PlaneGeometry,
  type ShaderMaterial,
  Vector2,
} from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

import { type Daylight, lerp3 } from '@/intro/shared/render/daylight';
import { MIRROR_LAYER } from '@/intro/shared/render/mirrorLayer';
import { keepApart } from '@/intro/shared/render/staticBatch';

/** Share of the room the glass gives back looking straight at it: four faces of double glazing. */
const FACING = 0.16;
/** Reflection resolution against the screen's: glass blurs it a little anyway. */
const RESOLUTION = 0.5;
/**
 * Coverage samples per mirror texel. Lit slivers in the mirror (the monitor's
 * screen seen edge on, case LEDs, fairy bulbs) are thinner than a texel, and
 * with two samples they were either caught or missed outright, so they blinked
 * on and off as the camera crept. Four catch a share of them every frame.
 */
const SAMPLES = 4;

const SHADER = {
  name: 'WindowReflection',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    strength: { value: 0 },
    texel: { value: new Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vView;
    varying vec3 vNormal;
    void main() {
      vUv = textureMatrix * vec4(position, 1.0);
      vec4 viewPosition = modelViewMatrix * vec4(position, 1.0);
      vView = -viewPosition.xyz;
      vNormal = normalMatrix * vec3(0.0, 0.0, 1.0);
      gl_Position = projectionMatrix * viewPosition;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float strength;
    uniform vec2 texel;
    varying vec4 vUv;
    varying vec3 vView;
    varying vec3 vNormal;
    // One bilinear tap, weighted down the brighter it is (Karis), so a single
    // lit texel can't outweigh the dimmer ones round it.
    vec3 tap(vec2 uv, inout float total) {
      vec3 c = texture2D(tDiffuse, uv).rgb;
      float weight = 1.0 / (1.0 + max(c.r, max(c.g, c.b)));
      total += weight;
      return c * weight;
    }
    void main() {
      // Glass reflects more the more obliquely it is seen (Schlick).
      float facing = abs(dot(normalize(vNormal), normalize(vView)));
      float fresnel = ${FACING.toFixed(2)} + (1.0 - ${FACING.toFixed(2)}) * pow(1.0 - facing, 5.0);
      // Four taps half a texel apart (a 3x3 texel tent) instead of one: a
      // highlight slipping across a texel edge fades between them rather than
      // jumping, and an isolated bright texel stays a faint speck.
      vec2 uv = vUv.xy / vUv.w;
      float total = 0.0;
      vec3 room = tap(uv + vec2(-0.5, -0.5) * texel, total)
        + tap(uv + vec2(0.5, -0.5) * texel, total)
        + tap(uv + vec2(-0.5, 0.5) * texel, total)
        + tap(uv + vec2(0.5, 0.5) * texel, total);
      room /= total;
      gl_FragColor = vec4(room * color * fresnel * strength, 1.0);
    }`,
};

/**
 * The room seen in the window glass: a planar mirror of the real scene,
 * added on top of the view outside. At night the street is dark and the
 * glass mostly gives back the lit room, lamps and all; by day the view
 * swamps it, so it is not rendered at all.
 *
 * `hidden` is left out of the mirrored room: the window's own frame,
 * beads and handles sit right against the glass, so their reflections would
 * land on their own edges, and at the mirror's half resolution those thin
 * doubled edges shimmer as the camera moves.
 */
export function buildWindowReflection(
  width: number,
  height: number,
  hidden: Object3D[] = [],
): {
  mesh: Mesh;
  daylight: Daylight;
} {
  const mirror = new Reflector(new PlaneGeometry(width, height), {
    color: new Color('#e2ebe6'),
    clipBias: 0.002,
    multisample: SAMPLES,
    shader: SHADER,
  });
  const material = mirror.material as ShaderMaterial;
  material.transparent = true;
  material.blending = AdditiveBlending;
  material.depthWrite = false;
  // Hidden for the mirror, so not merged with anything outside them.
  for (const object of hidden) keepApart(object);
  const strength = material.uniforms.strength as { value: number };
  const texel = material.uniforms.texel as { value: Vector2 };

  const render = mirror.onBeforeRender.bind(mirror);
  const target = mirror.getRenderTarget();
  const size = new Vector2();
  mirror.onBeforeRender = (renderer, scene, camera, geometry, mat, group) => {
    // Not in the ambient-occlusion pass (it draws with one override
    // material), and not when the reflection would not show.
    if (scene.overrideMaterial !== null || strength.value < 0.01) return;
    renderer.getDrawingBufferSize(size).multiplyScalar(RESOLUTION).round();
    if (size.x !== target.width || size.y !== target.height) target.setSize(size.x, size.y);
    texel.value.set(1 / size.x, 1 / size.y);
    const shown = hidden.map((object) => object.visible);
    // Only what is big or bright enough to show in the glass (see chooseMirrored).
    mirror.getReflectionCamera(camera).layers.set(MIRROR_LAYER);
    for (const object of hidden) object.visible = false;
    render(renderer, scene, camera, geometry, mat, group);
    hidden.forEach((object, index) => (object.visible = shown[index] ?? true));
  };

  return {
    mesh: mirror,
    daylight: (t) => {
      // At dusk the sky outside still outshines the room, so its mirror image
      // is faint: stronger, the bed, lamp and pictures hung in the glass over
      // the sunset like a second room.
      strength.value = lerp3(t, 1, 0.3, 0);
      mirror.visible = strength.value >= 0.01;
    },
  };
}
