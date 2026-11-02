import { describe, expect, it } from 'vitest';

import { createWorkbook } from '../../shared/model/workbook';
import { DEFAULT_PERMISSIONS } from '../../shared/model/protection';

import {
  BAD_CHANGING_CELLS,
  changingCellsText,
  createdComment,
  modifiedComment,
  readChangingCells,
  scenarioFixed,
  scenarioHidden,
  scenarioText,
  TOO_MANY_CELLS,
} from './scenarios';

describe('readChangingCells', () => {
  it('lists each cell once, in order', () => {
    expect(readChangingCells('$B$1,A2:A3,B1')).toEqual([
      { row: 0, col: 1 },
      { row: 1, col: 0 },
      { row: 2, col: 0 },
    ]);
    expect(
      changingCellsText([
        { row: 0, col: 1 },
        { row: 1, col: 0 },
      ]),
    ).toBe('$B$1,$A$2');
  });

  it('refuses what isn’t a reference, or more than 32 cells', () => {
    expect(readChangingCells('nope!')).toBe(BAD_CHANGING_CELLS);
    expect(readChangingCells('A1:A33')).toBe(TOO_MANY_CELLS);
    expect(readChangingCells('A:A')).toBe(TOO_MANY_CELLS);
    expect(readChangingCells('A1:A20,B1:B20')).toBe(TOO_MANY_CELLS);
  });
});

describe('scenario text and comments', () => {
  it('keeps values as the text that gives them back', () => {
    expect(scenarioText(12.5)).toBe('12.5');
    expect(scenarioText(true)).toBe('TRUE');
    expect(scenarioText(null)).toBe('');
  });

  it('says who made or changed a scenario, and when', () => {
    const date = new Date(2026, 9, 8);
    expect(createdComment('Ada', date)).toBe('Created by Ada on 10/8/2026');
    expect(modifiedComment('Created by Ada on 10/8/2026', 'Grace', date)).toBe(
      'Created by Ada on 10/8/2026\nModified by Grace on 10/8/2026',
    );
  });
});

describe('scenario protection', () => {
  it('hides and fixes scenarios only while the sheet is protected without Edit scenarios', () => {
    const sheet = createWorkbook().sheets[0]!;
    const scenario = { name: 'Best', cells: [], locked: true, hidden: true };
    expect(scenarioHidden(sheet, scenario)).toBe(false);
    sheet.protection = { allow: { ...DEFAULT_PERMISSIONS } };
    expect(scenarioHidden(sheet, scenario)).toBe(true);
    expect(scenarioFixed(sheet, scenario)).toBe(true);
    sheet.protection = { allow: { ...DEFAULT_PERMISSIONS, scenarios: true } };
    expect(scenarioFixed(sheet, scenario)).toBe(false);
  });
});
