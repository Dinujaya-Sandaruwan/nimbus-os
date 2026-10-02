import { describe, expect, it } from 'vitest';

import { checkExtensions, inSchemaOrder, WORKSHEET_ORDER } from './extension';

describe('checkExtensions', () => {
  it('accepts extensions owning different elements', () => {
    expect(() => {
      checkExtensions([
        { name: 'links', worksheet: { hyperlinks: {} } },
        { name: 'print', worksheet: { pageSetup: {} }, worksheetExt: { '{A}': {} } },
      ]);
    }).not.toThrow();
  });

  it('refuses elements the core writes, and one element owned twice', () => {
    expect(() => {
      checkExtensions([{ name: 'bad', worksheet: { sheetData: {} } as never }]);
    }).toThrow(/bad can't own <sheetData>/);
    expect(() => {
      checkExtensions([
        { name: 'one', worksheetExt: { '{ABC}': {} } },
        { name: 'two', worksheetExt: { '{abc}': {} } },
      ]);
    }).toThrow(/one and two both own/);
  });
});

describe('inSchemaOrder', () => {
  it('orders markup by the schema and refuses unknown elements', () => {
    const parts = new Map([
      ['pageSetup', '<pageSetup/>'],
      ['sheetData', '<sheetData/>'],
    ]);
    expect(inSchemaOrder(WORKSHEET_ORDER, parts).filter(Boolean)).toEqual([
      '<sheetData/>',
      '<pageSetup/>',
    ]);
    expect(() => inSchemaOrder(WORKSHEET_ORDER, new Map([['nonsense', '<x/>']]))).toThrow(
      /<nonsense> has no place/,
    );
  });
});
