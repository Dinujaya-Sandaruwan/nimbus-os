import { useEffect, useMemo, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Check, Field, Radio } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';

import { activeEditor, useWriter } from '../../shared/editor/store';
import { formatNumber } from '../../shared/model/numbering';

import { markerNumber } from './autoFormat';
import { itemAfter, numberedItem, valueCommand, type ValueChoice } from './renumber';
import styles from './SetValueDialog.module.css';

/** Word's highest list number. */
const MAX_VALUE = 32767;

/** A value typed as a number, or as the marker it draws: `c`, `iv`. */
function parseValue(text: string): number | null {
  const typed = text.trim();
  if (/^\d{1,5}$/.test(typed)) return Number(typed);
  return markerNumber(typed)?.start ?? null;
}

/**
 * Home ▸ Paragraph ▸ Numbering ▸ Set Numbering Value: start a new list at
 * the item, or carry on the list before it, skipping ahead if asked.
 */
export function SetValueDialog({ onClose }: { onClose: () => void }) {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const item = useMemo(() => numberedItem(editor), [editor]);
  const [choice, setChoice] = useState<ValueChoice>({
    mode: 'new',
    advance: false,
    value: item?.value ?? 1,
  });

  // The number the item would carry on at, or null with no list before it.
  const continued = useMemo(() => {
    if (!item) return null;
    const command = valueCommand(item, { mode: 'continue', advance: false, value: item.value });
    return itemAfter(editor, command)?.value ?? null;
  }, [editor, item]);

  useEffect(() => {
    if (!item) onClose();
  }, [item, onClose]);

  if (!item) return null;

  const carrying = choice.mode === 'continue' && !choice.advance;
  const value = carrying ? (continued ?? choice.value) : choice.value;
  // Numbers may start at 0; letters and roman numerals have none for it.
  const lowest = item.level.format.startsWith('decimal') ? 0 : 1;
  const min = choice.mode === 'continue' ? (continued ?? lowest) : lowest;
  const preview = itemAfter(editor, valueCommand(item, { ...choice, value }))?.text ?? '';

  const update = (patch: Partial<ValueChoice>) => {
    const next = { ...choice, ...patch };
    // Skipping ahead only goes forward from where the list would carry on.
    if (next.mode === 'continue' && continued !== null) {
      next.value = Math.max(next.value, continued);
    }
    setChoice(next);
  };

  return (
    <Dialog
      title="Set Numbering Value"
      width={300}
      onCancel={onClose}
      onOk={() => {
        run(valueCommand(item, { ...choice, value }));
        onClose();
      }}
    >
      <div className={styles.choices}>
        <Radio
          label="Start new list"
          name="numbering"
          checked={choice.mode === 'new'}
          onChange={() => update({ mode: 'new' })}
        />
        <Radio
          label="Continue from previous list"
          name="numbering"
          checked={choice.mode === 'continue'}
          disabled={continued === null}
          onChange={() => update({ mode: 'continue' })}
        />
        <div className={styles.indent}>
          <Check
            label="Advance value (skip numbers)"
            checked={choice.advance}
            disabled={choice.mode !== 'continue'}
            onChange={(advance) => update({ advance })}
          />
        </div>
      </div>
      <SpinField
        label="Set value to:"
        value={value}
        format={(n) => formatNumber(n, item.level.format)}
        parse={parseValue}
        step={1}
        min={min}
        max={MAX_VALUE}
        disabled={carrying}
        onChange={(next) => update({ value: next })}
      />
      <Field label="Preview:">
        <div className={styles.preview} aria-label="Preview">
          {preview}
        </div>
      </Field>
    </Dialog>
  );
}
