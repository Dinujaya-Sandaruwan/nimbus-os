import {
  AdditiveBlending,
  type Camera,
  Color,
  type Matrix4,
  type Mesh,
  type Object3D,
  PlaneGeometry,
  type ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
} from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

import { type Daylight, lerp3 } from '@/intro/shared/render/daylight';
import { MIRROR_LAYER } from '@/intro/shared/render/mirrorLayer';
import type { Quality } from '@/intro/shared/render/quality';
import { keepApart } from '@/intro/shared/render/staticBatch';

/** Share of the room the glass gives back looking straight at it: four faces of double glazing. */
const FACING = 0.16;
/** Reflection resolution against the screen's: glass blurs it a little anyway. */
const RESOLUTION = 0.5;
/** Mirror texels kept round the glass's outline, for the four-tap read and bilinear filtering. */
const PAD = 2;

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

const corner = new Vector3();

/**
 * The mirror texels the glass covers on screen, as x0, y0, x1, y1 in `out`.
 * The mirror's image lines up with the screen flipped left to right (it is
 * sampled at the glass's own projected position), so the glass's screen
 * rectangle, flipped, is all of it that is ever read. False when a corner is
 * behind the camera, where the projection breaks down.
 */
function glassTexels(
  glass: Object3D,
  width: number,
  height: number,
  camera: Camera,
  size: Vector2,
  out: Vector4,
): boolean {
  let u0 = Infinity;
  let u1 = -Infinity;
  let v0 = Infinity;
  let v1 = -Infinity;
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const) {
    corner.set((x * width) / 2, (y * height) / 2, 0).applyMatrix4(glass.matrixWorld);
    corner.applyMatrix4(camera.matrixWorldInverse);
    if (corner.z > -(camera as Camera & { near: number }).near) return false;
    corner.applyMatrix4(camera.projectionMatrix);
    const u = 0.5 - corner.x * 0.5;
    const v = 0.5 + corner.y * 0.5;
    u0 = Math.min(u0, u);
    u1 = Math.max(u1, u);
    v0 = Math.min(v0, v);
    v1 = Math.max(v1, v);
  }
  out.set(
    Math.max(0, Math.floor(u0 * size.x) - PAD),
    Math.max(0, Math.floor(v0 * size.y) - PAD),
    Math.min(size.x, Math.ceil(u1 * size.x) + PAD),
    Math.min(size.y, Math.ceil(v1 * size.y) + PAD),
  );
  return true;
}

/**
 * Narrows a projection to the part of its view that lands in texels
 * x0..x1, y0..y1 of a `size` target, so that part fills the viewport: the
 * x and y rows are rescaled about w. Depth (with the mirror's oblique near
 * plane) is untouched, and frustum culling then skips what lands elsewhere.
 */
function narrow(projection: Matrix4, rect: Vector4, size: Vector2): void {
  const x0 = (2 * rect.x) / size.x - 1;
  const x1 = (2 * rect.z) / size.x - 1;
  const y0 = (2 * rect.y) / size.y - 1;
  const y1 = (2 * rect.w) / size.y - 1;
  const ax = 2 / (x1 - x0);
  const bx = -(x1 + x0) / (x1 - x0);
  const ay = 2 / (y1 - y0);
  const by = -(y1 + y0) / (y1 - y0);
  const e = projection.elements;
  for (let column = 0; column < 16; column += 4) {
    const w = e[column + 3] ?? 0;
    e[column] = ax * (e[column] ?? 0) + bx * w;
    e[column + 1] = ay * (e[column + 1] ?? 0) + by * w;
  }
}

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
  quality: Pick<Quality, 'mirror' | 'mirrorMsaa'>,
  hidden: Object3D[] = [],
): {
  mesh: Mesh;
  daylight: Daylight;
} {
  const mirror = new Reflector(new PlaneGeometry(width, height), {
    color: new Color('#e2ebe6'),
    clipBias: 0.002,
    // Coverage samples per mirror texel: four on high. Lit slivers in the
    // mirror (the monitor's screen seen edge on, case LEDs, fairy bulbs) are
    // thinner than a texel, and with two samples they were either caught or
    // missed outright, so they blinked as the camera crept; four catch a share
    // of them every frame. Cheaper tiers live with the blink.
    multisample: quality.mirrorMsaa,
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
  const rect = new Vector4();
  mirror.onBeforeRender = (renderer, scene, camera, geometry, mat, group) => {
    // A cheaper tier can turn the mirror off, or its MSAA down, while the room is up.
    if (!quality.mirror) {
      mirror.visible = false;
      return;
    }
    if (target.samples !== quality.mirrorMsaa) {
      target.samples = quality.mirrorMsaa;
      target.dispose();
    }
    // Not in the ambient-occlusion pass (it draws with one override
    // material), and not when the reflection would not show.
    if (scene.overrideMaterial !== null || strength.value < 0.01) return;
    renderer.getDrawingBufferSize(size).multiplyScalar(RESOLUTION).round();
    if (size.x !== target.width || size.y !== target.height) target.setSize(size.x, size.y);
    texel.value.set(1 / size.x, 1 / size.y);
    // Only the texels under the glass are drawn: on screen the window is
    // often a small corner of the view, and the rest of the mirror is never
    // read. The scissor saves the shading, the narrowed frustum the draws.
    const part = glassTexels(mirror, width, height, camera, size, rect);
    if (part && (rect.z <= rect.x || rect.w <= rect.y)) return;
    if (part) target.viewport.set(rect.x, rect.y, rect.z - rect.x, rect.w - rect.y);
    else target.viewport.set(0, 0, size.x, size.y);
    target.scissor.copy(target.viewport);
    target.scissorTest = part;
    const reflectionCamera = mirror.getReflectionCamera(camera);
    // Put back as it was (an own property) once the mirror is drawn.
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const draw = renderer.render;
    // Reflector sets up the camera (and the texture matrix, from the whole
    // view) and renders; the projection is narrowed just before that render.
    // It is rebuilt from the main camera's every frame, so needs no undoing.
    renderer.render = (drawn, view) => {
      if (part && view === reflectionCamera) narrow(reflectionCamera.projectionMatrix, rect, size);
      draw.call(renderer, drawn, view);
    };
    const shown = hidden.map((object) => object.visible);
    // Only what is big or bright enough to show in the glass (see chooseMirrored).
    reflectionCamera.layers.set(MIRROR_LAYER);
    for (const object of hidden) object.visible = false;
    try {
      render(renderer, scene, camera, geometry, mat, group);
    } finally {
      renderer.render = draw;
    }
    hidden.forEach((object, index) => (object.visible = shown[index] ?? true));
  };

  return {
    mesh: mirror,
    daylight: (t) => {
      // At dusk the sky outside still outshines the room, so its mirror image
      // is faint: stronger, the bed, lamp and pictures hung in the glass over
      // the sunset like a second room.
      strength.value = lerp3(t, 1, 0.3, 0);
      mirror.visible = quality.mirror && strength.value >= 0.01;
    },
  };
}
