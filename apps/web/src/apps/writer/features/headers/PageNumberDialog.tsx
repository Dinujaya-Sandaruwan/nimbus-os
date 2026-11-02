import { useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Radio, Select } from '@/components/office/DialogFields';
import { SpinField } from '@/components/office/SpinField';

import { useWriter, useWriterStore } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import type { PageNumberFormat } from '../../shared/model/types';

import { formatPageNumbers } from './insert';
import styles from './PageNumberDialog.module.css';
import { formatPageNumber } from './stories';

export const PAGE_NUMBER_DIALOG = 'pageNumbers';

const FORMATS: readonly PageNumberFormat[] = [
  'decimal',
  'lowerLetter',
  'upperLetter',
  'lowerRoman',
  'upperRoman',
];

/** Word's highest starting page number. */
const MAX_START = 32767;

/**
 * Insert ▸ Page Number ▸ Format Page Numbers: how page numbers are
 * written, and whether they count on or start at a number of their own.
 */
export function PageNumberDialog({ onClose }: { onClose: () => void }) {
  const store = useWriterStore();
  const current = useWriter((state) => docAttrs(state.editor.doc).page.pageNumbers);
  const [format, setFormat] = useState(current.format);
  const [start, setStart] = useState(current.start);

  const sample = (value: number) => formatPageNumber(value, format);

  return (
    <Dialog
      title="Page Number Format"
      width={320}
      onCancel={onClose}
      onOk={() => {
        // Page numbering is the body's, even while a header is open.
        const writer = store.getState();
        formatPageNumbers(format, start)(writer.editor, writer.apply);
        onClose();
      }}
    >
      <Select
        label="Number format:"
        value={format}
        options={FORMATS.map((option) => [
          option,
          [1, 2, 3].map((value) => formatPageNumber(value, option)).join(', ') + ', …',
        ])}
        onChange={(value) => setFormat(value as PageNumberFormat)}
      />
      <fieldset className={styles.numbering}>
        <legend>Page numbering</legend>
        <Radio
          label="Continue from previous section"
          name="page-numbering"
          checked={start === undefined}
          onChange={() => setStart(undefined)}
        />
        <Radio
          label="Start at:"
          name="page-numbering"
          checked={start !== undefined}
          onChange={() => setStart(start ?? 1)}
        />
        <div className={styles.indent}>
          <SpinField
            label="Start at"
            value={start ?? 1}
            format={sample}
            parse={(text) => (/^\d{1,5}$/.test(text.trim()) ? Number(text) : null)}
            step={1}
            min={0}
            max={MAX_START}
            disabled={start === undefined}
            onChange={setStart}
          />
        </div>
      </fieldset>
    </Dialog>
  );
}
