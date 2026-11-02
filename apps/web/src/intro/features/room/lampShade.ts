import {
  type ColorRepresentation,
  CylinderGeometry,
  DoubleSide,
  Group,
  MeshStandardMaterial,
  PointLight,
  SphereGeometry,
  SpotLight,
  type Texture,
} from 'three';

import { glow } from '@/intro/shared/render/materials';
import { makeMesh } from '@/intro/shared/render/meshes';
import type { ShadowRole } from '@/intro/shared/render/quality';
import { canvasTexture, createCanvas } from '@/intro/shared/textures/canvas';
import { createRng } from '@/intro/shared/textures/noise';

/** Where the bulb sits, as a fraction of the shade height above its middle. */
const BULB = 0.22;

/** The firm beam edge a shade's rim casts close up, used unless a lamp asks for softer. */
const FIRM_EDGE = 0.12;

export interface DrumShadeOptions {
  top: number;
  bottom: number;
  height: number;
  /** Light colour and the strengths of the up and down beams. */
  color: ColorRepresentation;
  up: number;
  down: number;
  /** How far each beam reaches, in metres. */
  reach: number;
  /** Soft light all round, standing in for what the walls and ceiling bounce back. */
  fill: number;
  /**
   * Where the bounce light hangs, from the shade's middle. Keep it out
   * in the room: one hung over a lamp that stands by a wall paints a round
   * hot spot on the wall above the shade.
   */
  bounceAt?: [number, number, number];
  /** Shadows for the down beam, which lights things standing under the lamp. */
  shadowSize?: number;
  /**
   * How soft the beams' edges are, 0 to 1. Low draws the firm cone a shade's
   * rim casts close up; higher blurs it, as when the bulb is large next to
   * a small shade. The beams widen with it, so the soft edge straddles the rim.
   */
  penumbra?: number;
  /**
   * Light the cloth as it is lit from inside: a brighter band at the rims,
   * where the light leaks round the hem, and a faint hot spot where the bulb
   * shows through on the side facing the viewer.
   */
  litCloth?: boolean;
}

/**
 * How a lit linen shade glows: brightest just below the bulb and fading to
 * the rims, with a faint weave. Kept under the bloom threshold so the shade
 * reads as cloth with light behind it, not as a light source with a halo.
 */
function shadeGlow(litCloth: boolean): Texture {
  const width = 64;
  const height = 128;
  const { canvas, ctx } = createCanvas(width, height);
  const fade = ctx.createLinearGradient(0, 0, 0, height);
  if (litCloth) {
    // Dimmer through the middle, with a lighter band just inside each rim
    // where the light leaks round the hem; the bulb's hot spot is in the shader.
    fade.addColorStop(0, '#7a7a7a');
    fade.addColorStop(0.06, '#f2f2f2');
    fade.addColorStop(0.18, '#a4a4a4');
    fade.addColorStop(0.5, '#acacac');
    fade.addColorStop(0.84, '#a0a0a0');
    fade.addColorStop(0.93, '#ffffff');
    fade.addColorStop(1, '#8a8a8a');
  } else {
    fade.addColorStop(0, '#5a5a5a');
    fade.addColorStop(0.45, '#ffffff');
    fade.addColorStop(0.7, '#f0f0f0');
    fade.addColorStop(1, '#8a8a8a');
  }
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, width, height);
  const rng = createRng(7);
  for (let y = 0; y < height; y += 2) {
    ctx.fillStyle = `rgba(0, 0, 0, ${rng() * 0.06})`;
    ctx.fillRect(0, y, width, 1);
  }
  return canvasTexture(canvas);
}

/**
 * Brightens the cloth where the bulb shows through it: at the bulb's height,
 * on the side that faces the viewer, as a soft spot rather than a hard dot.
 */
function showBulbThrough(material: MeshStandardMaterial, strength: number) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float bulbFacing = pow(max(dot(normal, normalize(vViewPosition)), 0.0), 4.0);
      float bulbHeight = exp(-pow((vEmissiveMapUv.y - ${(0.5 + BULB).toFixed(3)}) / 0.16, 2.0));
      totalEmissiveRadiance *= 1.0 + ${strength.toFixed(2)} * bulbFacing * bulbHeight;`,
    );
  };
  material.customProgramCacheKey = () => 'shade-bulb-through';
}

/**
 * A drum lamp shade, centred on the group's origin, with its light leaving
 * through the open top and bottom as two beams. The beams just clear the
 * openings, so the inside of the shade is never lit hot: on a real lamp
 * the shade is what stops the light, and the wall above and the table
 * below are what show it is on. The beams have firm edges, as a shade's
 * rim casts: on a wall beside the lamp they draw a cone that opens from the
 * rim with a clear edge, not a soft round glow (`penumbra` softens it).
 */
export function drumShade(options: DrumShadeOptions) {
  const { top, bottom, height, color, up, down, reach, fill } = options;
  const { penumbra = FIRM_EDGE, litCloth = false } = options;
  const group = new Group();

  const linen = new MeshStandardMaterial({
    color: '#e9dcc4',
    emissive: '#ffb873',
    emissiveMap: shadeGlow(litCloth),
    emissiveIntensity: 1.25,
    roughness: 0.9,
    side: DoubleSide,
  });
  if (litCloth) showBulbThrough(linen, 1);
  group.add(
    makeMesh(new CylinderGeometry(top, bottom, height, 48, 1, true), linen, { castShadow: false }),
  );

  // Seen only when looking into the shade from above or below.
  const bulbGlow = glow('#ffe2bd', 3);
  const bulb = makeMesh(new SphereGeometry(0.022, 16, 12), bulbGlow, { castShadow: false });
  bulb.position.y = BULB * height;
  group.add(bulb);

  const bulbY = BULB * height;
  const beam = (strength: number, rim: number, direction: 1 | -1) => {
    // From the bulb to the rim it leaves through: exactly as wide as the
    // opening, so the edge it draws on a wall starts at the rim.
    const throwTo = height / 2 - direction * bulbY;
    // A softer edge fades in from further inside the cone, so widen it to
    // keep the edge centred on the rim; short of straight sideways.
    const widen = 1 + Math.max(0, penumbra - FIRM_EDGE) * 0.7;
    const angle = Math.min(Math.atan(rim / throwTo) * widen, 1.4);
    const light = new SpotLight(color, strength, reach, angle, penumbra, 2);
    light.position.set(0, bulbY, 0);
    light.target.position.set(0, bulbY + direction, 0);
    group.add(light, light.target);
    return light;
  };
  const upBeam = beam(up, top, 1);
  const downBeam = beam(down, bottom, -1);
  if (options.shadowSize) {
    downBeam.castShadow = true;
    downBeam.shadow.mapSize.set(options.shadowSize, options.shadowSize);
    // Sized by the lamp shadow setting, so a cheaper tier can resize it.
    downBeam.userData.shadowRole = 'lamp' satisfies ShadowRole;
    downBeam.shadow.bias = -0.0005;
    downBeam.shadow.normalBias = 0.01;
    downBeam.shadow.radius = 4;
    downBeam.shadow.camera.near = 0.03;
    downBeam.shadow.camera.far = reach;
  }

  // Above the shade, so it never lights the shade from inside.
  const bounce = new PointLight(color, fill, reach * 1.6, 1.4);
  bounce.position.set(...(options.bounceAt ?? [0, 0.8, 0]));
  group.add(bounce);

  return { group, lights: [upBeam, downBeam, bounce], glows: [linen, bulbGlow] };
}
