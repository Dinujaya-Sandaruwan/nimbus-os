/**
 * Mixes a sequence's sound down for export, faster than real time: the same
 * voices live playback uses, through the track faders, pan, mute, solo and
 * master fader, rendered in an offline context a chunk at a time so a long
 * sequence never has to sit in memory whole.
 */
import type { Id, Project, Sequence } from '../model/types';
import { audibleTracks, audioPlan, dbToGain } from './plan';
import { Voice, type VoiceHost } from './voice';

/** Seconds mixed per offline render. */
const CHUNK = 30;
/** Seconds rendered before each chunk and dropped, so echoes and reverb carry over. */
const PREROLL = 2;

export interface MixdownChunk {
  /** Sequence seconds rendered from, preroll included. */
  base: number;
  /** Sequence seconds kept: `start` to `start + length / rate`. */
  start: number;
  /** Samples of preroll to drop, then samples to keep. */
  skip: number;
  length: number;
}

/**
 * Splits `from` to `to` seconds into chunks on whole samples, so they join
 * without a gap or an overlap.
 */
export function mixdownChunks(
  from: number,
  to: number,
  rate: number,
  chunk = CHUNK,
  preroll = PREROLL,
): MixdownChunk[] {
  const first = Math.round(from * rate);
  const last = Math.round(to * rate);
  const step = Math.max(1, Math.round(chunk * rate));
  const chunks: MixdownChunk[] = [];
  for (let at = first; at < last; at += step) {
    const skip = Math.min(at, Math.round(preroll * rate));
    chunks.push({
      base: (at - skip) / rate,
      start: at / rate,
      skip,
      length: Math.min(step, last - at),
    });
  }
  return chunks;
}

export interface MixdownOptions {
  from: number;
  to: number;
  sampleRate?: number;
  signal?: AbortSignal;
}

/**
 * Renders `from` to `to` seconds of `sequence`, yielding stereo buffers in
 * order along with where each starts, in seconds after `from`.
 */
export async function* mixdown(
  project: Project,
  sequence: Sequence,
  { from, to, sampleRate = 48000, signal }: MixdownOptions,
): AsyncGenerator<{ buffer: AudioBuffer; timestamp: number }> {
  const plan = audioPlan(project, sequence);
  for (const piece of mixdownChunks(from, to, sampleRate)) {
    signal?.throwIfAborted();
    const end = piece.start + piece.length / sampleRate;
    const context = new OfflineAudioContext(2, piece.skip + piece.length, sampleRate);
    const strips = mixer(context, sequence);
    const host: VoiceHost = {
      context,
      contextTime: (time) => time - piece.base,
      active: () => !signal?.aborted,
    };
    const voices = plan
      .filter((s) => s.start < end && s.end > piece.base)
      .flatMap((segment) => {
        const strip = strips.get(segment.trackId);
        return strip ? [new Voice(host, segment, strip, piece.base)] : [];
      });
    try {
      await Promise.all(voices.map((voice) => voice.fill(end)));
      signal?.throwIfAborted();
      const rendered = await context.startRendering();
      const buffer = new AudioBuffer({
        numberOfChannels: 2,
        length: piece.length,
        sampleRate,
      });
      for (let c = 0; c < 2; c++)
        buffer.copyToChannel(rendered.getChannelData(c).subarray(piece.skip), c);
      yield { buffer, timestamp: piece.start - from };
    } finally {
      for (const voice of voices) voice.stop();
    }
  }
}

/** Each audible track's fader and pan into a master fader, as the live mixer has them. */
function mixer(context: BaseAudioContext, sequence: Sequence): Map<Id, AudioNode> {
  const master = context.createGain();
  master.gain.value = dbToGain(sequence.masterVolume);
  master.connect(context.destination);
  const strips = new Map<Id, AudioNode>();
  for (const track of audibleTracks(sequence.audioTracks)) {
    const input = context.createGain();
    input.gain.value = dbToGain(track.volume);
    const pan = context.createStereoPanner();
    pan.pan.value = track.pan;
    input.connect(pan);
    pan.connect(master);
    strips.set(track.id, input);
  }
  return strips;
}
