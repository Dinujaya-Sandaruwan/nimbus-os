import { BackSide, DoubleSide, FrontSide, MeshDepthMaterial, VSMShadowMap } from 'three';
import type {
  Camera,
  Light,
  Material,
  Object3D,
  Scene,
  Side,
  SpotLight,
  WebGLProgram,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';

/** A set of the scene's lights to draw with; every other light is hidden. */
export type LightSet = ReadonlySet<Light>;

/** How long one background compile slice may hold the main thread, in ms. */
const SLICE_MS = 6;
/** The same for a set the room is waiting on: fewer, longer slices finish it sooner. */
const URGENT_SLICE_MS = 40;
/** How often a background compile looks again whether the frames have stopped, in ms. */
const BUSY_RETRY_MS = 120;
/**
 * How many programs a background compile leaves with the driver at once. Handing
 * over a whole set queues seconds of work on a cold GPU cache, and the next frame
 * drawn waits behind all of it, holding up any click with it. A few at a time and
 * a frame waits for those few.
 */
const MAX_IN_FLIGHT = 2;

/** What the renderer keeps per material that the sets read to track compiles. */
interface MaterialState {
  currentProgram?: WebGLProgram & { isReady(): boolean };
}

type Program = WebGLProgram & { isReady(): boolean };

/** What compiling one set cost, kept for the dev bench. */
export interface CompileRecord {
  signature: string;
  /** When it started and became ready, in ms since the page opened. */
  started: number;
  ready: number;
  programs: number;
  slices: number;
  /** Main-thread time spent on it, and the longest single slice, in ms. */
  busyMs: number;
  longestMs: number;
}

interface Drawable extends Object3D {
  material: Material | Material[];
  isMesh?: boolean;
  isPoints?: boolean;
  isLine?: boolean;
  isSprite?: boolean;
  customDepthMaterial?: Material;
}

/** The material properties a shadow map's depth material copies. */
interface DepthSource extends Material {
  map?: unknown;
  alphaMap?: unknown;
  displacementMap?: unknown;
  displacementScale?: number;
  displacementBias?: number;
  wireframe?: boolean;
}

/** The side a shadow map draws a material's faces from (WebGLShadowMap's rule). */
const SHADOW_SIDE: Record<Side, Side> = {
  [FrontSide]: BackSide,
  [BackSide]: FrontSide,
  [DoubleSide]: DoubleSide,
};

export interface LightSets {
  /** Every light in the scene; the sets choose from these. */
  readonly lights: readonly Light[];
  /** The lights drawn right now. */
  readonly shown: LightSet;
  /** Whether every program `set` needs is compiled and linked. */
  isReady(set: LightSet): boolean;
  /** Whether `set` could be shown now: it or a set holding it is ready. */
  canShow(set: LightSet): boolean;
  /**
   * Compiles `set`'s programs in the background, a few ms at a time, after any
   * sets already queued (`first` jumps the queue). Resolves once it is ready.
   */
  prepare(set: LightSet, first?: boolean): Promise<void>;
  /** Shows `set` and compiles everything it needs now, waiting only on the driver. */
  warmUp(set: LightSet): Promise<void>;
  /**
   * Shows `set` if it is ready; otherwise the smallest ready set holding it,
   * while it compiles. Returns whether the lights drawn changed.
   */
  show(set: LightSet): boolean;
  /** What each background compile cost. */
  readonly log: readonly CompileRecord[];
  /** Stops background compiling. */
  dispose(): void;
}

/**
 * Lights at zero still cost every fragment their full evaluation, and a
 * shadowed one its shadow map too, so the lights that are dark are hidden.
 * Three.js compiles a program per material for each count of lights, so a
 * set is only shown once its programs are compiled: the first at warm-up,
 * the rest in the background in short slices, using
 * KHR_parallel_shader_compile where it exists so the driver links off the
 * main thread. Programs stay cached per material, so moving between ready
 * sets costs no compile. Programs depend on how many lights of each kind
 * there are, not which, so sets with the same counts share their readiness.
 *
 * `target` is a render target like the ones the scene is drawn into, so the
 * programs compiled are the variants drawing uses. `onShow` gets the
 * shadow-casting lights that have just come on, whose shadow maps may need
 * drawing. While `busy` says frames are being drawn back to back, background
 * compiles wait: the driver compiling alongside full-cost frames stalls both.
 * A set asked for with `first` (one the room is waiting on) goes ahead anyway.
 */
export function createLightSets(
  renderer: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  {
    target,
    onShow,
    busy = () => false,
    passMaterials = [],
  }: {
    target: WebGLRenderTarget;
    onShow?: (entered: Light[]) => void;
    busy?: () => boolean;
    passMaterials?: readonly Material[];
  },
): LightSets {
  const lights: Light[] = [];
  scene.traverse((object) => {
    if ((object as Light).isLight) lights.push(object as Light);
  });
  let shown: LightSet = new Set(lights.filter((light) => light.visible));
  const ready = new Set<string>();
  /** Every set asked for, so a ready one that holds another can stand in for it. */
  const known = new Map<string, LightSet>();
  interface Job {
    set: LightSet;
    /** The room is waiting on it: compile even while frames are drawn. */
    urgent: boolean;
    done: () => void;
    promise: Promise<void>;
  }
  const queue: Job[] = [];
  let working = false;
  let disposed = false;
  /** Read through a call: an await may have disposed the sets meanwhile. */
  const stopped = (): boolean => disposed;

  const keyOf = (set: LightSet): string =>
    lights.map((light) => (set.has(light) ? '1' : '0')).join('');

  const remember = (set: LightSet): void => {
    known.set(keyOf(set), set);
  };

  const holds = (outer: LightSet, inner: LightSet): boolean => {
    for (const light of inner) if (!outer.has(light)) return false;
    return true;
  };

  const isReady = (set: LightSet): boolean => ready.has(signature(set));

  /** The smallest set that is ready and holds `set`, or null. */
  const standIn = (set: LightSet): LightSet | null => {
    let best: LightSet | null = null;
    for (const candidate of [shown, ...known.values()]) {
      if (candidate !== shown && !isReady(candidate)) continue;
      if (!holds(candidate, set)) continue;
      if (!best || candidate.size < best.size) best = candidate;
    }
    return best;
  };

  /** Hides every light outside `set`, and returns how to put them back. */
  const swap = (set: LightSet): (() => void) => {
    const before = lights.map((light) => light.visible);
    for (const light of lights) light.visible = set.has(light);
    return () => lights.forEach((light, i) => (light.visible = before[i] ?? true));
  };

  const apply = (set: LightSet): void => {
    const entered = lights.filter((light) => set.has(light) && !shown.has(light));
    for (const light of lights) light.visible = set.has(light);
    shown = set;
    const shadowed = entered.filter((light) => light.castShadow);
    if (shadowed.length) onShow?.(shadowed);
  };

  /**
   * One object per material and per what about the object changes its
   * program (instancing, morphs, vertex colours, extra UVs), so each program
   * is compiled once without walking all of the scene's meshes.
   */
  const drawables = (): Drawable[] => {
    const seen = new Set<string>();
    const out: Drawable[] = [];
    scene.traverse((object) => {
      const mesh = object as Drawable;
      if (!(mesh.isMesh || mesh.isPoints || mesh.isLine || mesh.isSprite)) return;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const key = `${materials.map((m) => m.uuid).join()}|${shapeOf(mesh)}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(mesh);
    });
    return out;
  };

  /** Depth materials like the ones the shadow maps draw each material with. */
  const depthMaterials = new Map<Material, MeshDepthMaterial>();
  const depthFor = (material: DepthSource): MeshDepthMaterial => {
    let depth = depthMaterials.get(material);
    if (!depth) {
      depth = new MeshDepthMaterial();
      depthMaterials.set(material, depth);
    }
    // The properties WebGLShadowMap copies over, which pick the program.
    const vsm = renderer.shadowMap.type === VSMShadowMap;
    depth.side = material.shadowSide ?? (vsm ? material.side : SHADOW_SIDE[material.side]);
    depth.wireframe = material.wireframe ?? false;
    depth.alphaMap = (material.alphaMap ?? null) as MeshDepthMaterial['alphaMap'];
    depth.alphaTest = material.alphaToCoverage ? 0.5 : material.alphaTest;
    depth.map = (material.map ?? null) as MeshDepthMaterial['map'];
    depth.clipShadows = material.clipShadows;
    depth.clippingPlanes = material.clippingPlanes;
    depth.displacementMap = (material.displacementMap ??
      null) as MeshDepthMaterial['displacementMap'];
    depth.displacementScale = material.displacementScale ?? 1;
    depth.displacementBias = material.displacementBias ?? 0;
    return depth;
  };

  /**
   * The same objects as drawn by the passes that swap their materials, which
   * also need a program per set of lights: each mesh's shape with every
   * `passMaterials` material, and, when `set` has a shadowed light, each
   * shadow caster with its depth material.
   */
  const standIns = (set: LightSet, objects: Drawable[]): Drawable[] => {
    const out: Drawable[] = [];
    const as = (object: Drawable, material: Material | Material[]): void => {
      const standIn = Object.create(object) as Drawable;
      standIn.material = material;
      out.push(standIn);
    };
    const shapes = new Set<string>();
    for (const object of objects) {
      if (!object.isMesh) continue;
      const shape = shapeOf(object);
      if (shapes.has(shape)) continue;
      shapes.add(shape);
      passMaterials.forEach((material) => as(object, material));
    }
    if ([...set].some((light) => light.castShadow)) {
      for (const object of objects) {
        if (!object.castShadow) continue;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        as(object, object.customDepthMaterial ?? materials.map(depthFor));
      }
    }
    return out;
  };

  /** Compiles `chunk` as drawn with `set`, without anything drawn seeing the swap. */
  const compileChunk = (set: LightSet, chunk: Drawable[]): Set<Program> => {
    const restore = swap(set);
    const before = renderer.getRenderTarget();
    const count = renderer.info.programs?.length ?? 0;
    const programs = new Set<Program>();
    try {
      renderer.setRenderTarget(target);
      const root = {
        traverse: (visit: (object: Object3D) => void) => chunk.forEach(visit),
        traverseVisible: () => undefined,
      } as unknown as Object3D;
      const materials = renderer.compile(root, camera, scene);
      for (const material of materials) {
        const program = (renderer.properties.get(material) as MaterialState).currentProgram;
        if (program) programs.add(program);
      }
      // Two-sided transparent materials compile a program per side.
      for (const program of renderer.info.programs?.slice(count) ?? []) {
        programs.add(program as Program);
      }
    } finally {
      renderer.setRenderTarget(before);
      restore();
    }
    return programs;
  };

  const nextSlice = (): Promise<void> =>
    new Promise((resolve) => {
      // A set the room is waiting on goes on after any frame due, not at idle,
      // which frames drawn back to back leave little of.
      if (urgent()) setTimeout(resolve, 0);
      else if ('requestIdleCallback' in window)
        window.requestIdleCallback(() => resolve(), { timeout: 50 });
      else setTimeout(resolve, 0);
    });

  const log: CompileRecord[] = [];

  const urgent = (): boolean => queue.some((job) => job.urgent);

  const nextQuietSlice = async (): Promise<void> => {
    await nextSlice();
    while (!urgent() && busy() && !stopped()) {
      await new Promise((resolve) => setTimeout(resolve, BUSY_RETRY_MS));
    }
  };

  /**
   * Compiles one job's set; false if it stopped early, for disposal or for a
   * set the room is waiting on. Starting again later is cheap: the programs
   * already compiled stay cached.
   */
  const compileInBackground = async (job: Job): Promise<boolean> => {
    const interrupted = (): boolean => stopped() || (!job.urgent && urgent());
    const { set } = job;
    const record: CompileRecord = {
      signature: signature(set),
      started: performance.now(),
      ready: 0,
      programs: 0,
      slices: 0,
      busyMs: 0,
      longestMs: 0,
    };
    log.push(record);
    const timed = (start: number): void => {
      const ms = performance.now() - start;
      record.slices += 1;
      record.busyMs += ms;
      record.longestMs = Math.max(record.longestMs, ms);
    };
    const objects = drawables();
    const list = [...objects, ...standIns(set, objects)];
    const pending = new Set<Program>();
    const sliceMs = (): number => (job.urgent ? URGENT_SLICE_MS : SLICE_MS);
    /**
     * Once the driver has linked a program, looks up its uniforms and attributes
     * now rather than in the first frame that draws with it.
     */
    const collectLinked = (start: number): void => {
      for (const program of pending) {
        if (performance.now() - start > sliceMs()) break;
        if (!program.isReady()) continue;
        program.getUniforms();
        program.getAttributes();
        pending.delete(program);
      }
    };
    // Materials share programs: one already collected mustn't count as in flight again.
    const seen = new Set<Program>();
    let index = 0;
    while (index < list.length) {
      await nextQuietSlice();
      if (interrupted()) return false;
      const start = performance.now();
      collectLinked(start);
      // One object per compile() call: a single new program can take a while.
      while (
        index < list.length &&
        performance.now() - start < sliceMs() &&
        (job.urgent || pending.size < MAX_IN_FLIGHT)
      ) {
        const chunk = list.slice(index, index + 1);
        index += chunk.length;
        compileChunk(set, chunk).forEach((program) => {
          if (seen.has(program)) return;
          seen.add(program);
          pending.add(program);
        });
      }
      timed(start);
    }
    record.programs = seen.size;
    while (pending.size) {
      await nextQuietSlice();
      if (interrupted()) return false;
      const start = performance.now();
      collectLinked(start);
      timed(start);
    }
    record.ready = performance.now();
    return true;
  };

  const work = async (): Promise<void> => {
    if (working) return;
    working = true;
    while (queue.length && !disposed) {
      const job = queue.find((queued) => queued.urgent) ?? queue[0];
      if (!job) break;
      const finished = isReady(job.set) || (await compileInBackground(job));
      if (stopped()) break;
      if (!finished) continue;
      ready.add(signature(job.set));
      queue.splice(queue.indexOf(job), 1);
      job.done();
    }
    working = false;
  };

  return {
    lights,
    log,
    get shown() {
      return shown;
    },
    isReady,
    canShow: (set) => isReady(set) || standIn(set) !== null,
    prepare(set, first = false) {
      remember(set);
      if (isReady(set)) return Promise.resolve();
      const queued = queue.find((job) => signature(job.set) === signature(set));
      if (queued) {
        if (first) queued.urgent = true;
        return queued.promise;
      }
      let done = (): void => undefined;
      const promise = new Promise<void>((resolve) => (done = resolve));
      const job: Job = { set, urgent: first, done, promise };
      queue.push(job);
      void work();
      return promise;
    },
    async warmUp(set) {
      remember(set);
      apply(set);
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      // The whole scene, hidden objects too, and the passes' stand-ins with it.
      const extra = standIns(set, drawables());
      const root = {
        traverse: (visit: (object: Object3D) => void) => {
          scene.traverse(visit);
          extra.forEach(visit);
        },
        traverseVisible: () => undefined,
      } as unknown as Object3D;
      const compiled = renderer.compileAsync(root, camera, scene);
      renderer.setRenderTarget(before);
      await compiled;
      ready.add(signature(set));
    },
    show(set) {
      remember(set);
      const sameAsShown = set.size === shown.size && holds(shown, set);
      if (sameAsShown) return false;
      if (isReady(set)) {
        apply(set);
        return true;
      }
      void this.prepare(set, true);
      const best = standIn(set);
      if (!best || best === shown) return false;
      apply(best);
      return true;
    },
    dispose() {
      disposed = true;
      queue.splice(0).forEach((job) => job.done());
      depthMaterials.forEach((depth) => depth.dispose());
      depthMaterials.clear();
    },
  };
}

/**
 * What about an object, other than its material, picks its program:
 * instancing, morphs, vertex colours, extra UVs.
 */
function shapeOf(object: Drawable): string {
  const mesh = object as Drawable & {
    isInstancedMesh?: boolean;
    isBatchedMesh?: boolean;
    isSkinnedMesh?: boolean;
    instanceColor?: unknown;
    morphTexture?: unknown;
    _colorsTexture?: unknown;
    geometry?: {
      attributes: Record<string, { itemSize: number }>;
      morphAttributes: Record<string, unknown>;
    };
  };
  const attributes = mesh.geometry?.attributes ?? {};
  // By flag, not `type`: an InstancedMesh can be named a plain Mesh.
  return [
    mesh.type,
    mesh.isInstancedMesh ? 'instanced' : '',
    mesh.isBatchedMesh ? 'batched' : '',
    mesh.isSkinnedMesh ? 'skinned' : '',
    mesh.instanceColor ? 'instanceColor' : '',
    mesh.morphTexture ? 'morphTexture' : '',
    mesh._colorsTexture ? 'batchColor' : '',
    ...Object.keys(attributes).map((name) => `${name}${attributes[name]?.itemSize ?? 0}`),
    ...Object.keys(mesh.geometry?.morphAttributes ?? {}).map((name) => `morph:${name}`),
  ].join();
}

/**
 * What about a set of lights picks the program: how many of each kind there
 * are, and how many of them cast shadows (or project a texture, for spots).
 */
function signature(set: LightSet): string {
  const counts: Record<string, number> = {};
  const add = (key: string): void => {
    counts[key] = (counts[key] ?? 0) + 1;
  };
  for (const light of set) {
    add(light.type);
    if (light.castShadow) add(`${light.type}:shadow`);
    if ((light as SpotLight).isSpotLight && (light as SpotLight).map) add('SpotLight:map');
  }
  return Object.keys(counts)
    .sort()
    .map((key) => `${key}=${counts[key]}`)
    .join();
}
