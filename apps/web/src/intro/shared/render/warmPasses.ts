import {
  type BufferGeometry,
  type Material,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';
import type { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';

/** The materials and render targets a pass keeps as fields, or in arrays of them. */
function passParts(pass: object): { materials: Material[]; targets: WebGLRenderTarget[] } {
  const materials: Material[] = [];
  const targets: WebGLRenderTarget[] = [];
  const add = (value: unknown): void => {
    const part = value as Partial<Material & WebGLRenderTarget> | null;
    if ((part as { isShaderMaterial?: boolean } | null)?.isShaderMaterial) {
      materials.push(part as Material);
    } else if (part?.isWebGLRenderTarget) targets.push(part as WebGLRenderTarget);
  };
  for (const value of Object.values(pass)) {
    if (Array.isArray(value)) value.forEach(add);
    else add(value);
  }
  const quad = (pass as { fsQuad?: { material?: unknown } }).fsQuad;
  add(quad?.material);
  return { materials, targets };
}

/**
 * Gets the composer's passes ready before their first frame: allocates their
 * render targets and compiles their shaders off the main thread (with
 * KHR_parallel_shader_compile), so the first frame does not wait for them.
 * Each pass but the last draws into a target, which its programs depend on.
 * The output pass picks its defines on its first render, so its one program
 * still compiles then.
 */
export async function warmPasses(renderer: WebGLRenderer, composer: EffectComposer): Promise<void> {
  const passes = composer.passes.filter((pass) => pass.enabled);
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  // Like the passes' own quad: positions and uvs, no normals, which the
  // programs would otherwise be keyed on.
  const geometry: BufferGeometry = new PlaneGeometry(2, 2).deleteAttribute('normal');
  const into = (target: WebGLRenderTarget | null, materials: Material[]): Promise<unknown> => {
    const scene = new Scene();
    for (const material of new Set(materials)) scene.add(new Mesh(geometry, material));
    const previous = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    try {
      return renderer.compileAsync(scene, camera);
    } finally {
      renderer.setRenderTarget(previous);
    }
  };
  const inner: Material[] = [];
  const last: Material[] = [];
  for (const [index, pass] of passes.entries()) {
    const { materials, targets } = passParts(pass);
    for (const target of targets) renderer.initRenderTarget(target);
    (index === passes.length - 1 && composer.renderToScreen ? last : inner).push(...materials);
  }
  renderer.initRenderTarget(composer.renderTarget1);
  renderer.initRenderTarget(composer.renderTarget2);
  try {
    await Promise.all([into(composer.renderTarget2, inner), into(null, last)]);
  } finally {
    geometry.dispose();
  }
}
