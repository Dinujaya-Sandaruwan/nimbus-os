import { useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Field } from '@/components/office/DialogFields';

import {
  charsToPx,
  MAX_COL_WIDTH,
  MAX_ROW_HEIGHT,
  pointsToPx,
  pxToChars,
  pxToPoints,
} from '../../shared/model/sheet';
import { resizeLines, selectedSpans, type LineAxis } from '../../shared/store/sizing';
import { activeSheetOf, useSheetsStore, type SheetsStore } from '../../shared/store/store';

import styles from './Sizing.module.css';

/** The names DialogHost knows the sizing dialogs by. */
export const COLUMN_WIDTH = 'columnWidth';
export const ROW_HEIGHT = 'rowHeight';
export const STANDARD_WIDTH = 'standardWidth';

interface SizeProps {
  title: string;
  label: string;
  initial: string;
  max: number;
  onApply: (value: number) => void;
  onClose: () => void;
}

/** A dialog asking for one size, refusing what Excel would. */
function SizeDialog({ title, label, initial, max, onApply, onClose }: SizeProps) {
  const id = useId();
  const [text, setText] = useState(initial);
  const value = Number(text);
  const valid = text.trim() !== '' && Number.isFinite(value) && value >= 0 && value <= max;
  const ok = () => {
    if (!valid) return;
    onClose();
    onApply(value);
  };
  return (
    <Dialog title={title} onOk={ok} onCancel={onClose} width={260}>
      <Field label={label} htmlFor={id}>
        <input
          id={id}
          className={styles.input}
          inputMode="decimal"
          value={text}
          data-autofocus
          data-invalid={!valid || undefined}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setText(event.target.value)}
        />
      </Field>
      {!valid && (
        <p className={styles.problem} role="alert">
          Enter a number from 0 to {max}.
        </p>
      )}
    </Dialog>
  );
}

/** The selection's lines' size when they share one, else blank, as Excel shows it. */
function sharedSize(store: SheetsStore, axis: LineAxis): number | null {
  const state = store.getState();
  const sheet = activeSheetOf(state);
  const sizes = axis === 'cols' ? sheet.colWidths : sheet.rowHeights;
  const fallback = axis === 'cols' ? sheet.defaultColWidth : sheet.defaultRowHeight;
  const [first] = selectedSpans(state.selection, axis);
  const at = first?.[0] ?? 0;
  const size = sizes.get(at) ?? fallback;
  for (const [index, other] of sizes)
    if (
      other !== size &&
      selectedSpans(state.selection, axis).some(([a, b]) => index >= a && index <= b)
    )
      return null;
  return size;
}

/** Column Width: the selected columns' width in characters. */
export function ColumnWidth({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [size] = useState(() => sharedSize(store, 'cols'));
  return (
    <SizeDialog
      title="Column Width"
      label="Column width:"
      initial={size === null ? '' : String(pxToChars(size))}
      max={255}
      onClose={onClose}
      onApply={(chars) =>
        resizeLines(
          store,
          'cols',
          selectedSpans(store.getState().selection, 'cols'),
          Math.min(MAX_COL_WIDTH, chars ? charsToPx(chars) : 0),
        )
      }
    />
  );
}

/** Row Height: the selected rows' height in points. */
export function RowHeight({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [size] = useState(() => sharedSize(store, 'rows'));
  return (
    <SizeDialog
      title="Row Height"
      label="Row height:"
      initial={size === null ? '' : String(pxToPoints(size))}
      max={409}
      onClose={onClose}
      onApply={(points) =>
        resizeLines(
          store,
          'rows',
          selectedSpans(store.getState().selection, 'rows'),
          Math.min(MAX_ROW_HEIGHT, pointsToPx(points)),
        )
      }
    />
  );
}

/** Standard Width: the width of every column not given one of its own. */
export function StandardWidth({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [size] = useState(() => activeSheetOf(store.getState()).defaultColWidth);
  return (
    <SizeDialog
      title="Standard Width"
      label="Standard column width:"
      initial={String(pxToChars(size))}
      max={255}
      onClose={onClose}
      onApply={(chars) => {
        const state = store.getState();
        const sheetId = state.activeSheet;
        const width = Math.max(1, Math.min(MAX_COL_WIDTH, charsToPx(chars)));
        state.transact('Standard Width', (tx) =>
          tx.updateSheet(sheetId, { defaultColWidth: width }),
        );
      }}
    />
  );
}
