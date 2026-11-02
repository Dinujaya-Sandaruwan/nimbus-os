import { describe, expect, it } from 'vitest';

import { parseLocationText, parseSourceText } from './sourceText';

describe('parseSourceText', () => {
  it('reads tables by name, in any case and with [#All]', () => {
    expect(parseSourceText('sales', 'Sheet1', ['Sales'])).toEqual({ type: 'table', name: 'Sales' });
    expect(parseSourceText('Sales[#All]', 'Sheet1', ['Sales'])).toEqual({
      type: 'table',
      name: 'Sales',
    });
  });

  it('reads ranges, on the sheet named or the active one', () => {
    expect(parseSourceText("'My Data'!$A$1:$D$20", 'Sheet1', [])).toEqual({
      type: 'range',
      sheet: 'My Data',
      range: { top: 0, left: 0, bottom: 19, right: 3 },
    });
    expect(parseSourceText('B2:C9', 'Sheet1', [])).toEqual({
      type: 'range',
      sheet: 'Sheet1',
      range: { top: 1, left: 1, bottom: 8, right: 2 },
    });
  });

  it('turns down text that is neither', () => {
    expect(parseSourceText('', 'Sheet1', [])).toBeUndefined();
    expect(parseSourceText('Nope', 'Sheet1', ['Sales'])).toBeUndefined();
    expect(parseSourceText('Sheet1:Sheet2!A1:B2', 'Sheet1', [])).toBeUndefined();
  });
});

describe('parseLocationText', () => {
  it('takes the top-left cell of the reference', () => {
    expect(parseLocationText('Sheet2!$C$4:$F$9', 'Sheet1')).toEqual({
      sheet: 'Sheet2',
      row: 3,
      col: 2,
    });
    expect(parseLocationText('A1', 'Sheet1')).toEqual({ sheet: 'Sheet1', row: 0, col: 0 });
    expect(parseLocationText('?', 'Sheet1')).toBeUndefined();
  });
});
