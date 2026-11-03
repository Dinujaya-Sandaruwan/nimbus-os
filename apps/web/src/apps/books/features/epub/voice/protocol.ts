/** Messages between read aloud and the worker running the speech model. */
export type VoiceDevice = 'webgpu' | 'wasm';
export type VoiceDtype = 'fp32' | 'fp16' | 'q8';

export type ToVoiceWorker =
  | { type: 'load'; device: VoiceDevice; dtype: VoiceDtype }
  | { type: 'speak'; id: number; text: string; voice: string; speed: number }
  /** Forget any request up to this id that hasn't begun. */
  | { type: 'cancel'; upTo: number };

export type FromVoiceWorker =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready' }
  | { type: 'load-failed'; message: string }
  | { type: 'audio'; id: number; samples: Float32Array; sampleRate: number }
  | { type: 'speak-failed'; id: number; message: string }
  | { type: 'cancelled'; id: number };

export interface ModelProgressEvent {
  status: string;
  file?: string;
  loaded?: number;
  total?: number;
}

/** Adds up the progress of a model's several files into one figure. */
export class ProgressTally {
  private readonly files = new Map<string, { loaded: number; total: number }>();

  add(event: ModelProgressEvent): { loaded: number; total: number } | null {
    if (event.status !== 'progress' || !event.file || !event.total) return null;
    this.files.set(event.file, { loaded: event.loaded ?? 0, total: event.total });
    let loaded = 0;
    let total = 0;
    for (const file of this.files.values()) {
      loaded += file.loaded;
      total += file.total;
    }
    return { loaded, total };
  }
}
