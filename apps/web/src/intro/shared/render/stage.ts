import {
  ACESFilmicToneMapping,
  HalfFloatType,
  type Material,
  PCFShadowMap,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

import { textureSettings } from '../textures/canvas';
import { createFinishPass } from './finishPass';
import { skipUnreachedLights } from './lightSkip';
import { detectQuality, type Quality, resizeShadows } from './quality';
import { warmPasses } from './warmPasses';
import { warmSamples, type WarmSamplesOptions } from './warmSamples';

/**
 * How long the room has to be still before it is drawn again at full
 * resolution, in ms: long enough that a pause mid-drag does not pay for it.
 */
const SETTLE_MS = 200;

/**
 * The camera layer the ambient occlusion draws its normals from once
 * `useNormalsLayer` is called: stand-ins that merge many meshes for that pass
 * alone (see buildNormalStandIns), and every object they don't stand in for.
 */
export const NORMALS_LAYER = 30;

/**
 * Draws the scene into the first target every frame, the only one with MSAA
 * and depth. Every pass after it is a full-screen quad that needs neither, so
 * the second target can be a plain colour buffer; without the reset, buffer
 * swaps would make every other frame draw the scene into the second target.
 */
class SceneFirstComposer extends EffectComposer {
  override render(deltaTime?: number): void {
    this.readBuffer = this.renderTarget1;
    this.writeBuffer = this.renderTarget2;
    super.render(deltaTime);
  }
}

/** A post-processing chain and the targets it draws through, sized for one pixel ratio. */
interface Chain {
  composer: EffectComposer;
  bloom: UnrealBloomPass | null;
  /** Materials the passes draw the scene's meshes with, in place of their own. */
  passMaterials: Material[];
  /**
   * Takes the chain down to `samples` of MSAA and, if `ao` is false, drops
   * the ambient occlusion, in place: the target reallocates on the next
   * frame, and no material's program changes.
   */
  retune(samples: number, ao: boolean): void;
  dispose(): void;
}

function buildChain(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: PerspectiveCamera,
  quality: Quality,
  normalsLayer: () => number | null,
  samples: number,
): Chain {
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples });
  const composer = new SceneFirstComposer(renderer, target);
  // Same colour format as the scene target, so the passes stay as precise.
  composer.renderTarget2.dispose();
  composer.renderTarget2 = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false });
  composer.renderTarget2.texture.name = 'EffectComposer.rt2';
  composer.addPass(new RenderPass(scene, camera));
  // Darkens creases, corners and the floor under furniture, which flat
  // lighting alone never does; most of what makes the room read as real.
  let ao = quality.ao ? new GTAOPass(scene, camera, 1, 1) : null;
  if (ao) {
    ao.updateGtaoMaterial({
      radius: 0.3,
      distanceExponent: 1.4,
      thickness: 1,
      scale: 1.1,
      samples: 16,
    });
    ao.blendIntensity = 0.9;
    // The pass draws the scene with the main camera; for its normals that
    // camera looks at the normals layer instead, then is put back.
    const render = ao.render.bind(ao);
    ao.render = (...args: Parameters<GTAOPass['render']>) => {
      const layer = normalsLayer();
      if (layer === null) {
        render(...args);
        return;
      }
      const mask = camera.layers.mask;
      camera.layers.set(layer);
      try {
        render(...args);
      } finally {
        camera.layers.mask = mask;
      }
    };
    composer.addPass(ao);
  }
  const bloom = quality.bloom ? new UnrealBloomPass(new Vector2(256, 256), 0.32, 0.5, 0.9) : null;
  if (bloom) composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(createFinishPass());
  const passMaterials: Material[] = ao ? [ao.normalMaterial] : [];
  return {
    composer,
    bloom,
    passMaterials,
    retune(count, keepAo) {
      if (target.samples !== count) {
        target.samples = count;
        target.dispose();
      }
      if (!keepAo && ao) {
        composer.removePass(ao);
        ao.dispose();
        ao = null;
        // Emptied in place: the light sets hold this same array.
        passMaterials.length = 0;
      }
    },
    dispose() {
      for (const pass of composer.passes) pass.dispose();
      composer.dispose();
    },
  };
}

/**
 * Longest step animations take in one frame, in seconds. Slow frames still
 * move everything on by the time that really passed, so a 1.6 s flight takes
 * 1.6 s at 8 fps too; only a stall longer than this (a backgrounded tab, a
 * shader compile) is skipped rather than jumped. Damping is exponential, so
 * steps this long stay stable.
 */
const MAX_DT = 0.25;

export interface FrameInfo {
  /**
   * The previous frame was drawn straight before this one, so `dt` is a real
   * frame time; false for the first frame after the loop slept.
   */
  continuous: boolean;
}

/** Return true while something is still moving, to be called again next frame. */
export type FrameCallback = (dt: number, elapsed: number, info: FrameInfo) => boolean | undefined;

export interface Stage {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  quality: Quality;
  canvas: HTMLCanvasElement;
  /** The post-processing chain frames at full resolution go through. */
  composer: EffectComposer;
  /** The chain moving frames go through, while they are drawn below full resolution. */
  readonly motionComposer: EffectComposer | null;
  /** The glow pass, if this device runs one; its threshold follows the time of day. */
  bloom: UnrealBloomPass | null;
  /**
   * Materials the passes draw the scene's meshes with in place of their own
   * (the ambient occlusion's normals), which need programs of their own.
   */
  passMaterials: readonly Material[];
  /**
   * From now on the ambient occlusion draws its normals from `NORMALS_LAYER`
   * rather than layer 0, once stand-ins and layers are set up for it.
   */
  useNormalsLayer(): void;
  /**
   * Called before each frame is drawn. Frames are drawn on demand: while any
   * callback returns true, or after `invalidate`. Returns an unsubscribe function.
   */
  onFrame(callback: FrameCallback): () => void;
  /**
   * Something changed on screen: draw a frame soon. `moving` (the visitor is
   * using the mouse or keys) draws it at the motion ratio, as more will follow.
   */
  invalidate(moving?: boolean): void;
  /**
   * Draws moving frames as still ones meanwhile, at full resolution: for when
   * only small parts move, the camera is still, and the picture is what matters.
   */
  setSharp(sharp: boolean): void;
  onResize(callback: (width: number, height: number) => void): () => void;
  /**
   * Resize to this pixel ratio now. The running loop puts back the full ratio
   * on its next frame, so this pins it only while stopped (the bench).
   */
  setPixelRatio(ratio: number): void;
  /**
   * The pixel ratio frames are drawn at while something moves, scaled up onto
   * the canvas. Once the room has been still for a moment it is drawn once more
   * at the tier's full ratio. Both sets of targets stay allocated, so switching
   * between them costs nothing; changing this ratio resizes the moving set.
   */
  setMotionPixelRatio(ratio: number): void;
  /** The pixel ratio moving frames are drawn at now. */
  readonly motionPixelRatio: number;
  /**
   * Steps down to a cheaper tier's settings, in place and without
   * recompiling any material: MSAA, the ambient occlusion, the motion chain,
   * pixel ratios and shadow map sizes follow `next`. Textures keep the
   * anisotropy and size they were sent at. `quality` stays the same object.
   */
  setQuality(next: Quality): void;
  /** Re-render the shadow maps on the next frame (they are static otherwise). */
  refreshShadows(): void;
  /**
   * Allocates the post-processing targets and compiles the passes' shaders
   * ahead of the first frame, which otherwise pays for them all at once.
   */
  prepare(): Promise<void>;
  /**
   * Readies the GPU for moving frames' samples, a little at a time, when they
   * differ from the full-resolution chain's (see warmSamples).
   */
  warmMotion(options: WarmSamplesOptions): Promise<void>;
  start(): void;
  stop(): void;
  renderOnce(): void;
  dispose(): void;
}

export function createStage(container: HTMLElement): Stage {
  // Before anything compiles: every material's lighting picks it up.
  skipUnreachedLights();
  const renderer = new WebGLRenderer({
    antialias: false,
    powerPreference: 'high-performance',
    stencil: false,
  });
  const quality = detectQuality(renderer);
  textureSettings.anisotropy = quality.anisotropy;

  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = PCFShadowMap;
  // Nothing that casts a shadow moves, so shadow maps render once.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.setPixelRatio(quality.pixelRatio);

  const canvas = renderer.domElement;
  canvas.className = 'stage';
  container.appendChild(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(45, 1, 0.03, 40);

  /** Where the ambient occlusion draws normals from: null for layer 0, like everything else. */
  let normalsLayer: number | null = null;

  // The canvas and this chain stay at the tier's full ratio. Moving frames go
  // through a second chain, kept sized at the motion ratio, whose last pass
  // scales them up onto the canvas, so starting or stopping a move never
  // reallocates a target or resizes the canvas.
  const rest = buildChain(renderer, scene, camera, quality, () => normalsLayer, quality.msaa);
  let motion: Chain | null = null;

  const frameCallbacks = new Set<FrameCallback>();
  const resizeCallbacks = new Set<(width: number, height: number) => void>();
  let lastTime = performance.now();
  // The full ratio, or with a single chain the governed one every frame is drawn at.
  let restRatio = quality.pixelRatio;
  let motionRatio = quality.pixelRatio;
  let size = { width: 1, height: 1 };
  /** When a frame callback last asked for another frame. */
  let lastBusy = -Infinity;
  let sharp = false;
  let settleTimer = 0;
  let elapsed = 0;
  let running = false;
  let pending = 0;
  /** No frame is on its way, so the next one starts from rest. */
  let asleep = true;
  let inFrame = false;
  /** `invalidate` was called during a frame: draw one more. */
  let again = false;
  const info: FrameInfo = { continuous: false };

  function request(): void {
    if (!running || pending) return;
    pending = requestAnimationFrame(frame);
  }

  function invalidate(moving = false): void {
    if (moving) lastBusy = performance.now();
    if (inFrame) again = true;
    else request();
  }

  function sizeChain(chain: Chain, ratio: number): void {
    chain.composer.setPixelRatio(ratio);
    chain.composer.setSize(size.width, size.height);
  }

  /** Sizes the canvas and every target to the container at the current pixel ratio. */
  function fit(): void {
    size = {
      width: container.clientWidth || window.innerWidth,
      height: container.clientHeight || window.innerHeight,
    };
    renderer.setSize(size.width, size.height);
    sizeChain(rest, renderer.getPixelRatio());
    if (motion) sizeChain(motion, motionRatio);
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
    for (const callback of resizeCallbacks) callback(size.width, size.height);
  }

  /** Puts back the full ratio after `setPixelRatio` pinned another one. */
  function restoreRatio(): void {
    if (renderer.getPixelRatio() === restRatio) return;
    renderer.setPixelRatio(restRatio);
    fit();
  }

  /**
   * Draws moving frames at `ratio`: through the motion chain, built when
   * first needed, or with a single chain through the only one, which then
   * draws still frames at that ratio too.
   */
  function setMotionPixelRatio(ratio: number): void {
    motionRatio = ratio;
    if (quality.singleChain) {
      motion?.dispose();
      motion = null;
      restRatio = ratio;
      restoreRatio();
    } else if (ratio < restRatio) {
      motion ??= buildChain(
        renderer,
        scene,
        camera,
        quality,
        () => normalsLayer,
        quality.motionMsaa,
      );
      sizeChain(motion, ratio);
    } else {
      motion?.dispose();
      motion = null;
    }
    invalidate();
  }

  /** The motion chain, following the rest chain's glow, which follows the time of day. */
  function motionChain(): Chain | null {
    if (motion?.bloom && rest.bloom) {
      motion.bloom.threshold = rest.bloom.threshold;
      motion.bloom.strength = rest.bloom.strength;
      motion.bloom.radius = rest.bloom.radius;
    }
    return motion;
  }

  function resize(): void {
    fit();
    // Resizing clears the canvas, so draw again now rather than show it blank.
    if (inFrame) again = true;
    else if (running) {
      cancelAnimationFrame(pending);
      frame(performance.now());
    }
  }

  function frame(now: number): void {
    pending = 0;
    // Waking from rest counts as one 60 Hz frame, as if the loop had been
    // running, so damping and tweens set off at their usual pace.
    const dt = asleep ? 1 / 60 : Math.min(Math.max(now - lastTime, 0) / 1000, MAX_DT);
    info.continuous = !asleep;
    asleep = false;
    lastTime = now;
    elapsed += dt;
    inFrame = true;
    again = false;
    let busy = false;
    try {
      for (const callback of frameCallbacks) if (callback(dt, elapsed, info) === true) busy = true;
    } finally {
      inFrame = false;
    }
    // Moving frames are drawn at the motion ratio; once nothing has moved
    // for SETTLE_MS, one frame at full resolution replaces the last of them.
    const time = performance.now();
    if (busy) lastBusy = time;
    const still = sharp || time - lastBusy >= SETTLE_MS;
    restoreRatio();
    ((!still && motionChain()) || rest).composer.render(dt);
    const more = busy || again;
    if (more) request();
    else if (!still && running) {
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(() => invalidate(), lastBusy + SETTLE_MS - time);
    }
    asleep = !more || !running;
  }

  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  return {
    renderer,
    scene,
    camera,
    quality,
    canvas,
    composer: rest.composer,
    bloom: rest.bloom,
    passMaterials: rest.passMaterials,
    useNormalsLayer() {
      normalsLayer = NORMALS_LAYER;
      invalidate();
    },
    get motionComposer() {
      return motion?.composer ?? null;
    },
    onFrame(callback) {
      frameCallbacks.add(callback);
      return () => frameCallbacks.delete(callback);
    },
    onResize(callback) {
      resizeCallbacks.add(callback);
      callback(
        container.clientWidth || window.innerWidth,
        container.clientHeight || window.innerHeight,
      );
      return () => resizeCallbacks.delete(callback);
    },
    invalidate,
    setSharp(value: boolean) {
      sharp = value;
    },
    setPixelRatio(ratio) {
      renderer.setPixelRatio(ratio);
      resize();
    },
    setMotionPixelRatio,
    get motionPixelRatio() {
      return motionRatio;
    },
    setQuality(next) {
      // Textures keep the anisotropy and size they were sent at.
      const { anisotropy, maxTextureSize } = quality;
      Object.assign(quality, next, { anisotropy, maxTextureSize });
      rest.retune(quality.msaa, quality.ao);
      // Rebuilt at the new tier's samples when moving frames next need it.
      motion?.dispose();
      motion = null;
      if (!quality.singleChain) restRatio = quality.pixelRatio;
      if (resizeShadows(scene, quality)) renderer.shadowMap.needsUpdate = true;
      setMotionPixelRatio(Math.min(motionRatio, quality.pixelRatio));
    },
    refreshShadows() {
      renderer.shadowMap.needsUpdate = true;
      invalidate();
    },
    prepare: () => warmPasses(renderer, rest.composer),
    async warmMotion(options) {
      if (quality.singleChain || quality.motionMsaa === quality.msaa) return;
      await warmSamples(renderer, scene, camera, quality.motionMsaa, options);
    },
    start() {
      running = true;
      request();
    },
    stop() {
      running = false;
      cancelAnimationFrame(pending);
      window.clearTimeout(settleTimer);
      pending = 0;
      asleep = true;
    },
    renderOnce() {
      cancelAnimationFrame(pending);
      frame(performance.now());
    },
    dispose() {
      running = false;
      cancelAnimationFrame(pending);
      window.clearTimeout(settleTimer);
      observer.disconnect();
      rest.dispose();
      motion?.dispose();
      renderer.dispose();
      // Give the GPU memory back now rather than whenever the canvas is collected.
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
