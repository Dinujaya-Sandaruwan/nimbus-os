/**
 * The natural voice: a speech model in a worker, downloaded the first time someone
 * presses play and kept in the browser's cache after that. The worker outlives any one
 * book, so a loaded model is ready for the next, until a few idle minutes free its memory.
 */
import type { AudioClip } from './playback';
import type { FromVoiceWorker, ToVoiceWorker, VoiceDevice, VoiceDtype } from './protocol';

export interface VoicePlan {
  device: VoiceDevice;
  dtype: VoiceDtype;
}

export interface Download {
  loaded: number;
  total: number;
}

const IDLE_MS = 3 * 60_000;

/** Best first: the graphics card if there is one, then the much smaller model on the CPU. */
export async function voicePlans(): Promise<VoicePlan[]> {
  const cpu: VoicePlan = { device: 'wasm', dtype: 'q8' };
  try {
    // Not every browser has it, whatever the types say.
    const { gpu } = navigator as unknown as { gpu?: GPU };
    const adapter = await gpu?.requestAdapter();
    if (adapter) return [{ device: 'webgpu', dtype: 'fp32' }, cpu];
  } catch {
    // No usable graphics card.
  }
  return [cpu];
}

interface Waiting {
  resolve: (clip: AudioClip) => void;
  reject: (error: Error) => void;
}

export class VoiceCancelled extends Error {}

class NaturalVoice {
  private worker: Worker | null = null;
  private ready: Promise<VoicePlan> | null = null;
  private plan: VoicePlan | null = null;
  private lastId = 0;
  private waiting = new Map<number, Waiting>();
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private onProgress: ((download: Download) => void) | null = null;
  private onLoaded: ((message: FromVoiceWorker) => void) | null = null;

  private spawn(): Worker {
    const worker = new Worker(new URL('./kokoro.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<FromVoiceWorker>) => {
      this.receive(data);
    };
    worker.onerror = (event) => {
      this.fail(new Error(event.message || 'The voice stopped working'));
    };
    this.worker = worker;
    return worker;
  }

  private post(message: ToVoiceWorker): void {
    this.worker?.postMessage(message);
  }

  private receive(message: FromVoiceWorker): void {
    switch (message.type) {
      case 'progress':
        this.onProgress?.({ loaded: message.loaded, total: message.total });
        break;
      case 'ready':
      case 'load-failed':
        this.onLoaded?.(message);
        break;
      case 'audio': {
        const waiting = this.waiting.get(message.id);
        this.waiting.delete(message.id);
        waiting?.resolve({ samples: message.samples, sampleRate: message.sampleRate });
        break;
      }
      case 'speak-failed': {
        const waiting = this.waiting.get(message.id);
        this.waiting.delete(message.id);
        waiting?.reject(new Error(message.message));
        break;
      }
      case 'cancelled': {
        const waiting = this.waiting.get(message.id);
        this.waiting.delete(message.id);
        waiting?.reject(new VoiceCancelled());
        break;
      }
    }
  }

  private fail(error: Error): void {
    for (const waiting of this.waiting.values()) waiting.reject(error);
    this.waiting.clear();
    this.onLoaded?.({ type: 'load-failed', message: error.message });
    this.shutDown();
  }

  private shutDown(): void {
    clearTimeout(this.idleTimer);
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    this.plan = null;
  }

  private tryPlan(plan: VoicePlan): Promise<void> {
    return new Promise((resolve, reject) => {
      this.onLoaded = (message) => {
        this.onLoaded = null;
        if (message.type === 'ready') resolve();
        else reject(new Error(message.type === 'load-failed' ? message.message : 'The voice did not load'));
      };
      if (!this.worker) this.spawn();
      this.post({ type: 'load', device: plan.device, dtype: plan.dtype });
    });
  }

  private async loadBest(): Promise<VoicePlan> {
    let last: unknown = new Error('No way to run the voice');
    for (const plan of await voicePlans()) {
      try {
        await this.tryPlan(plan);
        this.plan = plan;
        return plan;
      } catch (error) {
        last = error;
        // A failed model can leave the runtime unusable, so the next attempt starts clean.
        this.worker?.terminate();
        this.worker = null;
      }
    }
    throw last;
  }

  /** Loads the model if needed. Reports download progress to the latest caller. */
  load(onProgress: (download: Download) => void): Promise<VoicePlan> {
    clearTimeout(this.idleTimer);
    this.onProgress = onProgress;
    if (this.ready) return this.ready;
    const ready = this.loadBest();
    this.ready = ready;
    ready.catch(() => {
      if (this.ready === ready) this.shutDown();
    });
    return ready;
  }

  get loadedPlan(): VoicePlan | null {
    return this.plan;
  }

  speak(text: string, voice: string, speed: number): Promise<AudioClip> {
    const id = ++this.lastId;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.post({ type: 'speak', id, text, voice, speed });
    });
  }

  /** Forgets every sentence not yet begun. The one running finishes and is thrown away. */
  cancelAll(): void {
    this.post({ type: 'cancel', upTo: this.lastId });
  }

  /** Nothing is being read now, so free the model's memory if that stays true. */
  release(): void {
    this.onProgress = null;
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      this.shutDown();
    }, IDLE_MS);
  }
}

export const naturalVoices = new NaturalVoice();
