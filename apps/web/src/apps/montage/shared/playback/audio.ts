/**
 * Plays a sequence's audio with Web Audio. Decoded audio is scheduled about
 * a second ahead of what's heard, each clip through its own gain, channel
 * volume and balance, then through its track's fader and pan and the master
 * fader. The audio clock is what moves the playhead while playing, so
 * picture follows sound.
 */
import { AudioBufferSink } from 'mediabunny';

import { effectDef } from '../effects/registry';
import type { AudioFx } from '../effects/types';
import { getInput } from '../media/input';
import type { Id, Sequence } from '../model/types';
import { audibleTracks, dbToGain, gainToDb, segmentSourceAt, type AudioSegment } from './plan';

/** Seconds of audio scheduled ahead of the playhead. */
const LOOKAHEAD = 1.2;
/** How often the scheduler tops up, in milliseconds. */
const TICK = 100;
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

/** Left and right peak levels of whatever flows through it. */
class StereoMeter {
  readonly input: ChannelSplitterNode;
  private readonly sides: AnalyserNode[];
  private readonly samples: Float32Array<ArrayBuffer>;

  constructor(context: AudioContext) {
    this.input = context.createChannelSplitter(2);
    this.sides = [0, 1].map((channel) => {
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      this.input.connect(analyser, channel);
      return analyser;
    });
    this.samples = new Float32Array(1024);
  }

  /** Peak levels in dBFS. */
  levels(): [number, number] {
    const [left, right] = this.sides.map((analyser) => {
      analyser.getFloatTimeDomainData(this.samples);
      let peak = 0;
      for (const sample of this.samples) peak = Math.max(peak, Math.abs(sample));
      return gainToDb(peak);
    });
    return [left ?? -Infinity, right ?? -Infinity];
  }
}

/** A track's fader, pan and meter. */
interface Strip {
  input: GainNode;
  pan: StereoPannerNode;
  meter: StereoMeter;
}

/** One segment playing: its source nodes, the clip's effects and its mix. */
class Voice {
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
    private readonly engine: AudioEngine,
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

  /** Schedules sound and automation up to `horizon` seconds on the sequence. */
  fill(horizon: number) {
    this.automate(horizon);
    if (this.filling || this.done || this.scheduled >= Math.min(horizon, this.segment.end)) return;
    this.filling = true;
    const run =
      this.segment.source.kind === 'tone'
        ? this.tone(this.segment.source.frequency)
        : this.segment.reversed
          ? this.reversed(this.segment.source.path)
          : this.forward(this.segment.source.path, horizon);
    void run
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

export interface Levels {
  master: [number, number];
  tracks: Map<Id, [number, number]>;
}

export class AudioEngine {
  readonly context: AudioContext;
  private readonly master: GainNode;
  private readonly masterMeter: StereoMeter;
  private readonly strips = new Map<Id, Strip>();
  private voices = new Map<string, Voice>();
  private plan: AudioSegment[] = [];
  /** Sequence seconds at context time `startedAt`, while playing. */
  private origin: { at: number; time: number } | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.context = new AudioContext({ latencyHint: 'playback' });
    this.master = this.context.createGain();
    this.masterMeter = new StereoMeter(this.context);
    this.master.connect(this.context.destination);
    this.master.connect(this.masterMeter.input);
  }

  get playing() {
    return this.origin !== null;
  }

  /** The context time sound for sequence second `time` is scheduled at. */
  contextTime(time: number): number {
    return this.origin ? this.origin.at + (time - this.origin.time) : 0;
  }

  /** The sequence second being heard now, allowing for output latency. */
  now(): number | null {
    if (!this.origin) return null;
    const latency = this.context.outputLatency || this.context.baseLatency || 0;
    return Math.max(
      this.origin.time,
      this.origin.time + this.context.currentTime - latency - this.origin.at,
    );
  }

  active(voice: Voice) {
    return this.origin !== null && this.voices.get(voice.segment.key) === voice;
  }

  private strip(trackId: Id): Strip {
    let strip = this.strips.get(trackId);
    if (!strip) {
      const input = this.context.createGain();
      const pan = this.context.createStereoPanner();
      const meter = new StereoMeter(this.context);
      input.connect(pan);
      pan.connect(this.master);
      pan.connect(meter.input);
      strip = { input, pan, meter };
      this.strips.set(trackId, strip);
    }
    return strip;
  }

  /** Sets faders, pan, mute and solo; takes effect at once, even while playing. */
  mix(sequence: Sequence) {
    const audible = new Set(audibleTracks(sequence.audioTracks).map((t) => t.id));
    const at = this.context.currentTime;
    for (const track of sequence.audioTracks) {
      const strip = this.strip(track.id);
      strip.input.gain.setTargetAtTime(
        audible.has(track.id) ? dbToGain(track.volume) : 0,
        at,
        0.01,
      );
      strip.pan.pan.setTargetAtTime(track.pan, at, 0.01);
    }
    this.master.gain.setTargetAtTime(dbToGain(sequence.masterVolume), at, 0.01);
  }

  /** Starts playing `plan` from sequence second `from`. */
  async play(plan: AudioSegment[], sequence: Sequence, from: number) {
    this.stop();
    if (this.context.state !== 'running') await this.context.resume();
    this.plan = plan;
    this.mix(sequence);
    // A moment's head start lets the first sounds decode before they're due.
    this.origin = { at: this.context.currentTime + 0.08, time: from };
    this.tick();
    this.timer = setInterval(() => {
      this.tick();
    }, TICK);
  }

  /**
   * Swaps in a new plan while playing, after an edit. Stretches that didn't
   * change keep playing; the rest restart from what's being heard.
   */
  replan(plan: AudioSegment[]) {
    if (!this.origin) return;
    this.plan = plan;
    const keys = new Set(plan.map((s) => s.key));
    for (const [key, voice] of this.voices) {
      const same = keys.has(key) ? plan.find((s) => s.key === key) : undefined;
      if (same && sameSegment(same, voice.segment)) {
        // Only its mix changed: keep playing and follow the new levels from here.
        voice.segment = same;
        continue;
      }
      voice.stop();
      this.voices.delete(key);
    }
    this.tick();
  }

  private tick() {
    const now = this.now();
    if (now === null) return;
    const horizon = now + LOOKAHEAD;
    for (const segment of this.plan) {
      if (segment.end <= now || segment.start >= horizon) continue;
      let voice = this.voices.get(segment.key);
      if (!voice) {
        voice = new Voice(this, segment, this.strip(segment.trackId).input, now);
        this.voices.set(segment.key, voice);
      }
      voice.fill(horizon);
    }
    for (const [key, voice] of this.voices) {
      if (voice.segment.end < now - 0.5 && voice.finished) {
        voice.stop();
        this.voices.delete(key);
      }
    }
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.origin = null;
    for (const voice of this.voices.values()) voice.stop();
    this.voices = new Map();
  }

  levels(): Levels {
    const tracks = new Map<Id, [number, number]>();
    for (const [id, strip] of this.strips) tracks.set(id, strip.meter.levels());
    return { master: this.masterMeter.levels(), tracks };
  }

  dispose() {
    this.stop();
    void this.context.close();
  }
}

function sameSegment(a: AudioSegment, b: AudioSegment) {
  return (
    a.start === b.start &&
    a.end === b.end &&
    a.sourceIn === b.sourceIn &&
    a.speed === b.speed &&
    a.reversed === b.reversed &&
    a.trackId === b.trackId &&
    effectChain(a) === effectChain(b)
  );
}

/** Which effects a segment runs, in order; a voice is rebuilt when they change. */
function effectChain(segment: AudioSegment) {
  return segment.effects.map((e) => `${e.id}:${e.type}`).join();
}
