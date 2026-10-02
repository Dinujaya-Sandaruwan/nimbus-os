/**
 * Plays a sequence's audio with Web Audio. Decoded audio is scheduled about
 * a second ahead of what's heard, each clip through its own gain, channel
 * volume and balance, then through its track's fader and pan and the master
 * fader. The audio clock is what moves the playhead while playing, so
 * picture follows sound.
 */
import type { Id, Sequence } from '../model/types';
import { audibleTracks, dbToGain, gainToDb, type AudioSegment } from './plan';
import { Voice, type VoiceHost } from './voice';

/** Seconds of audio scheduled ahead of the playhead. */
const LOOKAHEAD = 1.2;
/** How often the scheduler tops up, in milliseconds. */
const TICK = 100;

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

export interface Levels {
  master: [number, number];
  tracks: Map<Id, [number, number]>;
}

export class AudioEngine implements VoiceHost {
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
      void voice.fill(horizon);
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
