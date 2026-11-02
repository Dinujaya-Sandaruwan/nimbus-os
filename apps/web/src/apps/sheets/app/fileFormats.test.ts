import { describe, expect, it } from 'vitest';

import { putCell } from '../shared/model/cells';
import { createWorkbook } from '../shared/model/workbook';

import { FILE_FORMATS, XLSX_EXTENSIONS } from './fileFormats';

describe('FILE_FORMATS', () => {
  it('gives every element to one extension', () => {
    const claimed = XLSX_EXTENSIONS.flatMap((extension) => [
      ...Object.keys(extension.worksheet ?? {}).map((name) => `worksheet ${name}`),
      ...Object.keys(extension.workbook ?? {}).map((name) => `workbook ${name}`),
      ...Object.keys(extension.worksheetExt ?? {}).map((uri) => `ext ${uri}`),
    ]);
    expect(new Set(claimed).size).toBe(claimed.length);
  });

  it('keeps what the features hold through a save and open', async () => {
    const workbook = createWorkbook();
    const sheet = workbook.sheets[0];
    if (!sheet) throw new Error('no sheet');
    putCell(sheet, 0, 0, { value: 'Fruit' });
    putCell(sheet, 1, 0, { value: 'Apple' });
    sheet.autoFilter = { range: { top: 0, left: 0, bottom: 1, right: 0 }, columns: [] };
    sheet.validations = [
      {
        ranges: [{ top: 1, left: 1, bottom: 1, right: 1 }],
        type: 'whole',
        operator: 'between',
        formula1: '1',
        formula2: '9',
        allowBlank: true,
        inCellDropdown: true,
        showInputMessage: false,
        showErrorMessage: true,
        errorStyle: 'stop',
      },
    ];
    sheet.notes = [{ row: 1, col: 0, author: 'Ada', text: 'Ripe', visible: true }];
    sheet.comments = [
      {
        row: 0,
        col: 1,
        posts: [
          { id: '{A}', author: 'Ada', text: 'Price?', date: '2026-10-01T09:00:00.000Z' },
          { id: '{B}', author: 'Bo', text: 'Fixed', date: '2026-10-01T10:00:00.000Z' },
        ],
      },
    ];
    const opened = (await FILE_FORMATS.readXlsx(FILE_FORMATS.writeXlsx(workbook))).workbook
      .sheets[0];
    expect(opened?.autoFilter?.range).toEqual({ top: 0, left: 0, bottom: 1, right: 0 });
    expect(opened?.validations?.[0]).toMatchObject({ type: 'whole', formula1: '1', formula2: '9' });
    expect(opened?.notes).toEqual(sheet.notes);
    expect(opened?.comments).toEqual(sheet.comments);
  });
});
