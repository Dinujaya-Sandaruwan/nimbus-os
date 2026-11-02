import type { LightShadow, Object3D, WebGLRenderer } from 'three';

export type QualityTier = 'low' | 'medium' | 'high';

/** Tiers from the cheapest up; stepping down moves one place left. */
export const TIERS: readonly QualityTier[] = ['low', 'medium', 'high'];

export interface Quality {
  tier: QualityTier;
  /** Starting device pixel ratio; the frame governor may lower it. */
  pixelRatio: number;
  /** Lowest pixel ratio the governor may drop to. */
  minPixelRatio: number;
  keyShadowSize: number;
  lampShadowSize: number;
  shadows: boolean;
  /** MSAA samples on the main render target. */
  msaa: number;
  /** MSAA samples on the target moving frames are drawn into, below full resolution. */
  motionMsaa: number;
  bloom: boolean;
  /** Screen-space ambient occlusion: contact shadow in corners and under things. */
  ao: boolean;
  anisotropy: number;
  /** The lit room mirrored in the window glass at night: a second scene render. */
  mirror: boolean;
  /** MSAA samples on the mirror's target. */
  mirrorMsaa: number;
  /**
   * Draw every frame, moving or still, through one chain at the governed
   * pixel ratio: no second set of targets, and no full-resolution frame once
   * the room is still, which a weak GPU pays for with a stall.
   */
  singleChain: boolean;
  /**
   * Compile the lights of every time of day in the background once the room
   * is up. Without it only the current time's and the move between times are
   * compiled ahead; the others compile when they are first wanted.
   */
  lightSetsAhead: boolean;
  /** Longest side a texture is sent to the GPU at, or 0 for no limit. */
  maxTextureSize: number;
}

/**
 * What each tier draws, dropping the least visible things first: high is the
 * room as designed; medium keeps every effect but gives up antialiasing on
 * moving frames and in the window's mirror, and halves the key shadow; low
 * also gives up MSAA at rest, the ambient occlusion and the mirror, draws
 * through one chain at a lower resolution, compiles lights as they are
 * wanted and sends textures at half size.
 */
export function tierSettings(tier: QualityTier, dpr: number, maxAnisotropy: number): Quality {
  const anisotropy = Math.min(8, maxAnisotropy);
  switch (tier) {
    case 'high':
      return {
        tier,
        pixelRatio: Math.min(dpr, 2),
        minPixelRatio: 1,
        keyShadowSize: 2048,
        lampShadowSize: 1024,
        shadows: true,
        msaa: 4,
        motionMsaa: 4,
        bloom: true,
        ao: true,
        anisotropy,
        mirror: true,
        mirrorMsaa: 4,
        singleChain: false,
        lightSetsAhead: true,
        maxTextureSize: 0,
      };
    case 'medium':
      return {
        tier,
        pixelRatio: Math.min(dpr, 1.5),
        minPixelRatio: 0.75,
        keyShadowSize: 1024,
        lampShadowSize: 1024,
        shadows: true,
        msaa: 4,
        motionMsaa: 2,
        bloom: true,
        ao: true,
        anisotropy: Math.min(anisotropy, 4),
        mirror: true,
        mirrorMsaa: 0,
        singleChain: false,
        lightSetsAhead: true,
        maxTextureSize: 0,
      };
    case 'low':
      return {
        tier,
        pixelRatio: Math.min(dpr, 1),
        minPixelRatio: 0.5,
        keyShadowSize: 1024,
        lampShadowSize: 512,
        // Shadows stay on: turning them off changes every material's
        // program, and they are a small share of a frame.
        shadows: true,
        msaa: 0,
        motionMsaa: 0,
        bloom: true,
        ao: false,
        anisotropy: Math.min(anisotropy, 2),
        mirror: false,
        mirrorMsaa: 0,
        singleChain: true,
        lightSetsAhead: false,
        maxTextureSize: 1024,
      };
  }
}

const SOFTWARE_GPU = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i;
/** Integrated chips old or small enough that even medium is a stretch. */
const WEAKEST_GPU =
  /intel\(r\) hd graphics [2-5]\d{3}\b|mali-[gt][1-7]\d\b|mali-4|adreno \(tm\) [1-5]\d{2}\b|powervr/i;
/** Integrated graphics that share memory with the CPU. */
const INTEGRATED_GPU =
  /intel.*(hd|uhd|iris)|radeon\(tm\) graphics|radeon vega \d+ graphics|radeon r[2-7] graphics|adreno|mali/i;

export interface DeviceHints {
  cores: number;
  /** navigator.deviceMemory in GB, where the browser gives it. */
  memory?: number;
  handheld: boolean;
}

/** The tier a GPU (by its renderer string) and device can likely carry. */
export function classifyGpu(gpu: string, hints: DeviceHints): QualityTier {
  if (SOFTWARE_GPU.test(gpu) || WEAKEST_GPU.test(gpu)) return 'low';
  if (hints.memory !== undefined && hints.memory <= 2) return 'low';
  if (hints.handheld) return 'low';
  if (INTEGRATED_GPU.test(gpu)) return 'medium';
  if (hints.cores <= 4) return 'medium';
  if (hints.memory !== undefined && hints.memory <= 4) return 'medium';
  return 'high';
}

/**
 * The renderer's name. Firefox gives the real one as RENDERER and warns that
 * the debug extension is deprecated, so that is only asked when RENDERER is
 * Chrome's and Safari's placeholder.
 */
export function gpuName(renderer: WebGLRenderer): string {
  const gl = renderer.getContext();
  const plain: unknown = gl.getParameter(gl.RENDERER);
  if (typeof plain === 'string' && plain && !/^webkit webgl$/i.test(plain)) return plain;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name: unknown = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : plain;
  return typeof name === 'string' ? name : '';
}

export function isHandheld(): boolean {
  return (
    window.matchMedia('(pointer: coarse)').matches &&
    Math.min(window.screen.width, window.screen.height) < 820
  );
}

const STORE_KEY = 'nimbus-intro:quality';

/**
 * The tier this device stepped down to on an earlier visit, while the GPU
 * is still the same one; null when it never had to.
 */
export function rememberedTier(gpu: string): QualityTier | null {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORE_KEY) ?? 'null') as {
      tier?: unknown;
      gpu?: unknown;
    } | null;
    if (stored?.gpu !== gpu) return null;
    return TIERS.find((tier) => tier === stored.tier) ?? null;
  } catch {
    return null;
  }
}

/** Starts later visits on this GPU at `tier`. */
export function rememberTier(tier: QualityTier, gpu: string): void {
  try {
    window.localStorage.setItem(STORE_KEY, JSON.stringify({ tier, gpu }));
  } catch {
    // Storage blocked: the next visit finds its tier again.
  }
}

export function lowerTier(a: QualityTier, b: QualityTier): QualityTier {
  return TIERS.indexOf(a) <= TIERS.indexOf(b) ? a : b;
}

/** The tier `?quality=` asks for, which overrides detection and is never remembered. */
export function forcedTier(): QualityTier | null {
  const forced = new URLSearchParams(window.location.search).get('quality');
  return TIERS.find((tier) => tier === forced) ?? null;
}

/** The next tier down, or null below low. */
export function tierBelow(tier: QualityTier): QualityTier | null {
  return TIERS[TIERS.indexOf(tier) - 1] ?? null;
}

/**
 * `tier`'s settings on this device, for a step down found at runtime.
 * Later visits on this GPU start there, unless `?quality=` forced the tier.
 */
export function stepDownTo(renderer: WebGLRenderer, tier: QualityTier): Quality {
  if (!forcedTier()) rememberTier(tier, gpuName(renderer));
  return tierSettings(tier, window.devicePixelRatio || 1, renderer.capabilities.getMaxAnisotropy());
}

function pickTier(gpu: string): QualityTier {
  const forced = forcedTier();
  if (forced) return forced;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const detected = classifyGpu(gpu, {
    cores: navigator.hardwareConcurrency || 4,
    memory: nav.deviceMemory,
    handheld: isHandheld(),
  });
  const remembered = rememberedTier(gpu);
  return remembered ? lowerTier(detected, remembered) : detected;
}

export function detectQuality(renderer: WebGLRenderer): Quality {
  return tierSettings(
    pickTier(gpuName(renderer)),
    window.devicePixelRatio || 1,
    renderer.capabilities.getMaxAnisotropy(),
  );
}

/** Which tier setting a shadow map is sized by. */
export type ShadowRole = 'key' | 'lamp';

interface ShadowCaster extends Object3D {
  shadow: LightShadow;
}

/**
 * Sizes `light`'s shadow map for `role` on this tier and tags it, so a
 * later step down to a cheaper tier can find and resize it.
 */
export function sizeShadow(light: ShadowCaster, role: ShadowRole, quality: Quality): void {
  const size = role === 'key' ? quality.keyShadowSize : quality.lampShadowSize;
  light.userData.shadowRole = role;
  light.shadow.mapSize.set(size, size);
}

/**
 * Resizes every tagged shadow map under `root` to `quality`'s sizes; true
 * when any changed, so the maps need drawing again. The size is a uniform,
 * so no material recompiles.
 */
export function resizeShadows(root: Object3D, quality: Quality): boolean {
  let changed = false;
  root.traverse((object) => {
    const role = object.userData.shadowRole as ShadowRole | undefined;
    const { shadow } = object as Partial<ShadowCaster>;
    if (!role || !shadow) return;
    const size = role === 'key' ? quality.keyShadowSize : quality.lampShadowSize;
    if (shadow.mapSize.x === size && shadow.mapSize.y === size) return;
    shadow.mapSize.set(size, size);
    shadow.map?.dispose();
    shadow.map = null;
    // Drawn once and kept, so the new map must be drawn, or it shadows everything.
    shadow.needsUpdate = true;
    changed = true;
  });
  return changed;
}
