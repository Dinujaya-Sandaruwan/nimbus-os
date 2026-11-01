/**
 * Development-only benchmark for the room, loaded by `?bench` on the dev
 * server (see intro.ts). It renders a fixed set of camera poses with the
 * clock, the sky, the curtains and the chalk note held still, and records
 * for each: milliseconds per frame (each frame waited for with readPixels),
 * the main-thread time spent issuing it, draw calls and triangles over
 * every pass, and a PNG for pixel diffs.
 *
 * In the console:
 *   await __bench.run({ time: 'night', pr: 1 })  // numbers per pose
 *   await __bench.run({ time: 'day', frames: 15, passes: 3 }) // steadier timings
 *   await __bench.save('baseline')              // keep this run's PNGs and numbers (IndexedDB)
 *   await __bench.diff('baseline')              // compare this run with a saved one
 *   await __bench.idle(5)                       // frames the live loop draws per second at rest
 *   await __bench.send('http://127.0.0.1:5199/run', { width: 480 }) // POST PNGs + numbers to a local file sink
 */
import {
  type DataTexture,
  type Object3D,
  type PerspectiveCamera,
  type Texture,
  Vector3,
  type WebGLRenderTarget,
} from 'three';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';

import type { Pose } from '@/intro/features/camera/rig';
import type { TimeOfDay } from '@/intro/features/daylight';
import { EVENING } from '@/intro/shared/render/daylight';
import type { Stage } from '@/intro/shared/render/stage';

import { type PixelDiff, pixelDiff } from './benchDiff';

/** What the bench needs from the room, composed in intro.ts. */
export interface BenchRoom {
  stage: Stage;
  homePose(): Pose;
  noticePose(): Pose;
  /**
   * Holds the room still at a light level (0 night to 1 day): clock, note,
   * hover, and the lights that level draws with, once they are compiled.
   */
  freeze(level: number): Promise<void>;
  /** Hands the room back to the live loop at its own time of day. */
  thaw(): void;
}

interface RunOptions {
  time?: TimeOfDay;
  /** Pixel ratio pinned for the run. */
  pr?: number;
  /** Timed frames per pose, after the warm-up. */
  frames?: number;
  /** Only these poses (by name). */
  only?: string[];
  /**
   * Times through every pose; each keeps its fastest median. The GPU clock
   * wanders between passes, so 3 gives steadier numbers than one long pass.
   */
  passes?: number;
  /**
   * Extra poses rendered after the named ones, by name: [position, target, fov].
   * For close-ups of one object, e.g. `{ duck: [[1.5, 1, -1.6], [1.36, 0.8, -1.9], 30] }`.
   */
  extra?: Record<string, [Vec3, Vec3, number?]>;
}

type Vec3 = [number, number, number];

interface Result {
  pose: string;
  time: TimeOfDay;
  pr: number;
  width: number;
  height: number;
  ms: number;
  /** Main-thread time to issue one frame, before the GPU is waited for. */
  cpu: number;
  calls: number;
  triangles: number;
  png: Blob;
}

const LEVEL: Record<TimeOfDay, number> = { night: 0, evening: EVENING, day: 1 };
/** What performance.now reads while a pose renders, so time-driven shaders hold still. */
const FROZEN_NOW = 123_456;
const WARM_UP = 2;

const pose = (position: [number, number, number], target: [number, number, number], fov = 45) => ({
  position: new Vector3(...position),
  target: new Vector3(...target),
  fov,
});

function poses(room: BenchRoom): [string, () => Pose][] {
  return [
    ['home', () => room.homePose()],
    ['desk', () => pose([1.35, 1.22, -0.95], [1.45, 0.86, -2.05])],
    ['window', () => pose([0.7, 1.45, 1.0], [-2.6, 1.45, 0.25], 50)],
    ['shelf', () => pose([1.55, 1.55, -1.0], [2.05, 1.82, -2.2])],
    ['corner', () => pose([2.45, 2.25, 2.2], [-1.2, 0.9, -1.9], 60)],
    ['notice', () => room.noticePose()],
  ];
}

function place(camera: PerspectiveCamera, at: Pose): void {
  camera.position.copy(at.position);
  camera.fov = at.fov;
  camera.updateProjectionMatrix();
  camera.lookAt(at.target);
  camera.updateMatrixWorld();
}

/** Seeded generator, standing in for Math.random. */
function mulberry(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The AO denoiser's noise texture is rolled with Math.random on every page
 * load; roll it again from a fixed seed so screenshots match across reloads.
 */
function seedAoNoise(stage: Stage): void {
  for (const pass of stage.composer.passes) {
    if (!(pass instanceof GTAOPass)) continue;
    const random = Math.random;
    Math.random = mulberry(7);
    const noise = (pass as unknown as { _generateNoise(): DataTexture })._generateNoise();
    Math.random = random;
    pass.pdNoiseTexture.dispose();
    pass.pdNoiseTexture = noise;
    const uniform = pass.pdMaterial.uniforms.tNoise;
    if (uniform) uniform.value = noise;
  }
}

/** Rough GPU bytes of every render target the composers and their passes hold. */
function targetBytes(stage: Stage): number {
  const seen = new Set<WebGLRenderTarget>();
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(visit);
    else if ((value as WebGLRenderTarget | null)?.isRenderTarget)
      seen.add(value as WebGLRenderTarget);
  };
  for (const composer of [stage.composer, stage.motionComposer]) {
    if (!composer) continue;
    visit(composer.renderTarget1);
    visit(composer.renderTarget2);
    for (const pass of composer.passes) Object.values(pass).forEach(visit);
  }
  let bytes = 0;
  for (const target of seen) {
    const pixels = target.width * target.height;
    const texel = target.texture.type === 1016 /* HalfFloatType */ ? 8 : 4;
    const samples = Math.max(target.samples, 1);
    bytes += pixels * texel; // the (resolved) texture
    if (target.samples > 0) bytes += pixels * texel * samples; // multisampled colour
    if (target.depthBuffer) bytes += pixels * 4 * samples;
  }
  return bytes;
}

/** Bytes per texel of the formats the room uploads; anything else counts as RGBA8. */
const TEXEL: Partial<Record<number, number>> = { 1016: 8 /* HalfFloat */, 1015: 16 /* Float */ };

/** Rough GPU bytes of one texture: its image at its texel size, plus a third for mipmaps. */
function textureBytes(texture: Texture): number {
  const image = texture.image as { width?: number; height?: number; depth?: number } | null;
  const images = Array.isArray(texture.image) ? (texture.image as (typeof image)[]) : [image];
  let bytes = 0;
  for (const level of images) {
    const width = level?.width ?? 0;
    const height = level?.height ?? 0;
    bytes += width * height * (level?.depth ?? 1) * (TEXEL[texture.type] ?? 4);
  }
  const mipped = texture.generateMipmaps && texture.minFilter >= 1004; /* a mipmap filter */
  return mipped ? (bytes * 4) / 3 : bytes;
}

/**
 * Every texture the scene's materials, uniforms and environment use, once
 * each, with the path of the first object found using it.
 */
function sceneTextures(root: Object3D, extra: (Texture | null)[]): Map<Texture, string> {
  const found = new Map<Texture, string>();
  let user = 'scene';
  const take = (value: unknown): void => {
    if ((value as Texture | null)?.isTexture && !found.has(value as Texture))
      found.set(value as Texture, user);
  };
  extra.forEach(take);
  root.traverse((object) => {
    const names: string[] = [];
    for (let o: Object3D | null = object; o; o = o.parent) if (o.name) names.unshift(o.name);
    user = names.slice(-3).join('/') || object.type;
    const { material } = object as Object3D & { material?: unknown };
    for (const m of Array.isArray(material) ? material : [material]) {
      if (!m || typeof m !== 'object') continue;
      Object.values(m as Record<string, unknown>).forEach(take);
      const uniforms = (m as { uniforms?: Record<string, { value: unknown }> }).uniforms;
      if (uniforms) Object.values(uniforms).forEach((u) => take(u.value));
    }
  });
  return found;
}

const DB = 'intro-bench';

function store(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('runs');
    open.onerror = () => reject(open.error ?? new Error('IndexedDB'));
    open.onsuccess = () => resolve(open.result.transaction('runs', mode).objectStore('runs'));
  });
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB'));
  });
}

async function load(name: string): Promise<Result | undefined> {
  const runs = await store('readonly');
  return request(runs.get(name) as IDBRequest<Result | undefined>);
}

const key = (r: { time: string; pose: string; pr: number }) => `${r.time}/${r.pose}/${r.pr}`;
const nextTask = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A PNG scaled down to `width`, keeping its aspect ratio. */
async function scale(png: Blob, width: number): Promise<Blob> {
  const bitmap = await createImageBitmap(png);
  const height = Math.round((bitmap.height / bitmap.width) * width);
  const small = new OffscreenCanvas(width, height);
  const ctx = small.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, height);
  }
  bitmap.close();
  return small.convertToBlob({ type: 'image/png' });
}

export function installBench(room: BenchRoom): void {
  const { stage } = room;
  const { renderer, camera, composer, canvas } = stage;
  const gl = renderer.getContext();
  const sample = new Uint8Array(4);
  const realNow = performance.now.bind(performance);
  let last: Result[] = [];
  seedAoNoise(stage);

  /** Waits for the GPU to finish everything queued so far. */
  function sync(): void {
    renderer.setRenderTarget(null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, sample);
  }

  function frozen<T>(work: () => T): T {
    performance.now = () => FROZEN_NOW;
    try {
      return work();
    } finally {
      performance.now = realNow;
    }
  }

  function measure(name: string, at: Pose, time: TimeOfDay, pr: number, frames: number) {
    place(camera, at);
    for (let i = 0; i < WARM_UP; i++) frozen(() => composer.render(0));
    sync();
    renderer.info.autoReset = false;
    renderer.info.reset();
    frozen(() => composer.render(0));
    const { calls, triangles } = renderer.info.render;
    renderer.info.autoReset = true;
    sync();
    // Median, not mean: one stray stall (GC, another tab) shouldn't move a pose's time.
    const times: number[] = [];
    const cpuTimes: number[] = [];
    for (let i = 0; i < frames; i++) {
      const start = realNow();
      frozen(() => composer.render(0));
      cpuTimes.push(realNow() - start);
      sync();
      times.push(realNow() - start);
    }
    const median = (values: number[]): number =>
      values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
    const ms = median(times);
    const cpu = median(cpuTimes);
    // The drawing buffer still holds the last frame until this task ends.
    const png = new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob'))), 'image/png'),
    );
    return png.then((blob) => ({
      pose: name,
      time,
      pr,
      width: canvas.width,
      height: canvas.height,
      ms: Math.round(ms * 10) / 10,
      cpu: Math.round(cpu * 10) / 10,
      calls,
      triangles,
      png: blob,
    }));
  }

  const summary = (results: Result[]) => results.map(({ png: _png, ...numbers }) => numbers);

  const bench = {
    async run({
      time = 'night',
      pr = 1,
      frames = 8,
      only,
      passes = 1,
      extra = {},
    }: RunOptions = {}) {
      const before = renderer.getPixelRatio();
      stage.stop();
      try {
        await room.freeze(LEVEL[time]);
        stage.setPixelRatio(pr);
        const results: Result[] = [];
        for (let pass = 0; pass < passes; pass++) {
          const close = Object.entries(extra).map(
            ([name, [position, target, fov]]): [string, () => Pose] => [
              name,
              () => pose(position, target, fov),
            ],
          );
          for (const [name, at] of [...poses(room), ...close]) {
            if (only && !only.includes(name) && !(name in extra)) continue;
            await nextTask();
            const result = await measure(name, at(), time, pr, frames);
            const best = results.findIndex((r) => r.pose === name);
            if (best < 0) results.push(result);
            else if (result.ms < (results[best]?.ms ?? Infinity)) results[best] = result;
          }
        }
        last = last.filter((r) => !results.some((n) => key(n) === key(r))).concat(results);
        return summary(results);
      } finally {
        stage.setPixelRatio(before);
        room.thaw();
        stage.start();
      }
    },

    /** This session's results so far, without the PNGs. */
    results: () => summary(last),

    /** Renderer counts and estimates of render-target and texture memory, in MB. */
    memory() {
      const { geometries, textures } = renderer.info.memory;
      const used = sceneTextures(stage.scene, [stage.scene.environment]);
      let bytes = 0;
      for (const texture of used.keys()) bytes += textureBytes(texture);
      return {
        geometries,
        textures,
        sceneTextures: used.size,
        texturesMB: Math.round(bytes / 2 ** 20),
        programs: renderer.info.programs?.length ?? 0,
        targetsMB: Math.round(targetBytes(stage) / 2 ** 20),
        pixelRatio: renderer.getPixelRatio(),
        canvas: [canvas.width, canvas.height],
      };
    },

    /** The scene's biggest textures by estimated GPU memory, in MB. */
    textures(count = 20) {
      return [...sceneTextures(stage.scene, [stage.scene.environment])]
        .map(([texture, user]) => {
          const image = texture.image as { width?: number; height?: number } | null;
          return {
            name: texture.name || user,
            size: `${image?.width ?? 0}x${image?.height ?? 0}`,
            mips: texture.generateMipmaps,
            MB: Math.round((textureBytes(texture) / 2 ** 20) * 100) / 100,
          };
        })
        .sort((a, b) => b.MB - a.MB)
        .slice(0, count);
    },

    /** Frames the live loop renders per second over `seconds` with nobody touching anything. */
    async idle(seconds = 5) {
      let count = 0;
      const restore = [stage.composer, stage.motionComposer].map((chain) => {
        if (!chain) return () => undefined;
        const render = chain.render.bind(chain);
        chain.render = (dt?: number) => {
          count += 1;
          render(dt);
        };
        return () => (chain.render = render);
      });
      await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
      restore.forEach((undo) => undo());
      return Math.round((count / seconds) * 100) / 100;
    },

    /** Keeps the PNGs and numbers of every result so far under `name`. */
    async save(name = 'baseline') {
      for (const result of last) {
        await request((await store('readwrite')).put(result, `${name}/${key(result)}`));
      }
      return last.length;
    },

    /** Compares every result so far with the same pose, time and ratio saved under `name`. */
    async diff(name = 'baseline', threshold = 8) {
      const rows: (PixelDiff & { key: string; ms: string; cpu: string; calls: string })[] = [];
      for (const result of last) {
        const saved = await load(`${name}/${key(result)}`);
        if (!saved) continue;
        const d = await pixelDiff(saved.png, result.png, { threshold });
        rows.push({
          key: key(result),
          ...d,
          meanAbs: Math.round(d.meanAbs * 1000) / 1000,
          overPct: Math.round(d.overPct * 1000) / 1000,
          ms: `${saved.ms} -> ${result.ms}`,
          cpu: `${(saved as Partial<Result>).cpu ?? '?'} -> ${result.cpu}`,
          calls: `${saved.calls} -> ${result.calls}`,
        });
      }
      return rows;
    },

    /** A heat map of where a result differs from the saved one, as a data URL. */
    async heat(resultKey: string, name = 'baseline') {
      const result = last.find((r) => key(r) === resultKey);
      const saved = await load(`${name}/${resultKey}`);
      if (!result || !saved) return null;
      const { heat } = await pixelDiff(saved.png, result.png, { heat: true });
      return heat ? bench.toDataUrl(heat) : null;
    },

    /**
     * POSTs every result of the last run to a local file sink (any server that
     * writes request bodies to disk): one PNG per result, scaled to `width` if
     * given, plus `<name>.json` with the numbers and memory. Returns the count sent.
     */
    async send(base: string, { name = 'numbers', width }: { name?: string; width?: number } = {}) {
      const post = (path: string, body: Blob | string) =>
        fetch(`${base}/${path}`, { method: 'POST', body }).then((r) => {
          if (!r.ok) throw new Error(`${path}: ${r.status}`);
        });
      for (const result of last) {
        const png = width ? await scale(result.png, width) : result.png;
        await post(`${result.time}-${result.pose}-pr${result.pr}.png`, png);
      }
      await post(
        `${name}.json`,
        JSON.stringify({ results: summary(last), memory: bench.memory() }, null, 2),
      );
      return last.length;
    },

    toDataUrl(blob: Blob): Promise<string> {
      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.readAsDataURL(blob);
      });
    },

    pixelDiff,
  };

  Object.assign(window, { __bench: bench });
  console.info('[bench] window.__bench is ready');
}
