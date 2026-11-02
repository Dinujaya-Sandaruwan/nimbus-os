/**
 * One stretch of a clip's sound on its way out: decoded (or reversed, or a
 * tone), run through the clip's effects, gain, channel volume and balance,
 * and scheduled on whichever context its host plays in — the live one, or
 * an offline one when a sequence is mixed down for export.
 */
import { AudioBufferSink } from 'mediabunny';

import { effectDef } from '../effects/registry';
import type { AudioFx } from '../effects/types';
import { getInput } from '../media/input';
import { segmentSourceAt, type AudioSegment } from './plan';

/** Seconds between points of volume automation. */
const AUTOMATION_STEP = 0.05;
/** Reversed clips are decoded whole before playing; longer ones play only their last part. */
const MAX_REVERSED = 60;

const sinks = new Map<string, Promise<AudioBufferSink | null>>();

function sinkFor(path: string): Promise<AudioBufferSink | null> {
  let sink = sinks.get(path);
  if (!sink) {
    sink = (async () => {
      const track = await (await getInput(path)).getPrimaryAudioTrack();
      if (!track || !(await track.canDecode())) return null;
      return new AudioBufferSink(track);
    })();
    sinks.set(path, sink);
    sink.catch(() => sinks.delete(path));
  }
  return sink;
}

/** Forgets a file's decoder, e.g. after it changed on disk. */
export function forgetAudio(path: string) {
  sinks.delete(path);
}

/** What a voice plays in: a context and the clock that maps sequence seconds onto it. */
export interface VoiceHost {
  readonly context: BaseAudioContext;
  /** The context time sound for sequence second `time` is scheduled at. */
  contextTime(time: number): number;
  /** Whether `voice` should keep scheduling. */
  active(voice: Voice): boolean;
}

/** One segment playing: its source nodes, the clip's effects and its mix. */
export class Voice {
  /** Where its sound goes in: the first effect, or the gain. */
  private readonly input: AudioNode;
  private readonly effects: AudioFx[];
  readonly gain: GainNode;
  private readonly left: GainNode;
  private readonly right: GainNode;
  private readonly balance: StereoPannerNode;
  private readonly nodes: AudioScheduledSourceNode[] = [];
  private buffers: AsyncGenerator<
    { buffer: AudioBuffer; timestamp: number; duration: number },
    void
  > | null = null;
  private filling = false;
  private done = false;
  /** Sequence seconds scheduled up to, and automation written up to. */
  private scheduled: number;
  private automated: number;

  constructor(
    private readonly engine: VoiceHost,
    public segment: AudioSegment,
    output: AudioNode,
    from: number,
  ) {
    const { context } = engine;
    this.gain = context.createGain();
    // Mono sources are spread to both sides here; the splitter would leave the right silent.
    this.gain.channelCount = 2;
    this.gain.channelCountMode = 'explicit';
    const split = context.createChannelSplitter(2);
    const merge = context.createChannelMerger(2);
    this.left = context.createGain();
    this.right = context.createGain();
    this.balance = context.createStereoPanner();
    this.gain.connect(split);
    split.connect(this.left, 0);
    split.connect(this.right, 1);
    this.left.connect(merge, 0, 0);
    this.right.connect(merge, 0, 1);
    merge.connect(this.balance);
    this.balance.connect(output);
    this.effects = segment.effects.flatMap((effect) => {
      const fx = effectDef(effect.type)?.audio?.(context);
      return fx ? [fx] : [];
    });
    this.effects.forEach((fx, index) => {
      fx.output.connect(this.effects[index + 1]?.input ?? this.gain);
    });
    this.input = this.effects[0]?.input ?? this.gain;
    this.scheduled = Math.max(from, segment.start);
    this.automated = this.scheduled;
    this.setEffects(this.scheduled, 0);
    const mix = segment.mixAt(this.scheduled);
    this.gain.gain.value = mix.gain;
    this.left.gain.value = mix.left;
    this.right.gain.value = mix.right;
    this.balance.pan.value = mix.balance;
  }

  /**
   * Schedules sound and automation up to `horizon` seconds on the sequence;
   * resolves once that sound is scheduled.
   */
  fill(horizon: number): Promise<void> {
    this.automate(horizon);
    if (this.filling || this.done || this.scheduled >= Math.min(horizon, this.segment.end))
      return Promise.resolve();
    this.filling = true;
    const run =
      this.segment.source.kind === 'tone'
        ? this.tone(this.segment.source.frequency)
        : this.segment.reversed
          ? this.reversed(this.segment.source.path)
          : this.forward(this.segment.source.path, horizon);
    return run
      .catch((error: unknown) => {
        console.warn('Montage could not play some audio.', error);
        this.done = true;
      })
      .finally(() => {
        this.filling = false;
      });
  }

  private automate(horizon: number) {
    const end = Math.min(horizon, this.segment.end);
    for (let t = this.automated + AUTOMATION_STEP; t <= end; t += AUTOMATION_STEP) {
      const when = this.engine.contextTime(t);
      if (when <= this.engine.context.currentTime) continue;
      const mix = this.segment.mixAt(t);
      this.gain.gain.linearRampToValueAtTime(mix.gain, when);
      this.left.gain.linearRampToValueAtTime(mix.left, when);
      this.right.gain.linearRampToValueAtTime(mix.right, when);
      this.balance.pan.linearRampToValueAtTime(mix.balance, when);
      this.setEffects(t, when);
      this.automated = t;
    }
  }

  private setEffects(time: number, when: number) {
    this.effects.forEach((fx, index) => {
      const effect = this.segment.effects[index];
      if (effect) fx.set(effect.valuesAt(time), when);
    });
  }

  private tone(frequency: number): Promise<void> {
    const { context } = this.engine;
    const oscillator = context.createOscillator();
    oscillator.frequency.value = frequency;
    oscillator.connect(this.input);
    oscillator.start(this.engine.contextTime(this.scheduled));
    oscillator.stop(this.engine.contextTime(this.segment.end));
    this.nodes.push(oscillator);
    this.scheduled = this.segment.end;
    this.done = true;
    return Promise.resolve();
  }

  /** Plays `buffer` from `offset` seconds for `duration` seconds at sequence time `at`. */
  private play(buffer: AudioBuffer, at: number, offset: number, duration: number) {
    const { context } = this.engine;
    const speed = this.segment.speed;
    let when = this.engine.contextTime(at);
    let skip = offset;
    let length = duration;
    const late = context.currentTime - when;
    if (late > 0) {
      when = context.currentTime;
      skip += late * speed;
      length -= late * speed;
    }
    if (length <= 1e-4 || skip >= buffer.duration) return;
    const node = context.createBufferSource();
    node.buffer = buffer;
    node.playbackRate.value = speed;
    node.connect(this.input);
    node.start(when, skip, length);
    node.onended = () => {
      const index = this.nodes.indexOf(node);
      if (index >= 0) this.nodes.splice(index, 1);
    };
    this.nodes.push(node);
  }

  private async forward(path: string, horizon: number) {
    const { segment } = this;
    if (!this.buffers) {
      const sink = await sinkFor(path);
      if (!sink) {
        this.done = true;
        return;
      }
      const end = segmentSourceAt(segment, segment.end);
      this.buffers = sink.buffers(segmentSourceAt(segment, this.scheduled), end);
    }
    const sourceEnd = segmentSourceAt(segment, segment.end);
    while (this.scheduled < horizon && !this.done && this.engine.active(this)) {
      const next = await this.buffers.next();
      if (next.done) {
        this.done = true;
        break;
      }
      const { buffer, timestamp } = next.value;
      const from = segmentSourceAt(segment, this.scheduled);
      const offset = Math.max(0, from - timestamp);
      const duration = Math.min(buffer.duration, sourceEnd - timestamp) - offset;
      const at = segment.start + (timestamp + offset - segment.sourceIn) / segment.speed;
      this.play(buffer, at, offset, duration);
      this.scheduled =
        segment.start + (timestamp + buffer.duration - segment.sourceIn) / segment.speed;
      if (this.scheduled >= segment.end) this.done = true;
    }
  }

  private async reversed(path: string) {
    const { segment } = this;
    this.done = true;
    const sink = await sinkFor(path);
    if (!sink) return;
    // Decode from the clip's last source moment back to what's still to play, then flip it.
    const low = segment.sourceIn;
    const high = Math.min(segmentSourceAt(segment, this.scheduled), low + MAX_REVERSED);
    const pieces: AudioBuffer[] = [];
    let first = Infinity;
    for await (const { buffer, timestamp } of sink.buffers(low, high)) {
      first = Math.min(first, timestamp);
      pieces.push(buffer);
      if (!this.engine.active(this)) return;
    }
    const sample = pieces[0];
    if (!sample) return;
    const channels = sample.numberOfChannels;
    const rate = sample.sampleRate;
    const length = pieces.reduce((sum, b) => sum + b.length, 0);
    const whole = this.engine.context.createBuffer(channels, length, rate);
    for (let c = 0; c < channels; c++) {
      const data = whole.getChannelData(c);
      let at = 0;
      for (const piece of pieces) {
        data.set(piece.getChannelData(Math.min(c, piece.numberOfChannels - 1)), at);
        at += piece.length;
      }
      data.reverse();
    }
    // Reversed, the buffer starts at its latest source moment.
    const latest = first + length / rate;
    const offset = Math.max(0, latest - high);
    this.play(whole, this.scheduled, offset, high - Math.max(low, first));
    this.scheduled = segment.end;
  }

  stop() {
    this.done = true;
    void this.buffers?.return();
    for (const node of this.nodes) {
      try {
        node.stop();
      } catch {
        // Nodes that never started can't be stopped; they're dropped either way.
      }
    }
    this.nodes.length = 0;
    for (const fx of this.effects) fx.dispose?.();
    this.balance.disconnect();
  }

  get finished() {
    return this.done && this.nodes.length === 0;
  }
}
