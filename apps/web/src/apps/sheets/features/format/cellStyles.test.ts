import { describe, expect, it } from 'vitest';

import { getStyle } from '../../shared/model/styles';
import { styleIdAt } from '../../shared/model/styleAt';
import { activeSheetOf, createSheetsStore } from '../../shared/store/store';

import { formatCells } from './cellFormat';
import { CELL_STYLE_GROUPS } from './cellStyles';

const style = (name: string) => {
  const found = CELL_STYLE_GROUPS.flatMap((group) => group.styles).find(
    (each) => each.name === name,
  );
  if (!found) throw new Error(name);
  return found.patch;
};

describe('cell styles', () => {
  it('replaces one style with another rather than layering them', () => {
    const store = createSheetsStore();
    formatCells(store, 'Cell Styles', style('Check Cell'));
    formatCells(store, 'Cell Styles', style('Good'));
    const state = store.getState();
    const look = getStyle(state.engine.workbook.styles, styleIdAt(activeSheetOf(state), 0, 0));
    expect(look.bold).toBe(false);
    expect(look.borderTop).toBeNull();
    expect(look.fill?.color).toBe('#C6EFCE');
  });

  it('leaves everything but the number format for a number style', () => {
    const store = createSheetsStore();
    formatCells(store, 'Bold', { bold: true });
    formatCells(store, 'Cell Styles', style('Percent'));
    const state = store.getState();
    const look = getStyle(state.engine.workbook.styles, styleIdAt(activeSheetOf(state), 0, 0));
    expect(look.bold).toBe(true);
    expect(look.numFmt).toBe('0%');
  });

  it('gives every style a different name', () => {
    const names = CELL_STYLE_GROUPS.flatMap((group) => group.styles.map((each) => each.name));
    expect(new Set(names).size).toBe(names.length);
  });
});
