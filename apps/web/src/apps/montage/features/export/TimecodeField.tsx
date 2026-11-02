/** A labelled timecode box: typed text is read when it loses the focus or on Enter. */
import { useId, useState } from 'react';

import { formatTimecode, parseTimecode, type FrameRate } from '../../shared/time';
import dialogStyles from '../../shared/ui/Dialog.module.css';
import styles from './Export.module.css';

interface Props {
  label: string;
  /** Frames. */
  value: number;
  rate: FrameRate;
  onChange: (frames: number) => void;
}

export function TimecodeField({ label, value, rate, onChange }: Props) {
  const id = useId();
  const shown = formatTimecode(value, rate);
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    const parsed = text === null ? null : parseTimecode(text, rate);
    if (parsed !== null && parsed >= 0 && parsed !== value) onChange(parsed);
    setText(null);
  };
  return (
    <div className={dialogStyles.row}>
      <label htmlFor={id} className={dialogStyles.label}>
        {label}
      </label>
      <input
        id={id}
        className={`${dialogStyles.input} ${styles.timecode}`}
        spellCheck={false}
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
          if (event.key === 'Enter') {
            // Enter reads the timecode rather than pressing the dialog's Export button.
            event.preventDefault();
            event.stopPropagation();
            event.currentTarget.blur();
          }
          if (event.key === 'Escape') {
            event.stopPropagation();
            setText(null);
            event.currentTarget.blur();
          }
        }}
      />
    </div>
  );
}
