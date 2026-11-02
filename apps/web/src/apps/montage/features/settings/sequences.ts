/**
 * Sequence presets and settings, as Premiere's New Sequence and Sequence
 * Settings dialogs offer them: a frame size, frame rate and audio sample
 * rate, picked from a preset or typed in.
 */
import { createSequence, type SequenceSettings } from '../../shared/model/create';
import { addItems } from '../../shared/model/items';
import { allClips } from '../../shared/model/lookup';
import type { Id, Project, Sequence } from '../../shared/model/types';
import type { FrameRate } from '../../shared/time';

export interface SequencePreset {
  id: string;
  label: string;
  settings: SequenceSettings;
}

const preset = (
  id: string,
  label: string,
  width: number,
  height: number,
  num: number,
  den = 1,
): SequencePreset => ({
  id,
  label,
  settings: { width, height, rate: { num, den }, sampleRate: 48000 },
});

export const SEQUENCE_PRESETS: readonly SequencePreset[] = [
  preset('1080p24', 'HD 1080p 23.976 fps', 1920, 1080, 24000, 1001),
  preset('1080p25', 'HD 1080p 25 fps', 1920, 1080, 25),
  preset('1080p29', 'HD 1080p 29.97 fps', 1920, 1080, 30000, 1001),
  preset('1080p30', 'HD 1080p 30 fps', 1920, 1080, 30),
  preset('1080p50', 'HD 1080p 50 fps', 1920, 1080, 50),
  preset('1080p60', 'HD 1080p 60 fps', 1920, 1080, 60),
  preset('720p25', 'HD 720p 25 fps', 1280, 720, 25),
  preset('720p30', 'HD 720p 30 fps', 1280, 720, 30),
  preset('2160p25', 'UHD 2160p 25 fps', 3840, 2160, 25),
  preset('2160p30', 'UHD 2160p 30 fps', 3840, 2160, 30),
  preset('vertical30', 'Vertical 1080×1920 30 fps', 1080, 1920, 30),
  preset('square30', 'Square 1080×1080 30 fps', 1080, 1080, 30),
];

export const SAMPLE_RATES: readonly number[] = [32000, 44100, 48000, 96000];

const sameRate = (a: FrameRate, b: FrameRate) => a.num * b.den === b.num * a.den;

/** The preset these settings match, or null for custom settings. */
export function presetFor(settings: SequenceSettings): SequencePreset | null {
  return (
    SEQUENCE_PRESETS.find(
      ({ settings: p }) =>
        p.width === settings.width &&
        p.height === settings.height &&
        sameRate(p.rate, settings.rate) &&
        p.sampleRate === settings.sampleRate,
    ) ?? null
  );
}

/** Video encoders want even sizes; keep them between 16 and 8192 pixels. */
export function frameSize(value: number): number {
  const even = Math.round(value / 2) * 2;
  return Math.min(8192, Math.max(16, Number.isFinite(even) ? even : 16));
}

/** "Sequence 01", "Sequence 02"…, the first not taken in the bin. */
export function nextSequenceName(project: Project, binId: Id | null): string {
  const taken = new Set(
    Object.values(project.items)
      .filter((item) => item.binId === binId)
      .map((item) => item.name),
  );
  for (let n = 1; ; n++) {
    const name = `Sequence ${String(n).padStart(2, '0')}`;
    if (!taken.has(name)) return name;
  }
}

export function addSequence(
  project: Project,
  name: string,
  settings: SequenceSettings,
  binId: Id | null,
  tracks: { video: number; audio: number },
): { project: Project; sequence: Sequence } {
  const sequence = createSequence(name, settings, binId, tracks);
  return { project: addItems(project, [sequence]), sequence };
}

/**
 * Whether the frame rate can still change: sequences count time in their
 * own frames, so once anything sits on the timeline, as in Premiere, the
 * timebase is fixed.
 */
export function canChangeRate(sequence: Sequence): boolean {
  return (
    allClips(sequence).length === 0 &&
    sequence.markers.length === 0 &&
    sequence.captionTracks.every((track) => track.captions.length === 0) &&
    sequence.inPoint === null &&
    sequence.outPoint === null
  );
}

/** The sequence with new settings and name; the rate only changes while it can. */
export function applySettings(
  sequence: Sequence,
  name: string,
  settings: SequenceSettings,
): Sequence {
  const rate =
    canChangeRate(sequence) && !sameRate(settings.rate, sequence.rate)
      ? settings.rate
      : sequence.rate;
  const next = { ...sequence, ...settings, rate, name: name.trim() || sequence.name };
  const same =
    next.name === sequence.name &&
    next.width === sequence.width &&
    next.height === sequence.height &&
    next.sampleRate === sequence.sampleRate &&
    next.rate === sequence.rate;
  return same ? sequence : next;
}
