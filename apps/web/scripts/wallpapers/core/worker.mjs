// A render worker: repeatedly takes the next task of a pass from a shared
// counter. Tasks only write to their own pixels, so the order they run in cannot
// change the picture.
import { parentPort, workerData } from 'node:worker_threads';

import { SCENES } from '../scenes/index.mjs';

const { id, W, H, ss, fbBuffer, counterBuffer } = workerData;
const fb = new Float32Array(fbBuffer);
const counter = new Int32Array(counterBuffer);
const passes = SCENES[id].createPasses({ W, H, ss, fb, scale: W / 3840 });

parentPort.on('message', ({ pass }) => {
  const { count, run } = passes[pass];
  for (;;) {
    const i = Atomics.add(counter, 0, 1);
    if (i >= count) break;
    run(i);
  }
  parentPort.postMessage('done');
});
