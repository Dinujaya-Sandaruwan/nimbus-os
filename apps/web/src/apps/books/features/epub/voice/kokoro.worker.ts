/** Runs the Kokoro speech model away from the page, one sentence at a time. */
import { env, KokoroTTS, type GenerateOptions } from 'kokoro-js';
import runtimeModule from '#ort/ort-wasm-simd-threaded.jsep.mjs?url';
import runtimeBinary from '#ort/ort-wasm-simd-threaded.jsep.wasm?url';

import { ProgressTally, type FromVoiceWorker, type ModelProgressEvent, type ToVoiceWorker } from './protocol';

const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';

// The runtime comes from this site rather than the library's default of a public CDN.
env.wasmPaths = { mjs: new URL(runtimeModule, self.location.href).href, wasm: new URL(runtimeBinary, self.location.href).href };

const send = (message: FromVoiceWorker, transfer: Transferable[] = []) => {
  self.postMessage(message, { transfer });
};

let tts: KokoroTTS | null = null;
let cancelledUpTo = 0;
let work: Promise<void> = Promise.resolve();

async function load(device: 'webgpu' | 'wasm', dtype: 'fp32' | 'fp16' | 'q8'): Promise<void> {
  const tally = new ProgressTally();
  try {
    tts = await KokoroTTS.from_pretrained(MODEL, {
      device,
      dtype,
      progress_callback: (event: ModelProgressEvent) => {
        const sum = tally.add(event);
        if (sum) send({ type: 'progress', ...sum });
      },
    });
    send({ type: 'ready' });
  } catch (error) {
    send({ type: 'load-failed', message: String(error) });
  }
}

async function speak(id: number, text: string, voice: string, speed: number): Promise<void> {
  if (id <= cancelledUpTo) {
    send({ type: 'cancelled', id });
    return;
  }
  if (!tts) {
    send({ type: 'speak-failed', id, message: 'The voice is not loaded' });
    return;
  }
  try {
    const { audio, sampling_rate: sampleRate } = await tts.generate(text, {
      voice: voice as GenerateOptions['voice'],
      speed,
    });
    // A copy, because the model's output may be a view of memory it still owns.
    const samples = audio.slice();
    send({ type: 'audio', id, samples, sampleRate }, [samples.buffer]);
  } catch (error) {
    send({ type: 'speak-failed', id, message: String(error) });
  }
}

self.onmessage = ({ data }: MessageEvent<ToVoiceWorker>) => {
  if (data.type === 'cancel') {
    cancelledUpTo = Math.max(cancelledUpTo, data.upTo);
    return;
  }
  // One at a time and in order: the model can't take overlapping runs.
  work = work.then(() =>
    data.type === 'load'
      ? load(data.device, data.dtype)
      : speak(data.id, data.text, data.voice, data.speed),
  );
};
