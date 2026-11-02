import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';

import { compiledFormat } from '../../../shared/format/formatCode';

import type { CellStyle } from '../../../shared/model/styles';
import { useSheets, useSheetsStore } from '../../../shared/store/store';

import { AlignmentTab } from './AlignmentTab';
import { BorderTab } from './BorderTab';
import { FillTab } from './FillTab';
import { FontTab } from './FontTab';
import styles from './FormatCells.module.css';
import {
  applyFormatCells,
  FORMAT_TABS,
  readSelection,
  rememberedTab,
  rememberTab,
  withBorders,
  type BorderDraft,
  type FormatSelection,
  type FormatTab,
  type TabProps,
} from './formatCells';
import { NumberTab } from './NumberTab';
import { ProtectionTab } from './ProtectionTab';

const isTab = (id: string | null): id is FormatTab => FORMAT_TABS.some((tab) => tab.id === id);

/** A style seen as Format Cells sees a selection, for the Style dialog's Format. */
function styleSelection(style: Readonly<CellStyle>): FormatSelection {
  return {
    style,
    mixed: new Set(),
    borders: {
      top: style.borderTop,
      bottom: style.borderBottom,
      left: style.borderLeft,
      right: style.borderRight,
      insideH: null,
      insideV: null,
      diagonalUp: style.borderDiagonalUp,
      diagonalDown: style.borderDiagonalDown,
    },
    rows: false,
    cols: false,
    merged: false,
    value: null,
  };
}

interface Props {
  onClose: () => void;
  /**
   * Formats a style rather than the selection, as the Style dialog's
   * Format does: the dialog opens on `style` and hands the result to `onApply`.
   */
  style?: Readonly<CellStyle>;
  onApply?: (style: CellStyle) => void;
  /** The tab to open on, when not the store's dialog target. */
  tab?: FormatTab;
}

/**
 * Format Cells (Ctrl+1): Excel's six tabs over the selection. Controls
 * start from the active cell, blank where the selected cells differ, and
 * OK changes only what was touched.
 */
export function FormatCellsDialog({ onClose, style: ofStyle, onApply, tab: openOn }: Props) {
  const store = useSheetsStore();
  const target = useSheets((state) => state.dialogTarget);
  const [base] = useState(() =>
    ofStyle ? styleSelection(ofStyle) : readSelection(store.getState()),
  );
  const [tab, setTab] = useState<FormatTab>(
    openOn ?? (!ofStyle && isTab(target) ? target : rememberedTab()),
  );
  const [changes, setChanges] = useState<Partial<CellStyle>>({});
  const [borders, setBorders] = useState<BorderDraft>({});
  const [merge, setMerge] = useState<boolean | undefined>(undefined);
  const [deletedFormats, setDeletedFormats] = useState<string[]>([]);
  const [badFormat, setBadFormat] = useState(false);

  const props: TabProps = {
    style: { ...base.style, ...changes },
    mixed: (key) => !(key in changes) && base.mixed.has(key),
    change: (patch) => setChanges((current) => ({ ...current, ...patch })),
  };

  const close = () => {
    if (!ofStyle) rememberTab(tab);
    onClose();
  };
  const ok = () => {
    if (changes.numFmt !== undefined && !compiledFormat(changes.numFmt)) {
      setTab('number');
      setBadFormat(true);
      return;
    }
    close();
    if (onApply) onApply(withBorders({ ...base.style, ...changes }, borders));
    else applyFormatCells(store, { style: changes, borders, merge, deletedFormats });
  };

  return (
    <Dialog
      title="Format Cells"
      width={560}
      tabs={FORMAT_TABS}
      tab={tab}
      onTab={(id) => {
        if (isTab(id)) setTab(id);
      }}
      onOk={ok}
      onCancel={close}
    >
      <div className={styles.page}>
        {tab === 'number' && (
          <NumberTab
            {...props}
            value={base.value}
            onDeleteFormat={(code) => setDeletedFormats((current) => [...current, code])}
          />
        )}
        {tab === 'alignment' && (
          <AlignmentTab
            {...props}
            merged={ofStyle ? null : (merge ?? base.merged)}
            onMerge={setMerge}
          />
        )}
        {tab === 'font' && <FontTab {...props} />}
        {tab === 'border' && (
          <BorderTab
            selection={base}
            draft={borders}
            onDraft={(edges) => setBorders((current) => ({ ...current, ...edges }))}
          />
        )}
        {tab === 'fill' && <FillTab {...props} />}
        {tab === 'protection' && <ProtectionTab {...props} />}
      </div>
      {badFormat && (
        <Dialog
          title="Sheets"
          width={380}
          buttons={
            <DialogButton primary onClick={() => setBadFormat(false)}>
              OK
            </DialogButton>
          }
          onOk={() => setBadFormat(false)}
          onCancel={() => setBadFormat(false)}
        >
          <p>
            Sheets cannot use the number format you typed. Try using one of the built-in number
            formats.
          </p>
        </Dialog>
      )}
    </Dialog>
  );
}
