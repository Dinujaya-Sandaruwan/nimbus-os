/**
 * Encodes a sequence to a file in the browser: each frame rendered at the
 * export size on an offscreen canvas and handed to the video encoder, the
 * sound mixed down offline beside it, both muxed into MP4, WebM or WAV.
 * The whole file is built in memory, so very long exports are limited by it.
 */
import {
  AudioBufferSource,
  BufferTarget,
  CanvasSource,
  getFirstEncodableAudioCodec,
  getEncodableVideoCodecs,
  getFirstEncodableVideoCodec,
  Mp4OutputFormat,
  Output,
  WavOutputFormat,
  WebMOutputFormat,
  type AudioCodec,
  Quality,
  type VideoCodec,
} from 'mediabunny';

import type { Project, Sequence } from '../model/types';
import { mixdown } from '../playback/mixdown';
import { Compositor } from '../render/compositor';
import { renderFrame } from '../render/renderer';
import { fps, framesToSeconds } from '../time';
import {
  exportFrames,
  frameCount,
  FORMATS,
  sequenceFrameAt,
  type ExportQuality,
  type ExportSettings,
  videoCodecs,
} from './settings';

const QUALITY: Record<ExportQuality, Quality> = {
  low: new Quality('low'),
  medium: new Quality('medium'),
  high: new Quality('high'),
  'very-high': new Quality('very-high'),
};

/** Seconds of sound kept encoded ahead of the picture, so the two interleave. */
const AUDIO_LEAD = 1;
/** Seconds between key frames, for seeking in players and editors. */
const KEY_FRAME_INTERVAL = 2;

export interface Codecs {
  video: VideoCodec | null;
  audio: AudioCodec | null;
  /** The format's video codecs this browser can encode at the export's size. */
  encodable: readonly VideoCodec[];
}

/** The codecs an export would use, or null for a stream the browser can't encode. */
export async function pickCodecs(settings: ExportSettings, sampleRate: number): Promise<Codecs> {
  const format = FORMATS[settings.format];
  const quality = QUALITY[settings.quality];
  const size = { width: settings.width, height: settings.height, bitrate: quality };
  const video = format.video.length
    ? await getFirstEncodableVideoCodec(videoCodecs(settings), size)
    : null;
  const encodable = format.video.length
    ? await getEncodableVideoCodecs([...format.video], size)
    : [];
  const audio =
    settings.audio || settings.format === 'wav'
      ? await getFirstEncodableAudioCodec([...format.audio], {
          numberOfChannels: 2,
          sampleRate,
          bitrate: quality,
        })
      : null;
  return { video, audio, encodable };
}

export interface ExportResult {
  data: Uint8Array;
  mimeType: string;
}

export interface ExportJob {
  /** Called as it goes with how much is done, 0 to 1. */
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}

/** Encodes `sequence` as `settings` say; rejects with the abort reason when cancelled. */
export async function exportSequence(
  project: Project,
  sequence: Sequence,
  settings: ExportSettings,
  { onProgress, signal }: ExportJob = {},
): Promise<ExportResult> {
  const frames = exportFrames(sequence, settings.range, settings.custom);
  if (!frames) throw new Error('There is nothing in the sequence to export.');
  const from = framesToSeconds(frames.from, sequence.rate);
  const duration = framesToSeconds(frames.to, sequence.rate) - from;
  const sampleRate = sequence.sampleRate;
  const codecs = await pickCodecs(settings, sampleRate);
  const wantsVideo = FORMATS[settings.format].video.length > 0;
  if (wantsVideo && !codecs.video)
    throw new Error(`This browser can't encode ${FORMATS[settings.format].label} video.`);
  if ((settings.audio || !wantsVideo) && !codecs.audio)
    throw new Error(`This browser can't encode ${FORMATS[settings.format].label} audio.`);

  const target = new BufferTarget();
  const output = new Output({
    format:
      settings.format === 'mp4'
        ? new Mp4OutputFormat({ fastStart: 'in-memory' })
        : settings.format === 'webm'
          ? new WebMOutputFormat()
          : new WavOutputFormat(),
    target,
  });
  const quality = QUALITY[settings.quality];
  const bitrate = settings.bitrate === null ? quality : settings.bitrate * 1_000_000;
  const canvas = codecs.video ? new OffscreenCanvas(settings.width, settings.height) : null;
  const compositor = canvas ? new Compositor(canvas) : null;
  const video =
    canvas && codecs.video
      ? new CanvasSource(canvas, {
          codec: codecs.video,
          bitrate,
          keyFrameInterval: KEY_FRAME_INTERVAL,
        })
      : null;
  if (video) output.addVideoTrack(video, { frameRate: fps(settings.rate) });
  const audio = codecs.audio
    ? new AudioBufferSource({ codec: codecs.audio, bitrate: quality })
    : null;
  if (audio) output.addAudioTrack(audio);
  const sounds = audio
    ? mixdown(project, sequence, { from, to: from + duration, sampleRate, signal })
    : null;

  /** Encodes sound up to `until` seconds into the export. */
  let heard = 0;
  const hear = async (until: number) => {
    while (sounds && audio && heard < until) {
      const next = await sounds.next();
      if (next.done) {
        heard = Infinity;
        break;
      }
      await audio.add(next.value.buffer);
      heard = next.value.timestamp + next.value.buffer.duration;
      if (!video) onProgress?.(Math.min(1, heard / duration));
    }
  };

  try {
    await output.start();
    if (video && compositor) {
      const total = frameCount(duration, settings.rate);
      const scale = Math.min(settings.width / sequence.width, settings.height / sequence.height);
      for (let index = 0; index < total; index++) {
        signal?.throwIfAborted();
        const time = index / fps(settings.rate);
        await hear(time + AUDIO_LEAD);
        const frame = sequenceFrameAt(index, frames.from, sequence.rate, settings.rate);
        const picture = await renderFrame(
          compositor,
          project,
          sequence,
          frame,
          scale,
          'export',
          settings.captions,
        );
        compositor.present(picture);
        compositor.release(picture);
        await video.add(time, 1 / fps(settings.rate));
        onProgress?.((index + 1) / total);
      }
    }
    await hear(Infinity);
    signal?.throwIfAborted();
    await output.finalize();
  } catch (error) {
    if (output.state !== 'finalized') await output.cancel();
    throw error;
  } finally {
    await sounds?.return(undefined);
    compositor?.dispose();
  }
  if (!target.buffer) throw new Error('The export produced no file.');
  return { data: new Uint8Array(target.buffer), mimeType: output.format.mimeType };
}
