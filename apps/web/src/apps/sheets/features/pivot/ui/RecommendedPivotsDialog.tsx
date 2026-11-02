import { useMemo, useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import fields from '@/components/office/Dialog.module.css';

import type { DateSystem } from '../../../shared/format/dates';
import { formatValue } from '../../../shared/format/numberFormat';
import type { PivotCache, PivotTable } from '../../../shared/model/pivot';
import { BusyButton } from '../../../shared/ui/BusyButton';
import { useBusy } from '../../../shared/ui/useBusy';
import { computePivot } from '../compute';
import { applyRecommendation, recommendPivots } from '../definition';
import styles from './RecommendedPivotsDialog.module.css';

/** A suggestion's table as it would read, cell by cell, for the preview. */
function Preview({
  cache,
  table,
  dateSystem,
}: {
  cache: PivotCache;
  table: PivotTable;
  dateSystem: DateSystem;
}) {
  const render = computePivot(cache, table, { dateSystem });
  const { top, left, bottom, right } = render.range;
  const rows = Array.from({ length: Math.min(bottom - top + 1, 40) }, (_, r) =>
    Array.from({ length: right - left + 1 }, (_, c) =>
      render.cells.find((cell) => cell.row === top + r && cell.col === left + c),
    ),
  );
  return (
    <table aria-label="Preview">
      <tbody>
        {rows.map((line, r) => (
          <tr key={r}>
            {line.map((cell, c) => {
              const shown = cell
                ? formatValue(cell.value, cell.numFmt ?? 'General', { dateSystem })
                : undefined;
              const kinds = [
                r < render.headerRows ? styles.header : '',
                cell?.total === 'grand' ? styles.grand : '',
                shown?.align === 'right' ? styles.number : '',
              ];
              return (
                <td key={c} className={kinds.filter(Boolean).join(' ')}>
                  {shown?.text}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Insert > Recommended PivotTables: suggestions read from the source's
 * fields, each previewed as it would lay out. `onOk` gets `table` with the
 * chosen suggestion's fields in place.
 */
export function RecommendedPivotsDialog({
  cache,
  table,
  dateSystem = 1900,
  onOk,
  onBlank,
  onCancel,
}: {
  cache: PivotCache;
  /** The empty table a choice is laid on: its name, location and options. */
  table: PivotTable;
  dateSystem?: DateSystem;
  onOk: (table: PivotTable) => unknown;
  /** Blank PivotTable: Excel's button for starting from no fields. */
  onBlank?: () => unknown;
  onCancel: () => void;
}) {
  const recommendations = useMemo(() => recommendPivots(cache), [cache]);
  const [chosen, setChosen] = useState(0);
  const [busy, run] = useBusy();
  const [blank, setBlank] = useState(false);
  const rec = recommendations[chosen];
  const made = rec ? applyRecommendation(table, rec) : undefined;

  const ok = () => {
    if (made) run(() => onOk(made));
  };

  return (
    <Dialog
      title="Recommended PivotTables"
      onOk={ok}
      onCancel={onCancel}
      width={640}
      buttons={
        <>
          {onBlank && (
            <span className={fields.left}>
              <BusyButton
                busy={busy && blank}
                disabled={busy}
                onClick={() => {
                  setBlank(true);
                  run(onBlank);
                }}
              >
                Blank PivotTable
              </BusyButton>
            </span>
          )}
          <BusyButton primary busy={busy && !blank} disabled={!made || blank} onClick={ok}>
            OK
          </BusyButton>
          <DialogButton onClick={onCancel}>Cancel</DialogButton>
        </>
      }
    >
      {made ? (
        <div className={styles.body}>
          <div className={styles.list} role="listbox" aria-label="Recommendations">
            {recommendations.map((r, i) => (
              <button
                key={r.title}
                type="button"
                role="option"
                aria-selected={i === chosen}
                onClick={() => setChosen(i)}
                onDoubleClick={() => run(() => onOk(applyRecommendation(table, r)))}
              >
                {r.title}
              </button>
            ))}
          </div>
          <div className={styles.preview}>
            <Preview cache={cache} table={made} dateSystem={dateSystem} />
          </div>
        </div>
      ) : (
        <p className={fields.note} role="alert">
          We couldn&apos;t find any recommended PivotTables for this data.
        </p>
      )}
    </Dialog>
  );
}
