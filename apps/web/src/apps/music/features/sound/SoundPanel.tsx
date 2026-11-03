/** Crossfade, gapless and the equalizer. YouTube makes its own sound, so they rest for streams. */
import { Switch } from '@/components/controls/Switch';
import { currentTrack, usePlayerStore } from '@/stores/player';

import { EQ_FREQUENCIES } from '../../shared/audio/graph';
import { MAX_CROSSFADE, setCrossfade, setEq, setGapless, useMusicStore } from '../../shared/store';
import { isStream } from '../../shared/types';

import { applyPreset, bandLabel, EQ_PRESETS, withBand } from './presets';
import styles from './SoundPanel.module.css';

const MAX_DB = 12;

export function SoundPanel() {
  const crossfade = useMusicStore((s) => s.crossfade);
  const gapless = useMusicStore((s) => s.gapless);
  const eq = useMusicStore((s) => s.eq);
  const streaming = usePlayerStore((s) => isStream(currentTrack(s)));

  return (
    <div className={styles.panel}>
      {streaming && (
        <p className={styles.reason}>
          YouTube’s player makes the sound for Driving Music, so these only apply to your own files.
        </p>
      )}
      <fieldset className={styles.group} disabled={streaming}>
        <legend>Between songs</legend>
        <label className={styles.line}>
          <span>Crossfade</span>
          <output>{crossfade ? `${crossfade} s` : 'Off'}</output>
          <input
            type="range"
            min={0}
            max={MAX_CROSSFADE}
            step={1}
            value={crossfade}
            onChange={(event) => setCrossfade(Number(event.target.value))}
          />
        </label>
        <div className={styles.switchLine}>
          <span>
            Near-gapless
            <small>
              {crossfade > 0
                ? 'Crossfade already joins the songs.'
                : 'Starts the next song as this one ends.'}
            </small>
          </span>
          <Switch
            label="Near-gapless playback"
            checked={gapless && crossfade === 0}
            disabled={streaming || crossfade > 0}
            onChange={setGapless}
            size="small"
          />
        </div>
      </fieldset>

      <fieldset className={styles.group} disabled={streaming}>
        <legend>
          Equalizer
          <Switch
            label="Equalizer"
            checked={eq.enabled}
            disabled={streaming}
            onChange={(enabled) => setEq({ enabled })}
            size="small"
          />
        </legend>
        <div className={styles.presets}>
          {EQ_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              aria-pressed={eq.enabled && eq.preset === preset.name}
              onClick={() => setEq(applyPreset(preset))}
            >
              {preset.name}
            </button>
          ))}
        </div>
        <div className={styles.bands} data-off={!eq.enabled || undefined}>
          <label className={styles.band}>
            <input
              type="range"
              aria-label="Preamp"
              min={-MAX_DB}
              max={MAX_DB}
              step={0.5}
              value={eq.preamp}
              disabled={!eq.enabled || streaming}
              onChange={(event) => setEq({ preamp: Number(event.target.value) })}
            />
            <span>Pre</span>
          </label>
          <span className={styles.divider} />
          {EQ_FREQUENCIES.map((frequency, index) => (
            <label key={frequency} className={styles.band}>
              <input
                type="range"
                aria-label={`${bandLabel(frequency)} hertz`}
                min={-MAX_DB}
                max={MAX_DB}
                step={0.5}
                value={eq.bands[index] ?? 0}
                disabled={!eq.enabled || streaming}
                onChange={(event) => setEq(withBand(eq.bands, index, Number(event.target.value)))}
              />
              <span>{bandLabel(frequency)}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
