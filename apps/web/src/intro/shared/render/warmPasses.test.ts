import {
  type Mesh,
  type Scene,
  ShaderMaterial,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import type { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { describe, expect, it } from 'vitest';

import { warmPasses } from './warmPasses';

describe('warmPasses', () => {
  it('compiles each pass into a target, the last one onto the screen', async () => {
    const blur = [new ShaderMaterial(), new ShaderMaterial()];
    const copy = new ShaderMaterial();
    const finish = new ShaderMaterial();
    const bright = new WebGLRenderTarget(2, 2);
    const passes = [
      { enabled: true, separableBlurMaterials: blur, bright, fsQuad: { material: copy } },
      { enabled: false, fsQuad: { material: new ShaderMaterial() } },
      { enabled: true, fsQuad: { material: finish } },
    ];
    const composer = {
      passes,
      renderToScreen: true,
      renderTarget1: new WebGLRenderTarget(2, 2),
      renderTarget2: new WebGLRenderTarget(2, 2),
    } as unknown as EffectComposer;
    let target: WebGLRenderTarget | null = null;
    const compiled: [WebGLRenderTarget | null, ShaderMaterial[], boolean][] = [];
    const inited: WebGLRenderTarget[] = [];
    const renderer = {
      getRenderTarget: () => target,
      setRenderTarget: (next: WebGLRenderTarget | null) => (target = next),
      initRenderTarget: (next: WebGLRenderTarget) => inited.push(next),
      compileAsync: (scene: Scene) => {
        const meshes = scene.children as Mesh[];
        const normals = meshes.some((mesh) => mesh.geometry.hasAttribute('normal'));
        compiled.push([target, meshes.map((mesh) => mesh.material as ShaderMaterial), normals]);
        return Promise.resolve(scene);
      },
    } as unknown as WebGLRenderer;

    await warmPasses(renderer, composer);

    expect(compiled).toEqual([
      [composer.renderTarget2, [...blur, copy], false],
      [null, [finish], false],
    ]);
    expect(inited).toEqual([bright, composer.renderTarget1, composer.renderTarget2]);
    expect(target).toBeNull();
  });
});
