/**
 * Gapless playback: each clip is scheduled on the audio clock at the exact moment
 * the last one ends. "Started" and "ended" are reported against what the listener is
 * hearing now, not what has been handed to the audio system.
 */
export interface AudioClip {
  samples: Float32Array;
  sampleRate: number;
}

/** The parts of AudioContext used here, so tests can drive the clock. */
export type PlayerContext = Pick<
  AudioContext,
  'currentTime' | 'destination' | 'createBuffer' | 'createBufferSource' | 'createGain' | 'suspend' | 'resume'
> &
  Partial<Pick<AudioContext, 'outputLatency' | 'baseLatency'>>;

interface Scheduled {
  at: number;
  end: number;
  started: boolean;
  source: AudioBufferSourceNode;
  onStart?: () => void;
  onEnded?: () => void;
}

/** Scheduling this far ahead keeps the first sample from being clipped by a busy thread. */
const LEAD = 0.05;
const FADE_OUT = 0.03;
/** Short ramps, so that a clip beginning or ending off zero doesn't click. */
const EDGE_RAMP = 0.003;

export function softenEdges(clip: AudioClip): void {
  const { samples, sampleRate } = clip;
  const ramp = Math.min(Math.floor(sampleRate * EDGE_RAMP), Math.floor(samples.length / 2));
  for (let i = 0; i < ramp; i++) {
    const gain = i / ramp;
    samples[i] = (samples[i] ?? 0) * gain;
    const mirror = samples.length - 1 - i;
    samples[mirror] = (samples[mirror] ?? 0) * gain;
  }
}

const SILENT = 0.004;
const KEEP_BEFORE = 0.025;
const KEEP_AFTER = 0.06;

/**
 * Cuts the silence the model leaves around speech: about a third of a second before and
 * half a second after each sentence, which would otherwise add up to a pause much longer
 * than the one chosen between them.
 */
export function trimSilence(clip: AudioClip): AudioClip {
  const { samples, sampleRate } = clip;
  let first = 0;
  while (first < samples.length && Math.abs(samples[first] ?? 0) < SILENT) first++;
  if (first === samples.length) return clip;
  let last = samples.length - 1;
  while (last > first && Math.abs(samples[last] ?? 0) < SILENT) last--;
  const from = Math.max(0, first - Math.floor(KEEP_BEFORE * sampleRate));
  const to = Math.min(samples.length, last + 1 + Math.ceil(KEEP_AFTER * sampleRate));
  return { samples: samples.subarray(from, to), sampleRate };
}

export class GaplessPlayer {
  private queue: Scheduled[] = [];
  private gain: GainNode | null = null;
  private nextStart = 0;
  /** The times the audio ran out and had to start again late. */
  underruns = 0;

  constructor(private readonly context: PlayerContext) {}

  /** Seconds of audio still to be heard. */
  get ahead(): number {
    return Math.max(0, this.nextStart - this.heardTime());
  }

  get idle(): boolean {
    return this.queue.length === 0;
  }

  /** The audio clock less the delay before it reaches the speakers. */
  private heardTime(): number {
    const { currentTime, outputLatency, baseLatency } = this.context;
    return currentTime - (outputLatency ?? baseLatency ?? 0);
  }

  private output(): GainNode {
    if (!this.gain) {
      this.gain = this.context.createGain();
      this.gain.connect(this.context.destination);
    }
    return this.gain;
  }

  /** Queues a clip after what's already queued, with `gap` seconds of silence before it. */
  schedule(clip: AudioClip, options: { gap?: number; onStart?: () => void; onEnded?: () => void } = {}): void {
    const now = this.context.currentTime;
    const soonest = now + LEAD;
    const wanted = this.nextStart + (options.gap ?? 0);
    if (this.nextStart > 0 && this.queue.length === 0 && wanted < soonest) this.underruns++;
    const at = Math.max(wanted, soonest);
    softenEdges(clip);
    const buffer = this.context.createBuffer(1, clip.samples.length, clip.sampleRate);
    buffer.copyToChannel(clip.samples as Float32Array<ArrayBuffer>, 0);
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.output());
    source.start(at);
    const end = at + buffer.duration;
    this.nextStart = end;
    this.queue.push({ at, end, started: false, source, onStart: options.onStart, onEnded: options.onEnded });
  }

  /** Reports what has reached the listener. The caller runs this on a short timer. */
  tick(): void {
    const heard = this.heardTime();
    while (this.queue[0]) {
      const item = this.queue[0];
      if (!item.started && heard >= item.at) {
        item.started = true;
        item.onStart?.();
      }
      if (heard < item.end) return;
      this.queue.shift();
      if (!item.started) item.onStart?.();
      item.onEnded?.();
    }
  }

  pause(): void {
    void this.context.suspend();
  }

  resume(): void {
    void this.context.resume();
  }

  /** Fades out what's playing and forgets the rest, leaving the player ready for more. */
  clear(): void {
    const { currentTime } = this.context;
    const gain = this.gain;
    if (gain) {
      gain.gain.setValueAtTime(gain.gain.value, currentTime);
      gain.gain.linearRampToValueAtTime(0, currentTime + FADE_OUT);
    }
    for (const { source } of this.queue) {
      try {
        source.stop(currentTime + FADE_OUT);
      } catch {
        // It had already finished.
      }
    }
    this.queue = [];
    this.gain = null;
    this.nextStart = 0;
  }
}
