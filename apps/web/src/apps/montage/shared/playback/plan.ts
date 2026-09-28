/**
 * What a sequence plays through the speakers: every stretch of audio, when
 * it starts and ends on the sequence, where it reads from, and how loud it
 * is at each moment, through its audio transitions. Nested sequences are flattened into their parent.
 * Track faders, pan, mute and solo of the top sequence are left to the
 * mixer so they can change while playing.
 */
import { clipSourceSpan, getSource, sourceDuration, sourceStart } from '../model/lookup';
import { transitionSpans } from '../model/transitions';
import { effectDef, valuesAt } from '../effects/registry';
import type { Values } from '../effects/types';
import type { Clip, Id, Project, Sequence, Track } from '../model/types';
import { framesToSeconds } from '../time';
import { boolAt, effectOf, numberAt } from '../render/params';
import { clipFade, extendIntoHandles } from './crossfade';
import { dbToGain } from './gain';

export { dbToGain, gainToDb } from './gain';

export interface AudioMix {
  /** Linear gain from clip gain and the Volume effect. */
  gain: number;
  /** Linear gains of Channel Volume's left and right. */
  left: number;
  right: number;
  /** -1 (left) to 1 (right), from the Panner effect. */
  balance: number;
}

export interface AudioSegment {
  /** Unique per stretch, nested ones included. */
  key: string;
  /** The top-level audio track it plays through. */
  trackId: Id;
  source: { kind: 'media'; path: string } | { kind: 'tone'; frequency: number };
  /** Seconds on the top sequence. */
  start: number;
  end: number;
  /** Seconds into the file at `start` (for reversed clips, at `end`). */
  sourceIn: number;
  speed: number;
  reversed: boolean;
  /** The clip's mix at `time` seconds on the top sequence. */
  mixAt: (time: number) => AudioMix;
  /** Its audio effects in order: a nested clip's own, then the nest's. */
  effects: AudioEffect[];
}

/** One audio effect a segment plays through. */
export interface AudioEffect {
  id: Id;
  type: string;
  /** Its settings at `time` seconds on the top sequence. */
  valuesAt: (time: number) => Values;
}

/** Tracks that are heard: all unmuted ones, or only the soloed ones when any are. */
export function audibleTracks(tracks: Track[]): Track[] {
  const soloed = tracks.filter((t) => t.solo);
  return (soloed.length ? soloed : tracks).filter((t) => t.output);
}

const MAX_DEPTH = 8;

interface Frame {
  /** Top-sequence seconds at this sequence's time 0. */
  offset: number;
  /** Extra dB from nested track faders. */
  trackDb: number;
  key: string;
  trackId: Id | null;
}

/** The clip's source second at `time` on the top sequence, where its keyframes sit. */
function sourceClock(clip: Clip, sequence: Sequence, frame: Frame) {
  const clipStart = frame.offset + framesToSeconds(clip.start, sequence.rate);
  const span = clipSourceSpan(clip, sequence);
  return (time: number) => {
    const played = (time - clipStart) * clip.speed;
    return clip.reversed ? clip.sourceIn + span - played : clip.sourceIn + played;
  };
}

function clipMix(clip: Clip, sequence: Sequence, frame: Frame, trackDb: number) {
  const volume = effectOf(clip, 'volume');
  const channels = effectOf(clip, 'channel-volume');
  const panner = effectOf(clip, 'panner');
  const clock = sourceClock(clip, sequence, frame);
  return (time: number): AudioMix => {
    // Keyframes are in source seconds, so they stay with the sound.
    const source = clock(time);
    const level = boolAt(volume, 'bypass', false) ? 0 : numberAt(volume, 'level', source, 0);
    return {
      gain: dbToGain(clip.gain + level + trackDb),
      left: dbToGain(numberAt(channels, 'left', source, 0)),
      right: dbToGain(numberAt(channels, 'right', source, 0)),
      balance: Math.max(-1, Math.min(1, numberAt(panner, 'balance', source, 0) / 100)),
    };
  };
}

/** The clip's enabled audio effects that can play. */
function clipEffects(clip: Clip, sequence: Sequence, frame: Frame): AudioEffect[] {
  const clock = sourceClock(clip, sequence, frame);
  const context = {
    width: sequence.width,
    height: sequence.height,
    sequenceWidth: sequence.width,
    sequenceHeight: sequence.height,
  };
  return clip.effects
    .filter((e) => e.enabled && !e.intrinsic && effectDef(e.type)?.audio)
    .map((effect) => ({
      id: effect.id,
      type: effect.type,
      valuesAt: (time: number) => valuesAt(effect, clock(time), context),
    }));
}

function collect(
  project: Project,
  sequence: Sequence,
  frame: Frame,
  depth: number,
  out: AudioSegment[],
) {
  const tracks = depth === 0 ? sequence.audioTracks : audibleTracks(sequence.audioTracks);
  for (const track of tracks) {
    const trackDb = frame.trackDb + (depth === 0 ? 0 : track.volume);
    const trackId = frame.trackId ?? track.id;
    const spans = transitionSpans(track);
    for (const clip of track.clips) {
      // Frame holds (speed 0) are silent, as in Premiere.
      if (!clip.enabled || clip.speed <= 0) continue;
      const item = getSource(project, clip.sourceId);
      if (!item) continue;
      const start = frame.offset + framesToSeconds(clip.start, sequence.rate);
      const end = start + framesToSeconds(clip.duration, sequence.rate);
      const key = `${frame.key}/${clip.id}`;
      const base = { key, trackId, start, end, speed: clip.speed, reversed: clip.reversed };
      const fade = clipFade(spans, clip, sequence.rate, frame.offset);
      const faded = (mix: (time: number) => AudioMix) => (time: number) => {
        const at = mix(time);
        return { ...at, gain: at.gain * fade.gainAt(time) };
      };
      if (item.kind === 'media') {
        if (!item.info.hasAudio) continue;
        const low = sourceStart(item);
        const stretch = { ...base, sourceIn: clip.sourceIn };
        out.push({
          ...base,
          ...extendIntoHandles(stretch, fade.lead, fade.tail, {
            low,
            high: low + sourceDuration(item),
          }),
          source: { kind: 'media', path: item.path },
          mixAt: faded(clipMix(clip, sequence, frame, trackDb)),
          effects: clipEffects(clip, sequence, frame),
        });
      } else if (item.kind === 'generated') {
        if (item.generator !== 'bars-and-tone') continue;
        out.push({
          ...base,
          start: start - fade.lead,
          end: end + fade.tail,
          source: { kind: 'tone', frequency: 1000 },
          sourceIn: 0,
          // Bars and tone plays its 1 kHz reference at -20 dB.
          mixAt: faded(clipMix(clip, sequence, { ...frame, trackDb: trackDb - 20 }, 0)),
          effects: clipEffects(clip, sequence, frame),
        });
      } else if (depth < MAX_DEPTH && clip.speed === 1 && !clip.reversed) {
        // Nested sequences play at normal speed forwards; their clips are cut to the nest.
        const nested: AudioSegment[] = [];
        const offset = start - clip.sourceIn;
        collect(project, item, { offset, trackDb, key, trackId }, depth + 1, nested);
        const outer = faded(clipMix(clip, sequence, frame, 0));
        const outerEffects = clipEffects(clip, sequence, frame);
        for (const segment of nested) {
          const from = Math.max(segment.start, start);
          const to = Math.min(segment.end, end);
          if (to <= from) continue;
          const skipped = segment.reversed ? segment.end - to : from - segment.start;
          out.push({
            ...segment,
            start: from,
            end: to,
            sourceIn: segment.sourceIn + skipped * segment.speed,
            mixAt: (time) => {
              const inner = segment.mixAt(time);
              const nest = outer(time);
              return { ...inner, gain: inner.gain * nest.gain };
            },
            effects: [...segment.effects, ...outerEffects],
          });
        }
      }
    }
  }
}

/** Every stretch of audio in the sequence, in no particular order. */
export function audioPlan(project: Project, sequence: Sequence): AudioSegment[] {
  const out: AudioSegment[] = [];
  collect(project, sequence, { offset: 0, trackDb: 0, key: sequence.id, trackId: null }, 0, out);
  return out;
}

/** Seconds into the source a segment plays at `time` on the sequence. */
export function segmentSourceAt(segment: AudioSegment, time: number): number {
  if (segment.reversed) return segment.sourceIn + (segment.end - time) * segment.speed;
  return segment.sourceIn + (time - segment.start) * segment.speed;
}
