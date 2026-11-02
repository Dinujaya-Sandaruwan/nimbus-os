import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Check, Radio, Section } from '@/components/office/DialogFields';

import { useSheetsStore } from '../../shared/store/store';

import { liveClip, pasteClip } from './clip';
import styles from './Clipboard.module.css';
import type { PasteOperation, PasteOptions, PasteWhat } from './paste';

/** The Paste choices, down the first column then the second, as Excel lays them out. */
const WHATS: readonly (readonly [PasteWhat, string])[] = [
  ['all', 'All'],
  ['allSourceTheme', 'All using Source theme'],
  ['formulas', 'Formulas'],
  ['allExceptBorders', 'All except borders'],
  ['values', 'Values'],
  ['columnWidths', 'Column widths'],
  ['formats', 'Formats'],
  ['formulasAndNumberFormats', 'Formulas and number formats'],
  ['comments', 'Comments and Notes'],
  ['valuesAndNumberFormats', 'Values and number formats'],
  ['validation', 'Validation'],
  ['allMergingConditionalFormats', 'All merging conditional formats'],
];

const OPERATIONS: readonly (readonly [PasteOperation, string])[] = [
  ['none', 'None'],
  ['multiply', 'Multiply'],
  ['add', 'Add'],
  ['divide', 'Divide'],
  ['subtract', 'Subtract'],
];

/** Choices that paste no cell contents, so no operation applies to them. */
const NO_CONTENTS: ReadonlySet<PasteWhat> = new Set([
  'formats',
  'comments',
  'validation',
  'columnWidths',
]);

/**
 * Paste Special (Ctrl+Alt+V): pastes what Sheets copied with only some of
 * it, combining numbers with those there, skipping blanks, transposed or
 * as links to the copied cells.
 */
export function PasteSpecial({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [what, setWhat] = useState<PasteWhat>('all');
  const [operation, setOperation] = useState<PasteOperation>('none');
  const [skipBlanks, setSkipBlanks] = useState(false);
  const [transpose, setTranspose] = useState(false);
  const contents = !NO_CONTENTS.has(what);
  const canLink = (what === 'all' || what === 'allExceptBorders') && !transpose;

  const paste = (options: PasteOptions) => {
    onClose();
    const clip = liveClip();
    if (clip) pasteClip(store, clip, options);
  };

  return (
    <Dialog
      title="Paste Special"
      width={440}
      onCancel={onClose}
      onOk={() =>
        paste({
          what,
          operation: contents ? operation : 'none',
          skipBlanks,
          transpose,
        })
      }
      extra={
        <DialogButton disabled={!canLink} onClick={() => paste({ what, link: true })}>
          Paste Link
        </DialogButton>
      }
    >
      <Section title="Paste">
        <div className={styles.choices}>
          {WHATS.map(([value, label]) => (
            <Radio
              key={value}
              name="paste"
              label={label}
              checked={what === value}
              onChange={() => setWhat(value)}
            />
          ))}
        </div>
      </Section>
      <Section title="Operation">
        <div className={styles.choices}>
          {OPERATIONS.map(([value, label]) => (
            <Radio
              key={value}
              name="operation"
              label={label}
              checked={operation === value}
              disabled={!contents}
              onChange={() => setOperation(value)}
            />
          ))}
        </div>
      </Section>
      <div className={styles.choices}>
        <Check label="Skip blanks" checked={skipBlanks} onChange={setSkipBlanks} />
        <Check label="Transpose" checked={transpose} onChange={setTranspose} />
      </div>
    </Dialog>
  );
}
