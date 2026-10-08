import { describe, expect, it } from 'vitest';

import { parseSqref } from '../../shared/model/rangeList';
import { createSheetsStore } from '../../shared/store/store';

import { cfDecorator } from './cfDecorator';

function setup() {
  const store = createSheetsStore();
  const sheet = store.getState().engine.workbook.sheets[0];
  if (!sheet) throw new Error('no sheet');
  store.getState().transact('Typing', (tx) => {
    tx.enter(sheet.id, 0, 0, '3');
    tx.enter(sheet.id, 1, 0, '7');
  });
  sheet.conditionalFormats = [
    {
      type: 'cellIs',
      operator: 'lessThan',
      formula1: '5',
      ranges: parseSqref('A1:A2'),
      stopIfTrue: false,
      format: { fontColor: '#9C0006', fill: { pattern: 'solid', color: '#FFC7CE' }, bold: true },
    },
  ];
  const decorator = cfDecorator(store);
  const look = (row: number) =>
    decorator.look({ sheet, row, col: 0, cell: undefined, style: {} as never });
  return { store, sheet, decorator, look };
}

describe('cfDecorator', () => {
  it('draws the formats of the rules a cell meets', () => {
    const { look } = setup();
    expect(look(0)).toEqual({ fill: '#FFC7CE', color: '#9C0006', bold: true });
    expect(look(1)).toBeNull();
  });

  it('works the rules out again after the workbook changes', () => {
    const { store, sheet, look } = setup();
    expect(look(1)).toBeNull();
    store.getState().transact('Typing', (tx) => {
      tx.enter(sheet.id, 1, 0, '2');
    });
    expect(look(1)).not.toBeNull();
  });

  it('redraws only rows under a rule on every change', () => {
    const { sheet, decorator } = setup();
    expect(decorator.volatile?.(sheet, 1)).toBe(true);
    expect(decorator.volatile?.(sheet, 5)).toBe(false);
  });
});
