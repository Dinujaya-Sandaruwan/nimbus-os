/** What can be done to a film's sound, apart from the audio graph so that it can be tested. */
import type { SoundPreset } from '../../shared/prefs';

export const SOUND_PRESETS: { id: SoundPreset; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'voices', label: 'Clear voices' },
  { id: 'night', label: 'Night' },
];

/** Whether this takes more than the video element itself can do. */
export function needsAudioGraph(volume: number, preset: SoundPreset, delay: number): boolean {
  return volume > 1 || preset !== 'normal' || delay > 0;
}

/** The furthest the sound can be held back. It can only be later, never earlier. */
export const MAX_AUDIO_DELAY = 2;
