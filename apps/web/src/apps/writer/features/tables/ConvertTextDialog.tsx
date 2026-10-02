import { useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Radio, Section } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';

import { activeEditor, useWriter } from '../../shared/editor/store';

import { FitSection } from './FitSection';
import styles from './TableDialogs.module.css';
import { COUNT_FIELD, MAX_COLUMNS, type TableFit } from './insertTable';
import {
  countColumns,
  countRows,
  guessSeparator,
  textToTable,
  type TextSeparator,
} from './textToTable';

type SeparatorKind = 'paragraphs' | 'commas' | 'tabs' | 'other';

const SEPARATORS: [SeparatorKind, string][] = [
  ['paragraphs', 'Paragraphs'],
  ['commas', 'Commas'],
  ['tabs', 'Tabs'],
];

/**
 * Insert ▸ Table ▸ Convert Text to Table…: the selected text split into
 * cells at paragraphs, commas, tabs or another character. The column count
 * starts at what the text divides into, and the rows follow from it.
 */
export function ConvertTextDialog({ onClose }: { onClose: () => void }) {
  const run = useWriter((state) => state.run);
  const editor = useWriter(activeEditor);
  const [kind, setKind] = useState<SeparatorKind>(() => {
    const guess = guessSeparator(editor);
    return typeof guess === 'string' ? guess : 'other';
  });
  const [other, setOther] = useState('-');
  const separatorOf = (next: SeparatorKind, text = other): TextSeparator =>
    next === 'other' ? { other: text } : next;
  const separator = separatorOf(kind);
  const [columns, setColumns] = useState(() => countColumns(editor, separator));
  const [fit, setFit] = useState<TableFit>({ kind: 'fixed', width: null });

  // Word recounts the columns whenever the separator changes.
  const choose = (next: SeparatorKind, text = other) => {
    setKind(next);
    setOther(text);
    setColumns(countColumns(editor, separatorOf(next, text)));
  };

  return (
    <Dialog
      title="Convert Text to Table"
      width={320}
      onCancel={onClose}
      onOk={() => {
        run(textToTable(separator, columns, fit));
        onClose();
      }}
    >
      <Section title="Table size">
        <div className={styles.fields}>
          <SpinField
            label="Number of columns:"
            value={columns}
            {...COUNT_FIELD}
            max={MAX_COLUMNS}
            onChange={setColumns}
          />
          <SpinField
            label="Number of rows:"
            value={countRows(editor, separator, columns)}
            {...COUNT_FIELD}
            max={Number.MAX_SAFE_INTEGER}
            readOnly
            onChange={() => undefined}
          />
        </div>
      </Section>
      <FitSection fit={fit} onFit={setFit} />
      <Section title="Separate text at">
        <div className={styles.separators}>
          {SEPARATORS.map(([value, label]) => (
            <Radio
              key={value}
              label={label}
              name="separator"
              checked={kind === value}
              onChange={() => choose(value)}
            />
          ))}
          <div className={styles.other}>
            <Radio
              label="Other:"
              name="separator"
              checked={kind === 'other'}
              onChange={() => choose('other')}
            />
            <input
              className={styles.otherText}
              aria-label="Other separator"
              value={other}
              maxLength={1}
              onChange={(event) => choose('other', event.target.value)}
            />
          </div>
        </div>
      </Section>
    </Dialog>
  );
}
