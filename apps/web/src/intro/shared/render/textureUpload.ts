import type { Material, Mesh, Object3D, Texture, WebGLRenderer } from 'three';

/** Every texture the materials under `root` sample, render targets aside. */
export function sceneTextures(root: Object3D): Set<Texture> {
  const textures = new Set<Texture>();
  const add = (value: unknown): void => {
    const texture = value as Texture | null;
    if (texture?.isTexture && !texture.isRenderTargetTexture) textures.add(texture);
  };
  const seen = new Set<Material>();
  root.traverse((object) => {
    const { material } = object as Partial<Mesh>;
    if (!material) return;
    for (const one of Array.isArray(material) ? material : [material]) {
      if (seen.has(one)) continue;
      seen.add(one);
      for (const value of Object.values(one)) add(value);
      const { uniforms } = one as Material & { uniforms?: Record<string, { value: unknown }> };
      if (uniforms) for (const uniform of Object.values(uniforms)) add(uniform.value);
    }
  });
  return textures;
}

/**
 * Sends the scene's textures to the GPU ahead of the first frame, a slice at
 * a time: after `budgetMs` of uploads it awaits `rest`, so no single task
 * pays for all of them (on the first frame they took over two seconds).
 */
export async function uploadTextures(
  renderer: WebGLRenderer,
  root: Object3D,
  options: { rest: () => Promise<void>; budgetMs?: number; onProgress?: (done: number) => void },
): Promise<void> {
  const { rest, budgetMs = 40, onProgress } = options;
  const textures = [...sceneTextures(root)];
  let from = performance.now();
  for (const [index, texture] of textures.entries()) {
    renderer.initTexture(texture);
    if (performance.now() - from < budgetMs) continue;
    onProgress?.((index + 1) / textures.length);
    await rest();
    from = performance.now();
  }
}
