/**
 * The Essential Sound panel, as in Premiere: tag the selected audio as
 * Dialogue, Music, SFX or Ambience, then Auto-Match its loudness to what
 * that kind should be, and for music, generate keyframes that duck it
 * under the other kinds.
 */
import { useEffect, useMemo, useState } from 'react';

import { gainTargets } from '../../shared/commands/gain';
import {
  audioClips,
  autoMatch,
  clipLoudness,
  generateDucking,
  levelFrom,
  sourcePower,
  tagSound,
} from '../../shared/commands/sound';
import { DEFAULT_DUCKING, type Ducking } from '../../shared/edit/ducking';
import { LOUDNESS_TARGETS, SOUND_LABELS, SOUND_TYPES } from '../../shared/edit/sound';
import { getSequence } from '../../shared/model/lookup';
import type { Id, SoundType } from '../../shared/model/types';
import { useMontage, useMontageStore } from '../../shared/store/store';
import styles from './EssentialSound.module.css';

const lufs = (value: number) => (Number.isFinite(value) ? `${value.toFixed(1)} LUFS` : 'Silent');

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}

function Slider({ label, value, min, max, step, format, onChange }: SliderProps) {
  return (
    <label className={styles.slider}>
      <span className={styles.sliderLabel}>{label}</span>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => {
          onChange(event.target.valueAsNumber);
        }}
      />
      <span className={styles.value}>{format(value)}</span>
    </label>
  );
}

function DuckingSection() {
  const store = useMontageStore();
  const [ducking, setDucking] = useState<Ducking>(DEFAULT_DUCKING);
  const [busy, setBusy] = useState(false);
  const change = (patch: Partial<Ducking>) => {
    setDucking((d) => ({ ...d, ...patch }));
  };
  const toggle = (type: SoundType) => {
    change({
      against: ducking.against.includes(type)
        ? ducking.against.filter((t) => t !== type)
        : [...ducking.against, type],
    });
  };
  const generate = () => {
    const { project, activeSequenceId } = store.getState();
    const sequence = getSequence(project, activeSequenceId);
    if (!sequence) return;
    setBusy(true);
    void sourcePower(project, audioClips(sequence))
      .then((power) => {
        generateDucking(store, ducking, levelFrom(power));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <section className={styles.section} aria-label="Ducking">
      <h3 className={styles.heading}>Ducking</h3>
      <div className={styles.row}>
        <span className={styles.sliderLabel}>Duck against</span>
        <div className={styles.chips}>
          {SOUND_TYPES.filter((t) => t !== 'music').map((type) => (
            <button
              key={type}
              type="button"
              className={styles.chip}
              aria-pressed={ducking.against.includes(type)}
              onClick={() => {
                toggle(type);
              }}
            >
              {SOUND_LABELS[type]}
            </button>
          ))}
        </div>
      </div>
      <Slider
        label="Sensitivity"
        value={ducking.sensitivity}
        min={0}
        max={10}
        step={0.1}
        format={(v) => v.toFixed(1)}
        onChange={(sensitivity) => {
          change({ sensitivity });
        }}
      />
      <Slider
        label="Duck Amount"
        value={ducking.amount}
        min={-54}
        max={0}
        step={0.5}
        format={(v) => `${v.toFixed(1)} dB`}
        onChange={(amount) => {
          change({ amount });
        }}
      />
      <Slider
        label="Fades"
        value={ducking.fade * 1000}
        min={0}
        max={2000}
        step={10}
        format={(v) => `${String(Math.round(v))} ms`}
        onChange={(ms) => {
          change({ fade: ms / 1000 });
        }}
      />
      <button
        type="button"
        className={styles.action}
        disabled={busy || !ducking.against.length}
        onClick={generate}
      >
        {busy ? 'Generating…' : 'Generate Keyframes'}
      </button>
    </section>
  );
}

function LoudnessSection({ type, ids }: { type: SoundType; ids: readonly Id[] }) {
  const store = useMontageStore();
  const project = useMontage((s) => s.project);
  const sequence = useMontage((s) => getSequence(s.project, s.activeSequenceId));
  const [loudness, setLoudness] = useState<ReadonlyMap<Id, number> | null>(null);
  const clips = useMemo(
    () => (sequence ? audioClips(sequence).filter((c) => ids.includes(c.id)) : []),
    [sequence, ids],
  );

  useEffect(() => {
    if (!sequence) return;
    let live = true;
    // Waveforms are cached, so measuring again after an edit is quick.
    void sourcePower(project, clips).then((power) => {
      if (live) setLoudness(clipLoudness(sequence, clips, power));
    });
    return () => {
      live = false;
    };
  }, [project, sequence, clips]);

  const only = clips.length === 1 ? clips[0] : undefined;
  const measured = only && loudness?.get(only.id);
  return (
    <section className={styles.section} aria-label="Loudness">
      <h3 className={styles.heading}>Loudness</h3>
      <div className={styles.readout}>
        {only &&
          (!loudness
            ? 'Reading…'
            : measured === undefined
              ? 'Not measured'
              : `Plays at ${lufs(measured + only.gain)}`)}
        {!only && `${String(clips.length)} clips`}
        <span className={styles.target}>Target {lufs(LOUDNESS_TARGETS[type])}</span>
      </div>
      <button
        type="button"
        className={styles.action}
        disabled={!loudness}
        onClick={() => {
          if (loudness) autoMatch(store, loudness);
        }}
      >
        Auto-Match
      </button>
    </section>
  );
}

export function EssentialSoundPanel() {
  const store = useMontageStore();
  const sequence = useMontage((s) => getSequence(s.project, s.activeSequenceId));
  const selected = useMontage((s) => s.selectedClips);
  const targets = useMemo(
    () => (sequence ? gainTargets(sequence, selected).map((r) => r.clip) : []),
    [sequence, selected],
  );
  const ids = useMemo(() => targets.map((c) => c.id), [targets]);
  if (!sequence) return <div className={styles.empty}>(no sequence open)</div>;
  if (!targets.length)
    return (
      <div className={styles.empty}>
        Select audio clips to tag them as Dialogue, Music, SFX or Ambience.
      </div>
    );
  const first = targets[0]?.soundType ?? null;
  const type = targets.every((c) => c.soundType === first) ? first : null;
  const mixed = !type && targets.some((c) => c.soundType);

  return (
    <div className={styles.panel}>
      {type ? (
        <div className={styles.title}>
          <span className={styles.kind} data-type={type}>
            {SOUND_LABELS[type]}
          </span>
          <span className={styles.count}>
            {targets.length === 1 ? targets[0]?.name : `${String(targets.length)} clips`}
          </span>
          <button
            type="button"
            className={styles.clear}
            onClick={() => {
              tagSound(store, null);
            }}
          >
            Clear Audio Type
          </button>
        </div>
      ) : (
        <div className={styles.types}>
          <p className={styles.note}>
            {mixed
              ? 'The selected clips are of different kinds. Tag them all as:'
              : 'Tag the selected audio as:'}
          </p>
          {SOUND_TYPES.map((option) => (
            <button
              key={option}
              type="button"
              className={styles.typeButton}
              data-type={option}
              onClick={() => {
                tagSound(store, option);
              }}
            >
              {SOUND_LABELS[option]}
            </button>
          ))}
          {mixed && (
            <button
              type="button"
              className={styles.clear}
              onClick={() => {
                tagSound(store, null);
              }}
            >
              Clear Audio Type
            </button>
          )}
        </div>
      )}
      {type && <LoudnessSection type={type} ids={ids} />}
      {type === 'music' && <DuckingSection />}
    </div>
  );
}
