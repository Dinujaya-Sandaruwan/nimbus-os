import { useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Field, Section, Select } from '@/components/office/DialogFields';

import { listKind, selectionList } from '../../shared/editor/lists';
import { activeEditor, useWriter } from '../../shared/editor/store';
import { formatNumber, numberLevels } from '../../shared/model/numbering';

import styles from './FormatDialog.module.css';
import {
  ALIGNMENTS,
  NUMBER_STYLES,
  numberFormatLevel,
  splitFormat,
  type NumberFormat,
} from './formats';
import { FormatPreview } from './FormatPreview';
import { choiceCommand, currentFirst, firstOf } from './library';

const known = (format: string) => NUMBER_STYLES.some(([style]) => style === format);

/**
 * Home ▸ Paragraph ▸ Numbering ▸ Define New Number Format: a number style,
 * the text around the number, and its alignment. OK numbers the selection
 * with it, and the document's formats offer it from then on.
 */
export function NumberFormatDialog({ onClose }: { onClose: () => void }) {
  const id = useId();
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const [base] = useState(() => {
    const first = currentFirst(selectionList(editor));
    return first && listKind(first) === 'number' && known(first.format)
      ? first
      : firstOf(numberLevels());
  });
  const [choice, setChoice] = useState<NumberFormat>(() => ({
    format: base.format,
    align: base.align,
    ...splitFormat(base.text),
  }));
  const level = numberFormatLevel(base, choice);
  const update = (patch: Partial<NumberFormat>) => setChoice({ ...choice, ...patch });

  return (
    <Dialog
      title="Define New Number Format"
      width={360}
      onCancel={onClose}
      onOk={() => {
        run(choiceCommand(level));
        onClose();
      }}
    >
      <Section title="Number format">
        <Select
          label="Number style:"
          value={choice.format}
          options={NUMBER_STYLES}
          onChange={(format) => update({ format: format as NumberFormat['format'] })}
        />
        <Field label="Number format:" htmlFor={id}>
          <div className={styles.format}>
            <input
              id={id}
              aria-label="Text before the number"
              value={choice.before}
              spellCheck={false}
              onChange={(event) => update({ before: event.target.value })}
            />
            <span className={styles.number} title="The number">
              {formatNumber(base.start, choice.format)}
            </span>
            <input
              aria-label="Text after the number"
              value={choice.after}
              spellCheck={false}
              onChange={(event) => update({ after: event.target.value })}
            />
          </div>
        </Field>
        <div className={styles.row}>
          <Select
            label="Alignment:"
            value={choice.align}
            options={ALIGNMENTS}
            onChange={(align) => update({ align: align as NumberFormat['align'] })}
          />
        </div>
      </Section>
      <Section title="Preview">
        <FormatPreview level={level} />
      </Section>
    </Dialog>
  );
}
