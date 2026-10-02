import { useMemo, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Check, Radio, Section } from '@/components/office/DialogFields';

import { cellRange, rangeToA1, type RangeRef } from '../../shared/model/address';

import { AdvancedImportDialog } from './AdvancedImportDialog';
import { DataPreview, LinesPreview } from './DataPreview';
import styles from './DataTools.module.css';
import { FixedWidthRuler } from './FixedWidthRuler';
import { PendingButton } from './PendingButton';
import { guessBreaks } from './split';
import { previewFields, type TextToColumnsOptions } from './textToColumns';
import { usePendingAction } from './usePendingAction';
import { WizardDelimiters } from './WizardDelimiters';
import { WizardFormats } from './WizardFormats';

type Step = 1 | 2 | 3;

const KIND_LABEL = { delimited: 'Delimited', fixed: 'Fixed Width' } as const;

/**
 * Data > Text to Columns: Excel's Convert Text to Columns Wizard. Step 1
 * picks Delimited or Fixed width, step 2 the delimiters or break lines,
 * step 3 each column's format and the destination; Finish works at any
 * step. `lines` are the source column's text, `parseRange` reads the
 * Destination box, and `onFinish` gets the settings (`textToColumns`
 * turns them into writes; ask REPLACE_PROMPT when it `replaces`).
 */
export function TextToColumnsWizard({
  lines,
  initial,
  parseRange,
  onFinish,
  onCancel,
}: {
  lines: readonly string[];
  initial: TextToColumnsOptions;
  parseRange: (text: string) => RangeRef | undefined;
  onFinish: (options: TextToColumnsOptions) => unknown;
  onCancel: () => void;
}) {
  const [step, setStep] = useState<Step>(1);
  const [options, setOptions] = useState(initial);
  const [headers, setHeaders] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [destination, setDestination] = useState(
    () => `=${rangeToA1(cellRange(initial.destination.row, initial.destination.col), true)}`,
  );
  const [error, setError] = useState<string>();
  const set = (patch: Partial<TextToColumnsOptions>) => setOptions({ ...options, ...patch });
  const target = parseRange(destination.replace(/^=/, ''));
  const rows = useMemo(() => previewFields(lines, options), [lines, options]);

  const { run, pending, spinning } = usePendingAction(() =>
    target
      ? onFinish({ ...options, destination: { row: target.top, col: target.left } })
      : undefined,
  );
  const finish = () => {
    if (!target) {
      setStep(3);
      setError("Reference isn't valid.");
      return;
    }
    run();
  };
  const next = () => {
    // Fixed width starts with the break lines Excel guesses from the text's spacing.
    if (step === 1 && options.kind === 'fixed' && !options.breaks.length)
      set({ breaks: guessBreaks(lines) });
    setStep(step === 1 ? 2 : 3);
  };

  return (
    <>
      <Dialog
        title={`Convert Text to Columns Wizard - Step ${String(step)} of 3`}
        onOk={step === 3 ? finish : next}
        onCancel={onCancel}
        width={560}
        buttons={
          <>
            <DialogButton onClick={onCancel}>Cancel</DialogButton>
            <DialogButton
              disabled={step === 1 || pending}
              onClick={() => setStep(step === 3 ? 2 : 1)}
            >
              &lt; Back
            </DialogButton>
            <DialogButton disabled={step === 3 || pending} onClick={next}>
              Next &gt;
            </DialogButton>
            <PendingButton label="Finish" pending={pending} spinning={spinning} onClick={finish} />
          </>
        }
      >
        {step === 1 && (
          <div className={styles.stack}>
            <p className={styles.note}>
              The Text Wizard has determined that your data is {KIND_LABEL[initial.kind]}.
            </p>
            <p className={styles.note}>
              If this is correct, choose Next, or choose the data type that best describes your
              data.
            </p>
            <Section title="Original data type">
              <div className={`${styles.stack} ${styles.tight}`} role="radiogroup">
                <Radio
                  label="Delimited - Characters such as commas or tabs separate each field."
                  name="data-type"
                  checked={options.kind === 'delimited'}
                  onChange={() => set({ kind: 'delimited' })}
                />
                <Radio
                  label="Fixed width - Fields are aligned in columns with spaces between each field."
                  name="data-type"
                  checked={options.kind === 'fixed'}
                  onChange={() => set({ kind: 'fixed' })}
                />
              </div>
            </Section>
            <Check label="My data has headers" checked={headers} onChange={setHeaders} />
            <LinesPreview lines={lines} label="Preview of selected data" />
          </div>
        )}
        {step === 2 && options.kind === 'delimited' && (
          <div className={styles.stack}>
            <p className={styles.note}>
              This screen lets you set the delimiters your data contains. You can see how your text
              is affected in the preview below.
            </p>
            <WizardDelimiters
              value={options.delimiters}
              onChange={(delimiters) => set({ delimiters })}
            />
            <DataPreview rows={rows} headerRow={headers} />
          </div>
        )}
        {step === 2 && options.kind === 'fixed' && (
          <div className={styles.stack}>
            <p className={styles.note}>
              This screen lets you set field widths (column breaks). Lines with arrows signify a
              column break.
            </p>
            <ul className={styles.note}>
              <li>To CREATE a break line, click at the desired position.</li>
              <li>To DELETE a break line, double click on the line.</li>
              <li>To MOVE a break line, click and drag it.</li>
            </ul>
            <FixedWidthRuler
              lines={lines}
              breaks={options.breaks}
              onChange={(breaks) => set({ breaks })}
            />
          </div>
        )}
        {step === 3 && (
          <div className={styles.stack}>
            <p className={styles.note}>
              This screen lets you select each column and set the Data Format.
            </p>
            <WizardFormats
              rows={rows}
              formats={options.formats}
              headerRow={headers}
              destination={destination}
              destinationValid={!error}
              onFormats={(formats) => set({ formats })}
              onDestination={(text) => {
                setDestination(text);
                setError(undefined);
              }}
              onAdvanced={() => setAdvanced(true)}
            />
            {error && (
              <p className={styles.note} role="alert">
                {error}
              </p>
            )}
          </div>
        )}
      </Dialog>
      {advanced && (
        <AdvancedImportDialog
          value={options.numbers}
          onOk={(numbers) => {
            set({ numbers });
            setAdvanced(false);
          }}
          onCancel={() => setAdvanced(false)}
        />
      )}
    </>
  );
}
