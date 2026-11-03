// Renders one scene to 8-bit sRGB across a pool of worker threads.
import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';

import { SCENES } from '../scenes/index.mjs';
import { develop } from './post.mjs';

/** @returns {Promise<Uint8Array>} interleaved RGB */
export async function renderScene(id, { W, H, ss }) {
  const scene = SCENES[id];
  if (!scene) throw new Error(`Unknown wallpaper ${id}`);
  const fbBuffer = new SharedArrayBuffer(W * H * 4 * 4);
  const counterBuffer = new SharedArrayBuffer(4);
  const fb = new Float32Array(fbBuffer);
  const counter = new Int32Array(counterBuffer);
  const passes = scene.createPasses({ W, H, ss, fb, scale: W / 3840 });

  const workers = Array.from(
    { length: Math.max(1, availableParallelism()) },
    () =>
      new Worker(new URL('./worker.mjs', import.meta.url), {
        workerData: { id, W, H, ss, fbBuffer, counterBuffer },
        resourceLimits: { maxOldGenerationSizeMb: 2048 },
      }),
  );

  for (let pass = 0; pass < passes.length; pass++) {
    Atomics.store(counter, 0, 0);
    await Promise.all(
      workers.map(
        (worker) =>
          new Promise((resolve, reject) => {
            const onError = (error) => reject(error);
            worker.once('error', onError);
            worker.once('message', () => {
              worker.off('error', onError);
              resolve();
            });
            worker.postMessage({ pass });
          }),
      ),
    );
  }
  await Promise.all(workers.map((worker) => worker.terminate()));
  return develop(fb, W, H, scene.film);
}
