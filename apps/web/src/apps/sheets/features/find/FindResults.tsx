import { cellName } from '../../shared/model/address';
import { getCell } from '../../shared/model/cells';
import { sheetById, type Workbook } from '../../shared/model/workbook';
import { editText } from '../../shared/store/editing';

import styles from './FindReplaceDialog.module.css';
import { searchedText, type Found } from './search';

/** One row of Find All's list: where a match is, what it shows and its formula. */
function rowOf(workbook: Workbook, found: Found) {
  const sheet = sheetById(workbook, found.sheetId);
  const cell = sheet && getCell(sheet, found.row, found.col);
  return {
    sheet: sheet?.name ?? '',
    cell: cellName(found.row, found.col).replace(/^([A-Z]+)(\d+)$/, '$$$1$$$2'),
    value: (sheet && searchedText(workbook, sheet, found.row, found.col, 'values')) ?? '',
    formula:
      sheet && cell?.formula !== undefined
        ? editText(sheet, workbook.styles, found.row, found.col, workbook.date1904)
        : '',
  };
}

/**
 * Find All's list under Find and Replace: every match, with its sheet,
 * cell, value and formula; clicking one goes to it.
 */
export function FindResults({
  workbook,
  found,
  current,
  onPick,
}: {
  workbook: Workbook;
  found: readonly Found[];
  current: number;
  onPick: (index: number) => void;
}) {
  return (
    <div className={styles.results}>
      <div className={styles.list} role="listbox" aria-label="Cells found">
        <div className={styles.head} aria-hidden>
          <span>Sheet</span>
          <span>Cell</span>
          <span>Value</span>
          <span>Formula</span>
        </div>
        {found.map((match, index) => {
          const row = rowOf(workbook, match);
          return (
            <div
              key={`${String(match.sheetId)}:${row.cell}`}
              className={styles.item}
              role="option"
              aria-selected={index === current}
              tabIndex={-1}
              onClick={() => onPick(index)}
            >
              <span>{row.sheet}</span>
              <span>{row.cell}</span>
              <span>{row.value}</span>
              <span>{row.formula}</span>
            </div>
          );
        })}
      </div>
      <div role="status" className={styles.count}>
        {found.length} cell(s) found
      </div>
    </div>
  );
}
