import { describe, expect, it } from 'vitest';

import { MAX_ROWS } from './address';
import { putCell } from './cells';
import {
  cellLock,
  DEFAULT_PERMISSIONS,
  formulaHidden,
  lockIn,
  openRange,
  sheetForbids,
  structureLocked,
  type ProtectedRange,
} from './protection';
import { createSheet } from './sheet';
import { createStyleTable, patchStyle } from './styles';
import { createWorkbook } from './workbook';

function protectedSheet() {
  const styles = createStyleTable();
  const sheet = createSheet(1, 'Sheet1');
  sheet.protection = { allow: { ...DEFAULT_PERMISSIONS } };
  const unlocked = patchStyle(styles, 0, { locked: false });
  return { styles, sheet, unlocked };
}

describe('sheet protection', () => {
  it('lets every cell change on a sheet that is not protected', () => {
    const { styles, sheet } = protectedSheet();
    delete sheet.protection;
    expect(cellLock(sheet, styles, 0, 0)).toBeNull();
    expect(lockIn(sheet, styles, [{ top: 0, left: 0, bottom: 9, right: 9 }])).toBeNull();
  });

  it('locks cells by default and frees those formatted unlocked', () => {
    const { styles, sheet, unlocked } = protectedSheet();
    putCell(sheet, 1, 1, { value: 5, style: unlocked });
    expect(cellLock(sheet, styles, 0, 0)).toEqual({ kind: 'locked' });
    expect(cellLock(sheet, styles, 1, 1)).toBeNull();
    expect(lockIn(sheet, styles, [{ top: 1, left: 1, bottom: 1, right: 1 }])).toBeNull();
    expect(lockIn(sheet, styles, [{ top: 1, left: 1, bottom: 1, right: 2 }])).toEqual({
      kind: 'locked',
    });
  });

  it('reads whole columns by their column style and stored cells', () => {
    const { styles, sheet, unlocked } = protectedSheet();
    const column = { top: 0, left: 2, bottom: MAX_ROWS - 1, right: 2 };
    expect(lockIn(sheet, styles, [column])).toEqual({ kind: 'locked' });
    sheet.colStyles.set(2, unlocked);
    expect(lockIn(sheet, styles, [column])).toBeNull();
    putCell(sheet, 500, 2, { value: 1, style: 0 });
    expect(lockIn(sheet, styles, [column])).toEqual({ kind: 'locked' });
  });

  it('lets Allow Edit Ranges change, after their password when they have one', () => {
    const { styles, sheet } = protectedSheet();
    const open: ProtectedRange = {
      name: 'Open',
      ranges: [{ top: 0, left: 0, bottom: 1, right: 1 }],
    };
    const guarded: ProtectedRange = {
      name: 'Guarded',
      ranges: [{ top: 5, left: 0, bottom: 5, right: 0 }],
      password: { legacy: 'CBEB' },
    };
    sheet.protectedRanges = [open, guarded];
    expect(cellLock(sheet, styles, 1, 1)).toBeNull();
    expect(cellLock(sheet, styles, 5, 0)).toEqual({ kind: 'range', range: guarded });
    openRange(guarded);
    expect(cellLock(sheet, styles, 5, 0)).toBeNull();
  });

  it('keeps hidden formulas out of sight only while the sheet is protected', () => {
    const { styles, sheet } = protectedSheet();
    putCell(sheet, 0, 0, {
      value: 2,
      formula: '1+1',
      style: patchStyle(styles, 0, { hidden: true }),
    });
    expect(formulaHidden(sheet, styles, 0, 0)).toBe(true);
    delete sheet.protection;
    expect(formulaHidden(sheet, styles, 0, 0)).toBe(false);
  });

  it('forbids what the protection does not allow', () => {
    const { sheet } = protectedSheet();
    expect(sheetForbids(sheet, 'formatCells')).toBe(true);
    expect(sheetForbids(sheet, 'selectLockedCells')).toBe(false);
    delete sheet.protection;
    expect(sheetForbids(sheet, 'formatCells')).toBe(false);
  });

  it('knows when the workbook structure is locked', () => {
    const book = createWorkbook();
    expect(structureLocked(book)).toBe(false);
    book.protection = { structure: true, windows: false };
    expect(structureLocked(book)).toBe(true);
  });
});
