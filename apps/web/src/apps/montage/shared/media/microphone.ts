/**
 * Listening to the microphone for voice-overs: opened first so the
 * browser can ask for it and the level shows, then kept from start() to
 * stop(). The samples come off the audio thread through a small worklet.
 */

/** What was recorded: one array per channel, all the same length. */
export interface Take {
  channels: Float32Array[];
  sampleRate: number;
}

export interface Microphone {
  /** The loudest sample heard since last asked, 0 to 1. */
  peak(): number;
  /** Starts keeping what the microphone hears. */
  start(): void;
  /** Lets go of the microphone, giving back what was kept. */
  stop(): Promise<Take>;
}

/** Sends the input on in batches, only while keeping; "flush" sends the rest and says so. */
const WORKLET = /* js */ `
class MontageTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.keep = false;
    this.batch = [];
    this.port.onmessage = (event) => {
      if (event.data === 'start') this.keep = true;
      if (event.data === 'flush') {
        this.send();
        this.port.postMessage('done');
        this.keep = false;
      }
    };
  }
  send() {
    if (this.batch.length) this.port.postMessage(this.batch);
    this.batch = [];
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || !input.length) return true;
    let peak = 0;
    for (const channel of input) for (const v of channel) peak = Math.max(peak, Math.abs(v));
    this.port.postMessage(peak);
    if (this.keep) {
      this.batch.push(input.slice(0, 2).map((channel) => channel.slice()));
      if (this.batch.length >= 32) this.send();
    }
    return true;
  }
}
registerProcessor('montage-tap', MontageTap);
`;

/** Joins blocks of per-channel samples into one array per channel. */
export function joinBlocks(blocks: readonly (readonly Float32Array[])[]): Float32Array[] {
  const count = Math.max(1, ...blocks.map((b) => b.length));
  const length = blocks.reduce((sum, b) => sum + (b[0]?.length ?? 0), 0);
  const channels = Array.from({ length: count }, () => new Float32Array(length));
  let at = 0;
  for (const block of blocks) {
    const size = block[0]?.length ?? 0;
    // A block with fewer channels (a mono moment) fills the rest from its first.
    channels.forEach((channel, c) => {
      const from = block[c] ?? block[0];
      if (from) channel.set(from, at);
    });
    at += size;
  }
  return channels;
}

/**
 * The last `seconds` of a take. What the microphone had buffered before
 * recording began arrives first, so a take runs a little longer than the
 * time it was kept for; cutting the head lines it up with the picture.
 */
export function lastSeconds(take: Take, seconds: number): Take {
  const keep = Math.max(0, Math.round(seconds * take.sampleRate));
  const length = take.channels[0]?.length ?? 0;
  if (keep >= length) return take;
  return { ...take, channels: take.channels.map((c) => c.slice(length - keep)) };
}

/** Opens the microphone; throws if there's none or it isn't allowed. */
export async function openMicrophone(): Promise<Microphone> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const context = new AudioContext();
  const release = () => {
    for (const track of stream.getTracks()) track.stop();
    void context.close();
  };
  try {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    try {
      await context.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    const tap = new AudioWorkletNode(context, 'montage-tap');
    // Silent, but connected so the audio thread keeps running the tap.
    const mute = context.createGain();
    mute.gain.value = 0;
    context.createMediaStreamSource(stream).connect(tap).connect(mute).connect(context.destination);
    if (context.state === 'suspended') await context.resume();

    const blocks: Float32Array[][] = [];
    let peak = 0;
    let flushed: (() => void) | null = null;
    tap.port.onmessage = (event: MessageEvent<number | Float32Array[][] | 'done'>) => {
      const data = event.data;
      if (typeof data === 'number') peak = Math.max(peak, data);
      else if (data === 'done') flushed?.();
      else blocks.push(...data);
    };
    return {
      peak() {
        const loudest = peak;
        peak = 0;
        return Math.min(1, loudest);
      },
      start() {
        tap.port.postMessage('start');
      },
      async stop() {
        await new Promise<void>((resolve) => {
          flushed = resolve;
          tap.port.postMessage('flush');
          // Don't hang if the audio thread has already stopped.
          setTimeout(resolve, 1000);
        });
        release();
        return { channels: joinBlocks(blocks), sampleRate: context.sampleRate };
      },
    };
  } catch (error) {
    release();
    throw error;
  }
}
