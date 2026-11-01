import {
  ACESFilmicToneMapping,
  HalfFloatType,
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
import { detectQuality, type Quality } from './quality';

export type FrameCallback = (dt: number, elapsed: number) => void;

export interface Stage {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  quality: Quality;
  canvas: HTMLCanvasElement;
  /** The post-processing chain every frame goes through. */
  composer: EffectComposer;
  /** The glow pass, if this device runs one; its threshold follows the time of day. */
  bloom: UnrealBloomPass | null;
  /** Called every frame before rendering. Returns an unsubscribe function. */
  onFrame(callback: FrameCallback): () => void;
  onResize(callback: (width: number, height: number) => void): () => void;
  setPixelRatio(ratio: number): void;
  /** Re-render the shadow maps on the next frame (they are static otherwise). */
  refreshShadows(): void;
  start(): void;
  stop(): void;
  renderOnce(): void;
  dispose(): void;
}

export function createStage(container: HTMLElement): Stage {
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

  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: quality.msaa });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  if (quality.ao) {
    // Darkens creases, corners and the floor under furniture, which flat
    // lighting alone never does; most of what makes the room read as real.
    const ao = new GTAOPass(scene, camera, 1, 1);
    ao.updateGtaoMaterial({
      radius: 0.3,
      distanceExponent: 1.4,
      thickness: 1,
      scale: 1.1,
      samples: 16,
    });
    ao.blendIntensity = 0.9;
    composer.addPass(ao);
  }
  const bloom = quality.bloom ? new UnrealBloomPass(new Vector2(256, 256), 0.32, 0.5, 0.9) : null;
  if (bloom) composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(createFinishPass());

  const frameCallbacks = new Set<FrameCallback>();
  const resizeCallbacks = new Set<(width: number, height: number) => void>();
  let lastTime = performance.now();
  let elapsed = 0;

  function resize(): void {
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setSize(width, height);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    for (const callback of resizeCallbacks) callback(width, height);
  }

  function frame(now: number): void {
    // Clamp so a backgrounded tab does not jump animations forward.
    const dt = Math.min((now - lastTime) / 1000, 1 / 20);
    lastTime = now;
    elapsed += dt;
    for (const callback of frameCallbacks) callback(dt, elapsed);
    composer.render(dt);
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
    composer,
    bloom,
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
    setPixelRatio(ratio) {
      renderer.setPixelRatio(ratio);
      resize();
    },
    refreshShadows() {
      renderer.shadowMap.needsUpdate = true;
    },
    start() {
      lastTime = performance.now();
      renderer.setAnimationLoop(frame);
    },
    stop() {
      renderer.setAnimationLoop(null);
    },
    renderOnce() {
      frame(performance.now());
    },
    dispose() {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      composer.dispose();
      target.dispose();
      renderer.dispose();
      // Give the GPU memory back now rather than whenever the canvas is collected.
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
