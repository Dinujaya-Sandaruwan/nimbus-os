/**
 * What an export makes: the file format, the picture size and frame rate,
 * the quality, and which part of the sequence. Premiere's Export Settings,
 * trimmed to what the browser's encoders can do.
 */
import type { AudioCodec, VideoCodec } from 'mediabunny';

import { marked } from '../commands/sequence';
import { sequenceDuration } from '../model/lookup';
import type { Sequence } from '../model/types';
import { fps, type FrameRate } from '../time';

export type ExportFormat = 'mp4' | 'webm' | 'wav';
export type ExportQuality = 'low' | 'medium' | 'high' | 'very-high';
export type ExportRange = 'entire' | 'in-out' | 'custom';

/** Sequence frames, end exclusive. */
export interface FrameRange {
  from: number;
  to: number;
}
/** A video codec, or the format's best one the browser can encode. */
export type CodecChoice = 'auto' | VideoCodec;

export interface FormatInfo {
  label: string;
  extension: string;
  /** Codecs to try, best first; the first the browser can encode is used. */
  video: readonly VideoCodec[];
  audio: readonly AudioCodec[];
}

export const FORMATS: Record<ExportFormat, FormatInfo> = {
  mp4: {
    label: 'MP4',
    extension: 'mp4',
    video: ['avc', 'hevc', 'vp9', 'av1'],
    // Browsers without an AAC encoder (Chromium on Linux) still write Opus into MP4.
    audio: ['aac', 'opus'],
  },
  webm: { label: 'WebM', extension: 'webm', video: ['vp9', 'av1', 'vp8'], audio: ['opus'] },
  wav: { label: 'Waveform Audio (WAV)', extension: 'wav', video: [], audio: ['pcm-s16'] },
};

export const QUALITIES: readonly { id: ExportQuality; label: string }[] = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'very-high', label: 'Very High' },
];

export interface ExportPreset {
  id: string;
  label: string;
  /** Null to match the sequence. */
  size: { width: number; height: number } | null;
}

export const PRESETS: readonly ExportPreset[] = [
  { id: 'match', label: 'Match Sequence Settings', size: null },
  { id: '2160p', label: '4K UHD (3840 × 2160)', size: { width: 3840, height: 2160 } },
  { id: '1080p', label: 'HD 1080p (1920 × 1080)', size: { width: 1920, height: 1080 } },
  { id: '720p', label: 'HD 720p (1280 × 720)', size: { width: 1280, height: 720 } },
  { id: 'vertical', label: 'Vertical 1080 × 1920', size: { width: 1080, height: 1920 } },
  { id: 'square', label: 'Square 1080 × 1080', size: { width: 1080, height: 1080 } },
];

export interface ExportSettings {
  format: ExportFormat;
  codec: CodecChoice;
  width: number;
  height: number;
  rate: FrameRate;
  quality: ExportQuality;
  /** The video's target bitrate in Mbps, or null to go by quality. */
  bitrate: number | null;
  /** Whether sound goes in too; a WAV is only sound. */
  audio: boolean;
  /** Whether the shown caption track's captions are drawn onto the picture. */
  captions: boolean;
  range: ExportRange;
  /** The frames a custom range covers. */
  custom: FrameRange;
}

/** Encoders want even sizes: 4:2:0 colour halves both. */
const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);

export function presetSize(preset: ExportPreset, sequence: Sequence) {
  const { width, height } = preset.size ?? sequence;
  return { width: even(width), height: even(height) };
}

export function defaultSettings(sequence: Sequence): ExportSettings {
  return {
    format: 'mp4',
    codec: 'auto',
    ...presetSize(PRESETS[0] ?? { id: 'match', label: '', size: null }, sequence),
    rate: sequence.rate,
    quality: 'high',
    bitrate: null,
    audio: true,
    captions: false,
    range: sequence.inPoint !== null || sequence.outPoint !== null ? 'in-out' : 'entire',
    custom: marked(sequence) ?? { from: 0, to: sequenceDuration(sequence) },
  };
}

/** The video codecs to try, best first: the one picked, or all the format's. */
export function videoCodecs({ format, codec }: Pick<ExportSettings, 'format' | 'codec'>) {
  const all = FORMATS[format].video;
  return codec !== 'auto' && all.includes(codec) ? [codec] : [...all];
}

/** Bits per pixel per frame for a suggested bitrate: about 10 Mbps at 1080p30. */
const BITS_PER_PIXEL = 0.16;

/** A target bitrate in Mbps that suits the picture size and frame rate, to half a Mbps. */
export function suggestedBitrate({
  width,
  height,
  rate,
}: Pick<ExportSettings, 'width' | 'height' | 'rate'>) {
  return Math.max(0.5, Math.round((width * height * fps(rate) * BITS_PER_PIXEL) / 500_000) / 2);
}

/** Roughly how many bytes `seconds` of video at the target bitrate take, sound aside. */
export function estimatedBytes(bitrate: number, seconds: number): number {
  return (bitrate * 1_000_000 * seconds) / 8;
}

/** The sequence frames an export covers, end exclusive; null when there's nothing. */
export function exportFrames(
  sequence: Sequence,
  range: ExportRange,
  custom: FrameRange | null = null,
): FrameRange | null {
  const end = sequenceDuration(sequence);
  const whole = { from: 0, to: end };
  const chosen =
    range === 'in-out'
      ? (marked(sequence) ?? whole)
      : range === 'custom' && custom
        ? { from: Math.max(0, custom.from), to: Math.min(end, custom.to) }
        : whole;
  return chosen.to > chosen.from ? chosen : null;
}

/** How many frames at `rate` fill `seconds`. */
export function frameCount(seconds: number, rate: FrameRate): number {
  return Math.max(0, Math.ceil(seconds * fps(rate) - 1e-6));
}

/** The sequence frame showing at the export's `index`th frame. */
export function sequenceFrameAt(
  index: number,
  from: number,
  sequenceRate: FrameRate,
  rate: FrameRate,
): number {
  return from + Math.floor((index * fps(sequenceRate)) / fps(rate) + 1e-6);
}

/** A file name for the sequence, safe on any disk. */
export function exportName(name: string, format: ExportFormat): string {
  const base = name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Sequence';
  const extension = `.${FORMATS[format].extension}`;
  return base.toLowerCase().endsWith(extension) ? base : base + extension;
}
