/**
 * Clip › Audio Gain (G), as in Premiere: set the selected clips' gain,
 * adjust it, or normalize their peaks, with the loudest peak as they play
 * now shown underneath once their waveforms are read.
 */
import { useEffect, useMemo, useState } from 'react';

import { applyGain, clipPeaks, gainTargets } from '../../shared/commands/gain';
import { GAIN_MAX, GAIN_MIN, type GainChange } from '../../shared/edit/gain';
import { getSequence } from '../../shared/model/lookup';
import type { Id } from '../../shared/model/types';
import { useMontageStore } from '../../shared/store/store';
import { Dialog } from '../../shared/ui/Dialog';
import styles from './AudioGain.module.css';

type Mode = GainChange['mode'];

const MODES: { mode: Mode; label: string }[] = [
  { mode: 'set', label: 'Set Gain to' },
  { mode: 'adjust', label: 'Adjust Gain by' },
  { mode: 'normalize-max', label: 'Normalize Max Peak to' },
  { mode: 'normalize-all', label: 'Normalize All Peaks to' },
];

const format = (db: number) => (Number.isFinite(db) ? `${db.toFixed(1)} dB` : '-∞ dB');

export function AudioGainDialog({ onClose }: { onClose: () => void }) {
  const store = useMontageStore();
  const { project, activeSequenceId, selectedClips } = store.getState();
  const sequence = getSequence(project, activeSequenceId);
  const targets = useMemo(
    () => (sequence ? gainTargets(sequence, selectedClips) : []),
    [sequence, selectedClips],
  );
  const firstGain = targets[0]?.clip.gain ?? 0;
  const sameGain = targets.every((ref) => ref.clip.gain === firstGain);
  const [mode, setMode] = useState<Mode>('adjust');
  const [values, setValues] = useState<Record<Mode, number>>({
    set: sameGain ? firstGain : 0,
    adjust: 0,
    'normalize-max': 0,
    'normalize-all': 0,
  });
  const [peaks, setPeaks] = useState<ReadonlyMap<Id, number> | null>(null);

  useEffect(() => {
    if (!sequence) return;
    let live = true;
    void clipPeaks(project, sequence, targets).then((found) => {
      if (live) setPeaks(found);
    });
    return () => {
      live = false;
    };
  }, [project, sequence, targets]);

  const loudest = useMemo(() => {
    if (!peaks) return null;
    let db = -Infinity;
    for (const { clip } of targets)
      db = Math.max(db, (peaks.get(clip.id) ?? -Infinity) + clip.gain);
    return db;
  }, [peaks, targets]);

  const normalizing = mode === 'normalize-max' || mode === 'normalize-all';
  const ok = () => {
    const db = Math.min(GAIN_MAX, Math.max(GAIN_MIN, values[mode]));
    applyGain(store, { mode, db }, peaks ?? new Map());
    onClose();
  };

  return (
    <Dialog
      title="Audio Gain"
      onOk={ok}
      onCancel={onClose}
      okDisabled={!targets.length || (normalizing && !peaks)}
      width={360}
    >
      {!targets.length && <p className={styles.note}>Select audio clips to change their gain.</p>}
      <div role="radiogroup" aria-label="Gain" className={styles.modes}>
        {MODES.map(({ mode: option, label }) => (
          <label key={option} className={styles.mode}>
            <input
              type="radio"
              name="audio-gain"
              checked={mode === option}
              onChange={() => {
                setMode(option);
              }}
            />
            <span className={styles.label}>{label}</span>
            <input
              className={styles.input}
              type="number"
              aria-label={label}
              step={0.1}
              min={GAIN_MIN}
              max={GAIN_MAX}
              value={values[option]}
              onFocus={() => {
                setMode(option);
              }}
              onChange={(event) => {
                const next = event.target.valueAsNumber;
                if (Number.isFinite(next)) setValues((v) => ({ ...v, [option]: next }));
              }}
            />
            <span className={styles.unit}>dB</span>
          </label>
        ))}
      </div>
      <div className={styles.peak}>
        Peak Amplitude: {loudest === null ? 'Reading…' : format(loudest)}
      </div>
    </Dialog>
  );
}
