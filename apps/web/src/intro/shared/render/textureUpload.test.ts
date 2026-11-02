import {
  BoxGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  ShaderMaterial,
  Texture,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { describe, expect, it } from 'vitest';

import { sceneTextures, uploadTextures } from './textureUpload';

describe('sceneTextures', () => {
  it('finds maps and uniform textures once each, render targets aside', () => {
    const map = new Texture();
    const rough = new Texture();
    const target = new WebGLRenderTarget(4, 4);
    const shared = new MeshStandardMaterial({ map, roughnessMap: rough });
    const shader = new ShaderMaterial({
      uniforms: { tex: { value: map }, mirror: { value: target.texture } },
    });
    const root = new Group();
    const geometry = new BoxGeometry();
    root.add(
      new Mesh(geometry, shared),
      new Mesh(geometry, shared),
      new Mesh(geometry, [shader, new MeshStandardMaterial()]),
    );

    expect([...sceneTextures(root)]).toEqual([map, rough]);
  });
});

describe('uploadTextures', () => {
  it('uploads every texture and rests once a slice runs over budget', async () => {
    const textures = [new Texture(), new Texture(), new Texture()];
    const root = new Group();
    for (const map of textures)
      root.add(new Mesh(new BoxGeometry(), new MeshStandardMaterial({ map })));
    const uploaded: Texture[] = [];
    const renderer = { initTexture: (t: Texture) => uploaded.push(t) } as unknown as WebGLRenderer;
    let rests = 0;

    await uploadTextures(renderer, root, {
      budgetMs: -1,
      rest: () => {
        rests += 1;
        return Promise.resolve();
      },
    });

    expect(uploaded).toEqual(textures);
    expect(rests).toBe(3);
  });
});
