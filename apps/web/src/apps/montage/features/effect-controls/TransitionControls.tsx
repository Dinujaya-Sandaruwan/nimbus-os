/**
 * Effect Controls for the selected transition, as in Premiere: its length
 * as timecode, where it sits over the cut, Reverse, and its own settings,
 * with the two clips and the transition drawn over each other in the lane.
 */
import { useState } from 'react';

import * as tr from '../../shared/commands/transitions';
import { paramDefault } from '../../shared/effects/registry';
import { effectContext } from '../../shared/edit/effects';
import {
  alignmentOf,
  updateTransitions,
  type Alignment,
  type TransitionRef,
} from '../../shared/edit/transitions';
import { transitionSpans, type TransitionSpan } from '../../shared/model/transitions';
import type { Clip, ParamValue, Sequence } from '../../shared/model/types';
import { useMontage, useMontageStore } from '../../shared/store/store';
import { formatTimecode, parseTimecode } from '../../shared/time';
import { transitionDef, transitionValues } from '../../shared/transitions/registry';
import { dragEdit } from '../../shared/commands/sequence';
import { ValueControl } from '../../shared/ui/ValueControl';
import styles from './EffectControls.module.css';

const ALIGNMENTS: { value: Exclude<Alignment, 'custom'>; label: string }[] = [
  { value: 'center', label: 'Center at Cut' },
  { value: 'start', label: 'Start at Cut' },
  { value: 'end', label: 'End at Cut' },
];

function DurationField({
  frames,
  sequence,
  onSet,
}: {
  frames: number;
  sequence: Sequence;
  onSet: (frames: number) => void;
}) {
  const shown = formatTimecode(frames, sequence.rate);
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    const parsed = text === null ? null : parseTimecode(text, sequence.rate);
    if (parsed !== null && parsed > 0) onSet(parsed);
    setText(null);
  };
  return (
    <input
      className={styles.text}
      aria-label="Duration"
      value={text ?? shown}
      onFocus={(event) => {
        setText(shown);
        event.currentTarget.select();
      }}
      onChange={(event) => {
        setText(event.target.value);
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape') {
          setText(null);
          event.currentTarget.blur();
        }
      }}
    />
  );
}

/** The lane's picture: clip A above, clip B below, and the transition across them. */
function Diagram({
  span,
  clips,
}: {
  span: TransitionSpan | null;
  clips: [Clip | null, Clip | null];
}) {
  if (!span) return <div className={styles.lane} />;
  const pad = Math.max(1, Math.round((span.end - span.start) * 0.25));
  const from = span.start - pad;
  const length = span.end + pad - from;
  const at = (frame: number) => `${String(((frame - from) / length) * 100)}%`;
  const bar = (clip: Clip, top: boolean) => {
    const left = Math.max(from, clip.start);
    const right = Math.min(span.end + pad, clip.start + clip.duration);
    return (
      <div
        className={styles.diagramClip}
        data-top={top || undefined}
        style={{ left: at(left), width: `${String(((right - left) / length) * 100)}%` }}
      >
        {top ? 'A' : 'B'}
      </div>
    );
  };
  return (
    <div className={styles.lane}>
      {clips[0] && bar(clips[0], true)}
      {clips[1] && bar(clips[1], false)}
      <div
        className={styles.diagramTransition}
        style={{
          left: at(span.start),
          width: `${String(((span.end - span.start) / length) * 100)}%`,
        }}
      />
    </div>
  );
}

export function TransitionControls({
  selected,
  sequence,
}: {
  selected: TransitionRef;
  sequence: Sequence;
}) {
  const store = useMontageStore();
  const project = useMontage((s) => s.project);
  const { transition, clip, track } = selected;
  const def = transitionDef(transition.type);
  const name = def?.name ?? transition.type;
  const context = effectContext(project, sequence, clip);
  const values = transitionValues(transition, context);
  const shown = transitionSpans(track).find((s) => s.transition.id === transition.id) ?? null;
  const alignment = alignmentOf(transition);
  const cut = Boolean(shown?.from && shown.to);
  const row = (label: string, control: React.ReactNode) => (
    <div key={label} className={styles.row}>
      <div className={styles.setting} style={{ paddingLeft: 8 + 14 }}>
        <span className={styles.stopwatchSpace} />
        <span className={styles.name}>{label}</span>
        <span className={styles.value}>{control}</span>
      </div>
      <div className={styles.lane} />
    </div>
  );
  const scrub = (key: string, label: string) => () => {
    const edit = dragEdit(store, label);
    return (value: ParamValue) => {
      edit((s) =>
        updateTransitions(s, [transition.id], (t) => ({
          ...t,
          params: { ...t.params, [key]: value },
        })),
      );
    };
  };

  return (
    <div role="group" aria-label={name}>
      <div className={styles.kindHeading}>
        {track.kind === 'video' ? 'Video' : 'Audio'} Transition
      </div>
      <div className={styles.row} data-header>
        <div className={styles.setting}>
          <span className={styles.effectName}>{name}</span>
        </div>
        <Diagram span={shown} clips={[shown?.from ?? null, shown?.to ?? null]} />
      </div>
      {row(
        'Duration',
        <DurationField
          frames={transition.duration}
          sequence={sequence}
          onSet={(frames) => {
            tr.setDuration(store, transition.id, frames);
          }}
        />,
      )}
      {cut &&
        row(
          'Alignment',
          <select
            className={styles.select}
            aria-label="Alignment"
            value={alignment}
            onChange={(event) => {
              const value = ALIGNMENTS.find((a) => a.value === event.target.value)?.value;
              if (value) tr.setAlignment(store, transition.id, value);
            }}
          >
            {ALIGNMENTS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
            {alignment === 'custom' && <option value="custom">Custom Start</option>}
          </select>,
        )}
      {track.kind === 'video' &&
        row(
          'Reverse',
          <input
            type="checkbox"
            className={styles.check}
            aria-label="Reverse"
            checked={transition.reversed}
            onChange={(event) => {
              tr.setReversed(store, transition.id, event.target.checked);
            }}
          />,
        )}
      {def?.params.map((p) =>
        row(
          p.name,
          <ValueControl
            def={p}
            value={values[p.key] ?? paramDefault(p, context)}
            onScrub={scrub(p.key, `Change ${p.name}`)}
            onSet={(value) => {
              tr.setTransitionParam(store, transition.id, p.key, `Change ${p.name}`, value);
            }}
          />,
        ),
      )}
    </div>
  );
}
