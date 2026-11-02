import { useRef, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import { Check, Field, Radio, Section, Select } from '@/components/office/DialogFields';
import dialog from '@/components/office/Dialog.module.css';

import { columnName, rangeToA1 } from '../../shared/model/address';
import {
  PAPER_SIZES,
  pageSetupOf,
  SCALE_MAX,
  SCALE_MIN,
  type HeaderFooter,
  type IndexSpan,
  type PageMargins,
  type SheetPageSetup,
} from '../../shared/model/pageSetup';
import { changePageSetup } from '../../shared/store/pageSetup';
import { activeSheetOf, useSheetsStore } from '../../shared/store/store';

import { parsePrintArea, parseTitles, type PageSetupTab } from './commands';
import styles from './PageSetup.module.css';

const TABS: { id: PageSetupTab; label: string }[] = [
  { id: 'page', label: 'Page' },
  { id: 'margins', label: 'Margins' },
  { id: 'headerFooter', label: 'Header/Footer' },
  { id: 'sheet', label: 'Sheet' },
];

const MARGIN_FIELDS: readonly (readonly [keyof PageMargins, string])[] = [
  ['top', 'Top'],
  ['bottom', 'Bottom'],
  ['left', 'Left'],
  ['right', 'Right'],
  ['header', 'Header'],
  ['footer', 'Footer'],
];

const CODES: readonly (readonly [string, string])[] = [
  ['Page', '&P'],
  ['Pages', '&N'],
  ['Date', '&D'],
  ['Time', '&T'],
  ['File', '&F'],
  ['Sheet', '&A'],
];

const rowsText = (span: IndexSpan | null) =>
  span ? `$${String(span.first + 1)}:$${String(span.last + 1)}` : '';
const colsText = (span: IndexSpan | null) =>
  span ? `$${columnName(span.first)}:$${columnName(span.last)}` : '';

type Section3 = 'header' | 'footer';

function PageTab({
  draft,
  patch,
  scaleText,
  setScaleText,
}: {
  draft: SheetPageSetup;
  patch: (next: Partial<SheetPageSetup>) => void;
  scaleText: string;
  setScaleText: (text: string) => void;
}) {
  const fit = draft.fitTo;
  const pages = (value: number) => (value === 0 ? '' : String(value));
  const parsePages = (text: string) => Math.max(0, Math.floor(Number(text)) || 0);
  return (
    <div className={styles.body}>
      <Section title="Orientation">
        <div className={styles.pair}>
          <Radio
            label="Portrait"
            name="orientation"
            checked={draft.orientation === 'portrait'}
            onChange={() => patch({ orientation: 'portrait' })}
          />
          <Radio
            label="Landscape"
            name="orientation"
            checked={draft.orientation === 'landscape'}
            onChange={() => patch({ orientation: 'landscape' })}
          />
        </div>
      </Section>
      <Section title="Scaling">
        <div className={styles.pair}>
          <Radio
            label="Adjust to"
            name="scaling"
            checked={!fit}
            onChange={() => patch({ fitTo: null })}
          />
          <input
            aria-label="Adjust to percent"
            className={`${dialog.input} ${styles.small}`}
            inputMode="numeric"
            disabled={!!fit}
            value={scaleText}
            onChange={(event) => setScaleText(event.target.value)}
          />
          <span>% normal size</span>
        </div>
        <div className={styles.pair}>
          <Radio
            label="Fit to"
            name="scaling"
            checked={!!fit}
            onChange={() => patch({ fitTo: fit ?? { wide: 1, tall: 0 } })}
          />
          <input
            aria-label="Pages wide"
            className={`${dialog.input} ${styles.small}`}
            inputMode="numeric"
            disabled={!fit}
            value={fit ? pages(fit.wide) : '1'}
            onChange={(event) =>
              fit && patch({ fitTo: { ...fit, wide: parsePages(event.target.value) } })
            }
          />
          <span>page(s) wide by</span>
          <input
            aria-label="Pages tall"
            className={`${dialog.input} ${styles.small}`}
            inputMode="numeric"
            placeholder="Auto"
            disabled={!fit}
            value={fit ? pages(fit.tall) : ''}
            onChange={(event) =>
              fit && patch({ fitTo: { ...fit, tall: parsePages(event.target.value) } })
            }
          />
          <span>tall</span>
        </div>
      </Section>
      <Select
        label="Paper size"
        value={draft.paper}
        options={PAPER_SIZES.map((paper) => [paper.id, paper.name] as const)}
        onChange={(paper) => patch({ paper })}
      />
      <Field label="First page number">
        <input
          className={`${dialog.input} ${styles.small}`}
          inputMode="numeric"
          placeholder="Auto"
          value={draft.firstPageNumber ?? ''}
          onChange={(event) => {
            const value = Math.floor(Number(event.target.value));
            patch({ firstPageNumber: event.target.value.trim() && value >= 0 ? value : null });
          }}
        />
      </Field>
    </div>
  );
}

function MarginsTab({
  texts,
  setTexts,
  draft,
  patch,
}: {
  texts: Record<keyof PageMargins, string>;
  setTexts: (next: Record<keyof PageMargins, string>) => void;
  draft: SheetPageSetup;
  patch: (next: Partial<SheetPageSetup>) => void;
}) {
  return (
    <div className={styles.body}>
      <Section title="Margins, in inches">
        <div className={styles.grid3}>
          {MARGIN_FIELDS.map(([key, label]) => (
            <Field key={key} label={label}>
              <input
                className={dialog.input}
                inputMode="decimal"
                value={texts[key]}
                onChange={(event) => setTexts({ ...texts, [key]: event.target.value })}
              />
            </Field>
          ))}
        </div>
      </Section>
      <Section title="Center on page">
        <Check
          label="Horizontally"
          checked={draft.centerHorizontally}
          onChange={(centerHorizontally) => patch({ centerHorizontally })}
        />
        <Check
          label="Vertically"
          checked={draft.centerVertically}
          onChange={(centerVertically) => patch({ centerVertically })}
        />
      </Section>
    </div>
  );
}

function HeaderFooterTab({
  draft,
  patch,
}: {
  draft: SheetPageSetup;
  patch: (next: Partial<SheetPageSetup>) => void;
}) {
  // The box a code button types into: the last one with the focus.
  const last = useRef<{ which: Section3; key: keyof HeaderFooter; input: HTMLInputElement } | null>(
    null,
  );
  const insert = (code: string) => {
    const at = last.current;
    if (!at) return;
    const { which, key, input } = at;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    const value = input.value.slice(0, start) + code + input.value.slice(end);
    patch({ [which]: { ...draft[which], [key]: value } });
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(start + code.length, start + code.length);
    });
  };
  const row = (which: Section3, title: string) => (
    <Section title={title}>
      <div className={styles.grid3}>
        {(['left', 'center', 'right'] as const).map((key) => (
          <Field key={key} label={key[0]!.toUpperCase() + key.slice(1)}>
            <input
              aria-label={`${title} ${key}`}
              className={dialog.input}
              value={draft[which][key]}
              onFocus={(event) => {
                last.current = { which, key, input: event.currentTarget };
              }}
              onChange={(event) =>
                patch({ [which]: { ...draft[which], [key]: event.target.value } })
              }
            />
          </Field>
        ))}
      </div>
    </Section>
  );
  return (
    <div className={styles.body}>
      {row('header', 'Header')}
      {row('footer', 'Footer')}
      <div className={styles.codes}>
        {CODES.map(([label, code]) => (
          <DialogButton
            key={code}
            onClick={() => {
              insert(code);
            }}
          >
            {label}
          </DialogButton>
        ))}
      </div>
    </div>
  );
}

function SheetTab({
  texts,
  setTexts,
  draft,
  patch,
}: {
  texts: { area: string; rows: string; cols: string };
  setTexts: (next: { area: string; rows: string; cols: string }) => void;
  draft: SheetPageSetup;
  patch: (next: Partial<SheetPageSetup>) => void;
}) {
  return (
    <div className={styles.body}>
      <Field label="Print area">
        <input
          className={dialog.input}
          placeholder="The whole sheet"
          value={texts.area}
          spellCheck={false}
          onChange={(event) => setTexts({ ...texts, area: event.target.value })}
        />
      </Field>
      <Section title="Print titles">
        <Field label="Rows to repeat at top">
          <input
            className={dialog.input}
            placeholder="$1:$1"
            value={texts.rows}
            spellCheck={false}
            onChange={(event) => setTexts({ ...texts, rows: event.target.value })}
          />
        </Field>
        <Field label="Columns to repeat at left">
          <input
            className={dialog.input}
            placeholder="$A:$A"
            value={texts.cols}
            spellCheck={false}
            onChange={(event) => setTexts({ ...texts, cols: event.target.value })}
          />
        </Field>
      </Section>
      <Section title="Print">
        <Check
          label="Gridlines"
          checked={draft.gridlines}
          onChange={(gridlines) => patch({ gridlines })}
        />
        <Check
          label="Row and column headings"
          checked={draft.headings}
          onChange={(headings) => patch({ headings })}
        />
      </Section>
      <Section title="Page order">
        <div className={styles.pair}>
          <Radio
            label="Down, then over"
            name="pageOrder"
            checked={draft.pageOrder === 'downThenOver'}
            onChange={() => patch({ pageOrder: 'downThenOver' })}
          />
          <Radio
            label="Over, then down"
            name="pageOrder"
            checked={draft.pageOrder === 'overThenDown'}
            onChange={() => patch({ pageOrder: 'overThenDown' })}
          />
        </div>
      </Section>
    </div>
  );
}

/**
 * Page Setup: everything about how the active sheet prints, set together
 * and applied as one undoable step on OK. The dialog's target says which
 * tab it opens on.
 */
export function PageSetupDialog({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [initial] = useState(() => pageSetupOf(activeSheetOf(store.getState())));
  const [tab, setTab] = useState<PageSetupTab>(
    () => (store.getState().dialogTarget as PageSetupTab | null) ?? 'page',
  );
  const [draft, setDraft] = useState(initial);
  const [scaleText, setScaleText] = useState(String(initial.scale));
  const [marginTexts, setMarginTexts] = useState(
    () =>
      Object.fromEntries(
        MARGIN_FIELDS.map(([key]) => [key, String(initial.margins[key])]),
      ) as Record<keyof PageMargins, string>,
  );
  const [sheetTexts, setSheetTexts] = useState({
    area: initial.printArea ? rangeToA1(initial.printArea, true) : '',
    rows: rowsText(initial.titleRows),
    cols: colsText(initial.titleCols),
  });
  const [problem, setProblem] = useState<string | null>(null);
  const patch = (next: Partial<SheetPageSetup>) => setDraft((was) => ({ ...was, ...next }));

  const ok = () => {
    const scale = Number(scaleText);
    if (!draft.fitTo && !(scale >= SCALE_MIN && scale <= SCALE_MAX)) {
      setTab('page');
      setProblem(`Enter a scale from ${String(SCALE_MIN)} to ${String(SCALE_MAX)}.`);
      return;
    }
    if (draft.fitTo && draft.fitTo.wide === 0 && draft.fitTo.tall === 0) {
      setTab('page');
      setProblem('Enter how many pages wide or tall to fit to.');
      return;
    }
    const margins = {} as PageMargins;
    for (const [key, label] of MARGIN_FIELDS) {
      const value = Number(marginTexts[key]);
      if (marginTexts[key].trim() === '' || !(value >= 0)) {
        setTab('margins');
        setProblem(`The ${label.toLowerCase()} margin must be a number of inches.`);
        return;
      }
      margins[key] = value;
    }
    const paper = PAPER_SIZES.find((each) => each.id === draft.paper) ?? PAPER_SIZES[0];
    const across = draft.orientation === 'landscape' ? paper.height : paper.width;
    const down = draft.orientation === 'landscape' ? paper.width : paper.height;
    if (margins.left + margins.right >= across || margins.top + margins.bottom >= down) {
      setTab('margins');
      setProblem("The margins don't leave any room on the paper.");
      return;
    }
    const printArea = parsePrintArea(sheetTexts.area);
    const titleRows = parseTitles(sheetTexts.rows, 'rows');
    const titleCols = parseTitles(sheetTexts.cols, 'cols');
    if (printArea === undefined || titleRows === undefined || titleCols === undefined) {
      setTab('sheet');
      setProblem(
        printArea === undefined
          ? "The print area isn't a valid range, such as $A$1:$F$40."
          : titleRows === undefined
            ? "Rows to repeat must be whole rows, such as $1:$2."
            : 'Columns to repeat must be whole columns, such as $A:$B.',
      );
      return;
    }
    onClose();
    changePageSetup(store, 'Page Setup', {
      ...draft,
      scale: draft.fitTo ? draft.scale : scale,
      margins,
      printArea,
      titleRows,
      titleCols,
    });
    store.getState().focus();
  };

  return (
    <Dialog
      title="Page Setup"
      tabs={TABS}
      tab={tab}
      onTab={(id) => {
        setTab(id as PageSetupTab);
        setProblem(null);
      }}
      onOk={ok}
      onCancel={onClose}
      width={460}
    >
      {tab === 'page' && (
        <PageTab draft={draft} patch={patch} scaleText={scaleText} setScaleText={setScaleText} />
      )}
      {tab === 'margins' && (
        <MarginsTab
          texts={marginTexts}
          setTexts={setMarginTexts}
          draft={draft}
          patch={patch}
        />
      )}
      {tab === 'headerFooter' && <HeaderFooterTab draft={draft} patch={patch} />}
      {tab === 'sheet' && (
        <SheetTab texts={sheetTexts} setTexts={setSheetTexts} draft={draft} patch={patch} />
      )}
      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
    </Dialog>
  );
}
