import { useId, useState, type ReactNode } from 'react';

import { Dialog } from './Dialog';
import fieldStyles from './Dialog.module.css';
import { Field } from './DialogFields';
import styles from './LinkDialog.module.css';

/**
 * Insert Hyperlink's Link to: its choices down the left, each an icon over
 * its name, as in Word and Excel.
 */
export function LinkModes<Mode extends string>({
  modes,
  mode,
  onChange,
}: {
  modes: readonly (readonly [Mode, string, ReactNode])[];
  mode: Mode;
  onChange: (mode: Mode) => void;
}) {
  return (
    <div className={styles.modes} role="tablist" aria-label="Link to">
      <div className={fieldStyles.fieldLabel}>Link to:</div>
      {modes.map(([value, label, icon]) => (
        <button
          key={value}
          type="button"
          role="tab"
          className={styles.mode}
          aria-selected={mode === value}
          onClick={() => onChange(value)}
        >
          {icon}
          {label}
        </button>
      ))}
    </div>
  );
}

/** ScreenTip…: the text shown when the pointer rests on the link. */
export function ScreenTipDialog({
  title,
  onDone,
  onClose,
}: {
  title: string;
  onDone: (title: string) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [value, setValue] = useState(title);
  return (
    <Dialog
      title="Set Hyperlink ScreenTip"
      width={340}
      onOk={() => {
        onDone(value);
        onClose();
      }}
      onCancel={onClose}
    >
      <Field label="ScreenTip text:" htmlFor={id}>
        <input
          id={id}
          className={fieldStyles.input}
          value={value}
          data-autofocus
          onChange={(event) => setValue(event.target.value)}
        />
      </Field>
    </Dialog>
  );
}
