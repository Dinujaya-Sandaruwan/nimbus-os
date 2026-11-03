/** Equalizer presets, in decibels for the ten bands from 31 Hz to 16 kHz. */
import { EQ_BANDS, type EqSettings } from '../../shared/store';

export interface EqPreset {
  name: string;
  bands: number[];
}

export const EQ_PRESETS: EqPreset[] = [
  { name: 'Flat', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { name: 'Bass Boost', bands: [7, 6, 4, 2, 0, 0, 0, 0, 0, 0] },
  { name: 'Treble', bands: [0, 0, 0, 0, 0, 1, 2, 4, 6, 7] },
  { name: 'Vocal', bands: [-2, -2, -1, 1, 3, 4, 3, 1, 0, -1] },
  { name: 'Rock', bands: [5, 4, 2, -1, -2, -1, 2, 3, 4, 4] },
  { name: 'Pop', bands: [-1, 1, 3, 4, 3, 0, -1, -1, 1, 2] },
  { name: 'Jazz', bands: [3, 2, 1, 2, -1, -1, 0, 1, 2, 3] },
  { name: 'Electronic', bands: [5, 4, 1, 0, -2, 1, 0, 2, 4, 5] },
  { name: 'Acoustic', bands: [4, 3, 2, 1, 1, 1, 2, 3, 2, 2] },
  { name: 'Late Night', bands: [3, 2, 1, 0, 0, 0, 0, -1, -2, -3] },
  { name: 'Driving', bands: [5, 4, 2, 0, -1, 0, 2, 3, 4, 3] },
];

/** The settings a preset turns into; picking one also switches the equalizer on. */
export function applyPreset(preset: EqPreset): Pick<EqSettings, 'enabled' | 'preset' | 'bands'> {
  return { enabled: true, preset: preset.name, bands: [...preset.bands] };
}

/** Moving one band by hand means no preset describes the sound any more. */
export function withBand(
  bands: readonly number[],
  index: number,
  decibels: number,
): Pick<EqSettings, 'preset' | 'bands'> {
  const next = Array.from({ length: EQ_BANDS }, (_, i) => bands[i] ?? 0);
  next[index] = decibels;
  return { preset: null, bands: next };
}

/** Shown under each slider: 1000 Hz reads 1k. */
export const bandLabel = (frequency: number): string =>
  frequency >= 1000 ? `${frequency / 1000}k` : String(frequency);
