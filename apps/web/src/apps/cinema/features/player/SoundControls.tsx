import { usePrefs } from '../../shared/prefs';

import styles from './Panels.module.css';
import { SOUND_PRESETS } from './sound';

interface Props {
  tracks: { id: string; label: string; enabled: boolean }[];
  onTrack: (id: string) => void;
}

/** How the film's sound is treated, and which of its tracks plays. */
export function SoundControls({ tracks, onTrack }: Props) {
  const preset = usePrefs((state) => state.soundPreset);
  const update = usePrefs((state) => state.update);
  return (
    <>
      <h3>Sound</h3>
      <div className={styles.chips}>
        {SOUND_PRESETS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={preset === id}
            onClick={() => update({ soundPreset: id })}
          >
            {label}
          </button>
        ))}
      </div>
      {tracks.length > 1 && (
        <div className={styles.chips} role="group" aria-label="Sound track">
          {tracks.map((track) => (
            <button
              key={track.id}
              type="button"
              aria-pressed={track.enabled}
              onClick={() => onTrack(track.id)}
            >
              {track.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
