import { usePrefs } from '../../shared/prefs';

import styles from './Panels.module.css';
import { PanelSlider } from './PanelSlider';
import { MAX_AUDIO_DELAY, SOUND_PRESETS } from './sound';

interface Props {
  tracks: { id: string; label: string; enabled: boolean }[];
  onTrack: (id: string) => void;
  /** Seconds the sound runs behind the picture, for a film whose sound comes early. */
  delay: number;
  onDelay: (seconds: number) => void;
}

/** How the film's sound is treated, and which of its tracks plays. */
export function SoundControls({ tracks, onTrack, delay, onDelay }: Props) {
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
      <PanelSlider
        label="Delay"
        shown={delay === 0 ? 'None' : `${delay.toFixed(2)} s`}
        value={delay}
        min={0}
        max={MAX_AUDIO_DELAY}
        step={0.05}
        onChange={onDelay}
      />
      <p className={styles.hint}>Later only: browsers can't play sound ahead of the picture.</p>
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
