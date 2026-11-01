import {
  Color,
  type ColorRepresentation,
  type Material,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  type WebGLProgramParametersWithUniforms,
} from 'three';

import { markBatchSafe } from './staticBatch';

/** Matte or satin plastic. */
export function plastic(color: ColorRepresentation, roughness = 0.55): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, metalness: 0 });
}

/** Painted or brushed metal. */
export function metal(color: ColorRepresentation, roughness = 0.35): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, roughness, metalness: 1 });
}

/** Clear or tinted glass without the cost of a transmission pass. */
export function glass(tint: ColorRepresentation = '#9fb4c8', opacity = 0.14): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    color: tint,
    roughness: 0.04,
    metalness: 0,
    transparent: true,
    opacity,
    depthWrite: false,
    envMapIntensity: 1.6,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
  });
}

/**
 * Something that glows: a flat colour pushed past 1.0 so the bloom pass picks
 * it up. `intensity` scales the HDR value.
 */
export function glow(color: ColorRepresentation, intensity: number): MeshStandardMaterial {
  const base = new Color(color);
  return new MeshStandardMaterial({
    color: '#000000',
    emissive: base,
    emissiveIntensity: intensity,
    roughness: 0.4,
    metalness: 0,
  });
}

/**
 * Fades the direct light on faces seen almost edge on. Thin trim (window
 * beads, sash rails, radiator fins) shows faces lit by a low sun or lamp as
 * slivers under a pixel wide, and the multisampling and shadow map cut those
 * slivers into bright dashes that crawl as the camera moves. Seen that edge
 * on a face covers next to nothing on screen, so dropping its direct light
 * loses no real detail; ambient and reflected light still shade it.
 */
export function fadeGrazingLight<T extends MeshStandardMaterial>(material: T): T {
  // Shared hooks, so materials patched alike still count as the same (see materialDedupe.ts).
  material.onBeforeCompile = fadeGrazingShader;
  material.customProgramCacheKey = fadeGrazingKey;
  // It only dims direct light, so parts can still share it, in any colour.
  markBatchSafe(material, { tint: true });
  return material;
}

function fadeGrazingShader(shader: WebGLProgramParametersWithUniforms): void {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <lights_fragment_end>',
    `#include <lights_fragment_end>
    float facing = smoothstep(0.0, 0.2, dot(normal, normalize(vViewPosition)));
    reflectedLight.directDiffuse *= facing;
    reflectedLight.directSpecular *= facing;`,
  );
}

function fadeGrazingKey(): string {
  return 'fade-grazing-light';
}

/**
 * Flags a material that is changed while the room runs (a colour painted
 * each frame, a glow tweened on power-on), so it keeps its own instance
 * when identical materials are shared (see materialDedupe.ts).
 */
export function markLive<T extends Material>(material: T): T {
  material.userData.live = true;
  return material;
}
