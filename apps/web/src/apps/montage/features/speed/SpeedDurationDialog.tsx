/**
 * Clip › Speed/Duration (Ctrl+R), as in Premiere: a speed in percent and
 * the length it gives, linked so changing one changes the other, with
 * Reverse Speed and Ripple Edit. The length is the first selected clip's.
 */
import { useId, useState } from 'react';

import { editSequence, selectedClipIds, active } from '../../shared/commands/sequence';
import { setSpeed } from '../../shared/edit/clips';
import { clipSourceSpan, findClip } from '../../shared/model/lookup';
import { useMontageStore } from '../../shared/store/store';
import { formatTimecode, framesToSeconds, parseTimecode } from '../../shared/time';
import { Dialog } from '../../shared/ui/Dialog';
import styles from './SpeedDuration.module.css';

/** Premiere allows 0.01% to 10,000%. */
const MIN_PERCENT = 0.01;
const MAX_PERCENT = 10000;

export function SpeedDurationDialog({ onClose }: { onClose: () => void }) {
  const store = useMontageStore();
  const ids = useId();
  const [initial] = useState(() => {
    const context = active(store);
    const refs = context
      ? selectedClipIds(context)
          .map((id) => findClip(context.sequence, id))
          .filter((ref) => ref !== null)
      : [];
    const first = refs[0]?.clip ?? null;
    return {
      sequence: context?.sequence ?? null,
      first,
      count: refs.length,
      percent: first ? first.speed * 100 : 100,
      reversed: first?.reversed ?? false,
    };
  });
  const { sequence, first } = initial;
  const [percent, setPercent] = useState(initial.percent);
  const [reversed, setReversed] = useState(initial.reversed);
  const [ripple, setRipple] = useState(false);
  const [durationText, setDurationText] = useState<string | null>(null);
  const frozen = first?.speed === 0;

  // The first clip's length at this speed.
  const span = first && sequence ? clipSourceSpan(first, sequence) : 0;
  const frames =
    first && sequence
      ? frozen
        ? first.duration
        : Math.max(1, Math.round(span / (framesToSeconds(1, sequence.rate) * (percent / 100))))
      : 0;

  const setDuration = (text: string) => {
    setDurationText(null);
    if (!sequence || !first || frozen) return;
    const next = parseTimecode(text, sequence.rate);
    if (next === null || next <= 0) return;
    const seconds = framesToSeconds(next, sequence.rate);
    setPercent(clampPercent((span / seconds) * 100));
  };

  const ok = () => {
    editSequence(store, 'Speed/Duration', (context) =>
      setSpeed(context.sequence, selectedClipIds(context), {
        speed: clampPercent(percent) / 100,
        reversed,
        ripple,
      }),
    );
    onClose();
  };

  if (!sequence || !first) {
    return (
      <Dialog title="Clip Speed / Duration" onOk={onClose} onCancel={onClose} okDisabled>
        <p className={styles.note}>Select clips on the Timeline to change their speed.</p>
      </Dialog>
    );
  }

  return (
    <Dialog title="Clip Speed / Duration" onOk={ok} onCancel={onClose} width={340}>
      <div className={styles.row}>
        <label htmlFor={`${ids}-speed`} className={styles.label}>
          Speed
        </label>
        <input
          id={`${ids}-speed`}
          className={styles.input}
          type="number"
          step={1}
          min={MIN_PERCENT}
          max={MAX_PERCENT}
          disabled={frozen}
          value={Math.round(percent * 100) / 100}
          onChange={(event) => {
            const next = event.target.valueAsNumber;
            if (Number.isFinite(next) && next > 0) setPercent(next);
          }}
        />
        <span className={styles.unit}>%</span>
      </div>
      <div className={styles.row}>
        <label htmlFor={`${ids}-duration`} className={styles.label}>
          Duration
        </label>
        <input
          id={`${ids}-duration`}
          className={styles.timecode}
          disabled={frozen}
          value={durationText ?? formatTimecode(frames, sequence.rate)}
          onFocus={(event) => {
            setDurationText(event.currentTarget.value);
            event.currentTarget.select();
          }}
          onChange={(event) => {
            setDurationText(event.target.value);
          }}
          onBlur={(event) => {
            setDuration(event.currentTarget.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') setDuration(event.currentTarget.value);
          }}
        />
      </div>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={reversed}
          onChange={(event) => {
            setReversed(event.target.checked);
          }}
        />
        Reverse Speed
      </label>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={ripple}
          onChange={(event) => {
            setRipple(event.target.checked);
          }}
        />
        Ripple Edit, Shifting Trailing Clips
      </label>
      {initial.count > 1 && (
        <p className={styles.note}>
          Applies to {initial.count} clips; the length shown is the first one&apos;s.
        </p>
      )}
    </Dialog>
  );
}

function clampPercent(value: number): number {
  return Math.min(MAX_PERCENT, Math.max(MIN_PERCENT, value));
}
