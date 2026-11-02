import {
  type Camera,
  HalfFloatType,
  type Material,
  type Object3D,
  type Scene,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

/** How long a warm-up step gives way to frames being drawn, at most, in ms. */
const GIVE_WAY_MS = 1500;
/** How often it looks again whether frames have stopped, or the GPU has finished, in ms. */
const LOOK_MS = 16;

interface Renderable extends Object3D {
  material: Material | Material[];
}

function isRenderable(object: Object3D): object is Renderable {
  const kind = object as Object3D & Record<string, unknown>;
  return !!(kind.isMesh || kind.isLine || kind.isPoints || kind.isSprite);
}

/** A mirror draws the whole scene again from its own hook, so it can't stand in for its material. */
function isMirror(object: Object3D): boolean {
  return !!(object as Object3D & { isReflector?: boolean }).isReflector;
}

/** What the camera can see, one object for each material. */
export function oneForEachMaterial(scene: Scene, camera: Camera): Renderable[] {
  const seen = new Set<Material>();
  const picked: Renderable[] = [];
  scene.traverseVisible((object) => {
    if (!isRenderable(object) || isMirror(object) || !object.layers.test(camera.layers)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (materials.every((material) => seen.has(material))) return;
    for (const material of materials) seen.add(material);
    picked.push(object);
  });
  return picked;
}

/** Draws `only` into `target`, with everything else hidden just for this draw. */
function drawAlone(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  target: WebGLRenderTarget,
  only: Object3D,
): void {
  const keep = new Set<Object3D>();
  for (let object: Object3D | null = only; object; object = object.parent) keep.add(object);
  const hidden: Object3D[] = [];
  scene.traverseVisible((object) => {
    if (isRenderable(object) && !keep.has(object)) hidden.push(object);
  });
  // Shadow maps owed to the next frame must not be drawn from this empty scene.
  const shadows = renderer.shadowMap.needsUpdate;
  const previous = renderer.getRenderTarget();
  for (const object of hidden) object.visible = false;
  renderer.shadowMap.needsUpdate = false;
  renderer.setRenderTarget(target);
  try {
    renderer.render(scene, camera);
  } finally {
    renderer.setRenderTarget(previous);
    renderer.shadowMap.needsUpdate = shadows;
    for (const object of hidden) object.visible = true;
  }
}

/** Resolves once the GPU has finished everything handed to it so far. */
function gpuFinished(gl: WebGL2RenderingContext): Promise<void> {
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  return new Promise((resolve) => {
    const look = (): void => {
      if (!sync || gl.isContextLost()) resolve();
      else if (gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.SIGNALED) {
        gl.deleteSync(sync);
        resolve();
      } else setTimeout(look, LOOK_MS);
    };
    look();
  });
}

export interface WarmSamplesOptions {
  /** Frames are being drawn: give them the GPU for now. */
  busy: () => boolean;
  /** The room is going away: leave the rest. */
  stopped: () => boolean;
}

/**
 * Gets the GPU ready to draw the scene at `samples` of MSAA, ahead of the
 * frame that first needs it. Metal builds a pipeline for each program at each
 * sample count, so on a cold cache the first frame at a new count holds up
 * everything for seconds, as long as the room's very first frame took. The
 * pipelines don't depend on a target's size, so each material is drawn on its
 * own into a tiny target, and the next only once the GPU has finished that
 * one: a frame drawn meanwhile waits for one pipeline rather than all of them.
 */
export async function warmSamples(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  samples: number,
  { busy, stopped }: WarmSamplesOptions,
): Promise<void> {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  // As the chains' scene target is made, or the pipelines wouldn't match.
  const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples });
  const quiet = async (): Promise<void> => {
    const until = performance.now() + GIVE_WAY_MS;
    while (busy() && !stopped() && performance.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, LOOK_MS));
    }
  };
  try {
    for (const object of oneForEachMaterial(scene, camera)) {
      await quiet();
      if (stopped()) return;
      drawAlone(renderer, scene, camera, target, object);
      await gpuFinished(gl);
    }
  } finally {
    target.dispose();
  }
}
