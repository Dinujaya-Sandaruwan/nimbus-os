import {
  type BufferGeometry,
  CanvasTexture,
  Color,
  Float32BufferAttribute,
  type Material,
  SRGBColorSpace,
} from 'three';

import { CAP_HEIGHT, footSize } from './keyboardCaps';

/**
 * Per-key backlight. Each switch has its LED under the back of the cap, so a
 * lit board shows a soft pool of light round the foot of every cap, brightest
 * along its back edge, with the plate staying dark between the pools, and a
 * faint glow on the bottom of each cap's skirt. The colour drifts across the
 * board from violet to teal, as a calm per-key RGB preset does.
 */

/** A key's centre on the plate and its width in units; `across` is 0 at the left end, 1 at the right. */
export interface GlowKey {
  x: number;
  z: number;
  units: number;
  across: number;
}

/** Texture pixels per metre of plate: about six to the millimetre, enough for the 2 mm gaps. */
const PX = 5800;
/** How far the pool spreads past the foot of the cap before it fades out. */
const SPREAD = 0.0007;
/** Share of the skirt, from the foot up, that catches the light. */
const SKIRT = 0.45;

export function ledColor(across: number, target: Color): Color {
  return target.setHSL(0.74 - 0.24 * across, 0.8, 0.6);
}

/** Emissive map for the switch plate: a pool of light round each cap, black elsewhere. */
export function plateGlowTexture(keys: GlowKey[], width: number, depth: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * PX);
  canvas.height = Math.round(depth * PX);
  const ctx = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  if (!ctx) return texture;
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const color = new Color();
  for (const key of keys) {
    const foot = footSize(key.units);
    const cx = (key.x + width / 2) * PX;
    const cy = (key.z + depth / 2) * PX;
    const css = `#${ledColor(key.across, color).getHexString()}`;
    ctx.fillStyle = css;
    ctx.shadowColor = css;
    // The pool under and just round the cap; the cap hides its middle.
    ctx.globalAlpha = 0.7;
    ctx.shadowBlur = SPREAD * PX;
    ctx.beginPath();
    ctx.roundRect(
      cx - (foot.width / 2) * PX,
      cy - (foot.depth / 2) * PX,
      foot.width * PX,
      foot.depth * PX,
      0.0012 * PX,
    );
    ctx.fill();
    // The LED itself sits under the back edge (canvas top is the back of the board).
    ctx.globalAlpha = 1;
    ctx.shadowBlur = SPREAD * 1.6 * PX;
    ctx.beginPath();
    ctx.ellipse(cx, cy - (foot.depth / 2) * PX, 0.0032 * PX, 0.0008 * PX, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  texture.needsUpdate = true;
  return texture;
}

/**
 * Gives a keycap (still in its own frame, centred on y = 0) a `keyGlow`
 * colour that is strongest at the foot and gone a little under halfway up.
 */
export function addSkirtGlow(cap: BufferGeometry, color: Color): void {
  const position = cap.getAttribute('position');
  const glow = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const t = Math.min(1, Math.max(0, (position.getY(i) + CAP_HEIGHT / 2) / (CAP_HEIGHT * SKIRT)));
    const weight = (1 - t) * (1 - t);
    glow[i * 3] = color.r * weight;
    glow[i * 3 + 1] = color.g * weight;
    glow[i * 3 + 2] = color.b * weight;
  }
  cap.setAttribute('keyGlow', new Float32BufferAttribute(glow, 3));
}

/** Adds the `keyGlow` attribute to a cap material's emission, scaled by `level`. */
export function glowingCaps(material: Material, level: { value: number }): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.keyGlowLevel = level;
    shader.vertexShader = `attribute vec3 keyGlow;\nvarying vec3 vKeyGlow;\n${shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvKeyGlow = keyGlow;',
    )}`;
    shader.fragmentShader = `uniform float keyGlowLevel;\nvarying vec3 vKeyGlow;\n${shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vKeyGlow * keyGlowLevel;',
    )}`;
  };
  material.customProgramCacheKey = () => 'key-glow';
}
