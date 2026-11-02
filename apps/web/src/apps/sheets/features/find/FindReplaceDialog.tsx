import { useId, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import fields from '@/components/office/Dialog.module.css';
import { Check, Select } from '@/components/office/DialogFields';

import type { RangeRef } from '../../shared/model/address';
import { useSheets, useSheetsStore } from '../../shared/store/store';
import { PendingButton } from '../../shared/ui/PendingButton';
import { usePending } from '../../shared/ui/usePending';

import {
  FIND_MESSAGES,
  findEvery,
  findMemory,
  findStep,
  rememberFind,
  replaceEvery,
  replaceStep,
  searchArea,
  showFound,
  type FindTab,
} from './find';
import styles from './FindReplaceDialog.module.css';
import { FindResults } from './FindResults';
import type { FindOptions, Found } from './search';

const TABS = [
  { id: 'find', label: 'Find' },
  { id: 'replace', label: 'Replace' },
] as const;
const WITHIN = [
  ['sheet', 'Sheet'],
  ['workbook', 'Workbook'],
] as const;
const BY = [
  ['rows', 'By Rows'],
  ['cols', 'By Columns'],
] as const;
const LOOK_IN = [
  ['formulas', 'Formulas'],
  ['values', 'Values'],
] as const;

/** Lets a button show it's working before a search of a big workbook runs. */
const later = (work: () => void) =>
  new Promise<void>((resolve) => setTimeout(resolve, 0)).then(work);

/**
 * Excel's Find and Replace (Ctrl+F, Ctrl+H): it stays open beside the
 * sheet, stepping through matches, listing them all, and replacing them
 * one at a time or all at once, with Options for where and how to match.
 */
export function FindReplaceDialog({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const target = useSheets((state) => state.dialogTarget);
  const workbook = useSheets((state) => state.engine.workbook);
  const id = useId();
  const [tab, setTab] = useState<FindTab>(target === 'replace' ? 'replace' : 'find');
  const [options, setOptions] = useState<FindOptions>(() => findMemory(store).options);
  const [replacement, setReplacement] = useState(() => findMemory(store).replace);
  const [more, setMore] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [results, setResults] = useState<{
    found: Found[];
    current: number;
    area: RangeRef[] | undefined;
  } | null>(null);
  const set = (patch: Partial<FindOptions>) => setOptions((now) => ({ ...now, ...patch }));
  const replacing = tab === 'replace';

  /** Remembers the search for next time and for Shift+F4. */
  const begin = () => rememberFind(store, options, replacement);

  const findNext = usePending(() =>
    later(() => {
      begin();
      if (!findStep(store, options)) setMessage(FIND_MESSAGES.notFound);
    }),
  );
  const findAll = usePending(() =>
    later(() => {
      begin();
      const area = searchArea(store.getState());
      const found = findEvery(store, options);
      setResults({ found, current: 0, area });
      const first = found[0];
      if (first) showFound(store, first, area);
      else setMessage(FIND_MESSAGES.notFound);
    }),
  );
  const replace = usePending(() =>
    later(() => {
      begin();
      setResults(null);
      if (replaceStep(store, options, replacement) === 'none')
        setMessage(FIND_MESSAGES.nothingToReplace);
    }),
  );
  const replaceAll = usePending(() =>
    later(() => {
      begin();
      setResults(null);
      const count = replaceEvery(store, options, replacement);
      setMessage(count ? FIND_MESSAGES.replaced(count) : FIND_MESSAGES.nothingToReplace);
    }),
  );
  const empty = !options.what;

  return (
    <>
      <Dialog
        title="Find and Replace"
        width={500}
        modeless
        tabs={TABS}
        tab={tab}
        onTab={(next) => setTab(next as FindTab)}
        onOk={() => {
          if (!empty) findNext.run();
        }}
        onCancel={onClose}
        buttons={null}
      >
        <div className={styles.fields}>
          <label htmlFor={`${id}-what`}>Find what:</label>
          <input
            id={`${id}-what`}
            className={fields.input}
            value={options.what}
            data-autofocus
            onChange={(event) => set({ what: event.target.value })}
          />
          {replacing && (
            <>
              <label htmlFor={`${id}-with`}>Replace with:</label>
              <input
                id={`${id}-with`}
                className={fields.input}
                value={replacement}
                onChange={(event) => setReplacement(event.target.value)}
              />
            </>
          )}
        </div>
        {more && (
          <div className={styles.options}>
            <Select
              label="Within:"
              value={options.within}
              options={WITHIN}
              onChange={(within) => set({ within: within as FindOptions['within'] })}
            />
            <Check
              label="Match case"
              checked={options.matchCase}
              onChange={(matchCase) => set({ matchCase })}
            />
            <Select
              label="Search:"
              value={options.by}
              options={BY}
              onChange={(by) => set({ by: by as FindOptions['by'] })}
            />
            <Check
              label="Match entire cell contents"
              checked={options.entireCell}
              onChange={(entireCell) => set({ entireCell })}
            />
            <Select
              label="Look in:"
              value={replacing ? 'formulas' : options.lookIn}
              options={LOOK_IN}
              disabled={replacing}
              onChange={(lookIn) => set({ lookIn: lookIn as FindOptions['lookIn'] })}
            />
          </div>
        )}
        <div className={styles.row}>
          <DialogButton onClick={() => setMore(!more)}>
            {more ? 'Options <<' : 'Options >>'}
          </DialogButton>
        </div>
        <div className={styles.row}>
          {replacing && (
            <>
              <PendingButton
                disabled={empty}
                pending={replaceAll.pending}
                spinning={replaceAll.spinning}
                onClick={replaceAll.run}
              >
                Replace All
              </PendingButton>
              <PendingButton
                disabled={empty}
                pending={replace.pending}
                spinning={replace.spinning}
                onClick={replace.run}
              >
                Replace
              </PendingButton>
            </>
          )}
          <PendingButton
            disabled={empty}
            pending={findAll.pending}
            spinning={findAll.spinning}
            onClick={findAll.run}
          >
            Find All
          </PendingButton>
          <PendingButton
            primary
            disabled={empty}
            pending={findNext.pending}
            spinning={findNext.spinning}
            onClick={findNext.run}
          >
            Find Next
          </PendingButton>
          <DialogButton onClick={onClose}>Close</DialogButton>
        </div>
        {results && results.found.length > 0 && (
          <FindResults
            workbook={workbook}
            found={results.found}
            current={results.current}
            onPick={(index) => {
              const found = results.found[index];
              if (!found) return;
              setResults({ ...results, current: index });
              showFound(store, found, results.area);
            }}
          />
        )}
      </Dialog>
      {message && (
        <Dialog
          title="Sheets"
          width={440}
          onOk={() => setMessage(null)}
          onCancel={() => setMessage(null)}
          buttons={
            <DialogButton primary onClick={() => setMessage(null)}>
              OK
            </DialogButton>
          }
        >
          <p className={styles.message}>{message}</p>
        </Dialog>
      )}
    </>
  );
}
