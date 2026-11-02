import { describe, expect, it } from 'vitest';

import { putCell } from '../../shared/model/cells';
import { createWorkbook } from '../../shared/model/workbook';

import { FLASH_FILL_MESSAGE, flashFill } from './flashFill';
import { changeCase, runProgram } from './flashParts';
import { learnProgram } from './flashSynth';

/** What a program learnt from `examples` makes of `rows`. */
function fill(
  examples: [source: string | string[], target: string][],
  rows: (string | string[])[],
): (string | undefined)[] {
  const asRow = (source: string | string[]) => (typeof source === 'string' ? [source] : source);
  const program = learnProgram(
    examples.map(([source, target]) => ({ row: asRow(source), target })),
  );
  if (!program) throw new Error('No program');
  return rows.map((row) => runProgram(program, asRow(row)));
}

describe('learnProgram on names', () => {
  it('takes the first name', () => {
    expect(fill([['John Smith', 'John']], ['Mary Jones', 'Ann Lee'])).toEqual(['Mary', 'Ann']);
  });

  it('takes the last name, from the end when there is a middle one', () => {
    expect(fill([['John Smith', 'Smith']], ['Mary Ann Jones', 'Bo Li'])).toEqual(['Jones', 'Li']);
  });

  it('swaps first and last around a comma', () => {
    expect(fill([['John Smith', 'Smith, John']], ['Mary Jones'])).toEqual(['Jones, Mary']);
  });

  it('makes initials', () => {
    expect(fill([['John Smith', 'JS']], ['Mary Jones'])).toEqual(['MJ']);
    expect(fill([['john smith', 'J.S.']], ['mary jones'])).toEqual(['M.J.']);
  });

  it('makes a first initial and last name', () => {
    expect(fill([['John Smith', 'J. Smith']], ['Mary Jones'])).toEqual(['M. Jones']);
  });

  it('changes case', () => {
    expect(fill([['john smith', 'John Smith']], ['MARY JONES'])).toEqual(['Mary Jones']);
    expect(fill([['John Smith', 'JOHN SMITH']], ['Mary Jones'])).toEqual(['MARY JONES']);
    expect(fill([['John Smith', 'john']], ['Mary Jones'])).toEqual(['mary']);
  });

  it('joins first and last names from two columns', () => {
    expect(fill([[['John', 'Smith'], 'John Smith']], [['Mary', 'Jones']])).toEqual(['Mary Jones']);
    expect(fill([[['John', 'Smith'], 'Smith, J']], [['Mary', 'Jones']])).toEqual(['Jones, M']);
  });

  it('builds an email address', () => {
    expect(fill([[['John', 'Smith'], 'john.smith@contoso.com']], [['Mary', 'Jones']])).toEqual([
      'mary.jones@contoso.com',
    ]);
  });
});

describe('learnProgram on other data', () => {
  it('reads names from email addresses', () => {
    expect(fill([['john.smith@contoso.com', 'John Smith']], ['mary.jones@fabrikam.com'])).toEqual([
      'Mary Jones',
    ]);
    expect(fill([['john.smith@contoso.com', 'contoso.com']], ['mary@fabrikam.org'])).toEqual([
      'fabrikam.org',
    ]);
  });

  it('formats phone numbers', () => {
    expect(fill([['5551234567', '(555) 123-4567']], ['4255550100'])).toEqual(['(425) 555-0100']);
    expect(fill([['555.123.4567', '555-123-4567']], ['425.555.0100'])).toEqual(['425-555-0100']);
  });

  it('reorders dates', () => {
    expect(fill([['2024-03-14', '14/03/2024']], ['1999-12-31'])).toEqual(['31/12/1999']);
    expect(fill([['3/14/2024', '2024']], ['12/31/1999'])).toEqual(['1999']);
  });

  it('takes the digits out of mixed text', () => {
    expect(fill([['Order #4521 shipped', '4521']], ['Order #77 lost'])).toEqual(['77']);
  });

  it('takes the text between brackets', () => {
    expect(fill([['Widget (WX-12)', 'WX-12']], ['Gadget (GZ-7)'])).toEqual(['GZ-7']);
  });

  it('takes a city from an address', () => {
    expect(fill([['12 High St, Leeds, LS1 4AB', 'Leeds']], ['9 Low Rd, York, YO1 2CD'])).toEqual([
      'York',
    ]);
  });

  it('uses a second example to settle what the first left open', () => {
    // From one example alone, the first word and the first four characters both fit.
    expect(
      fill(
        [
          ['Anna Smith', 'Anna'],
          ['Bob Jones', 'Bob'],
        ],
        ['Christopher Lee'],
      ),
    ).toEqual(['Christopher']);
  });

  it('takes codes and zip codes from longer text', () => {
    expect(fill([['SKU-1234-XL', 'XL']], ['SKU-88-S'])).toEqual(['S']);
    expect(fill([['Product: Apple', 'Apple']], ['Product: Pear'])).toEqual(['Pear']);
    expect(
      fill(
        [['123 Main Street, Springfield, IL 62704', '62704']],
        ['9 Elm Rd, Shelbyville, IL 62565'],
      ),
    ).toEqual(['62565']);
    expect(fill([['$1,234.00', '1234']], ['$5,678.00'])).toEqual(['5678']);
  });

  it('adds constant text', () => {
    expect(fill([['42', 'ID-42']], ['7'])).toEqual(['ID-7']);
  });

  it('leaves rows it cannot make', () => {
    expect(fill([['John Smith', 'Smith']], ['Cher'])).toEqual(['Cher']);
    expect(fill([['Item 12', '12']], ['Item none'])).toEqual([undefined]);
  });

  it('finds no program for examples that disagree', () => {
    expect(
      learnProgram([
        { row: ['John Smith'], target: 'John' },
        { row: ['Mary Jones'], target: 'Pat' },
      ]),
    ).toBeUndefined();
  });

  it('casts PROPER as Excel does', () => {
    expect(changeCase("o'neil-SMITH 2nd", 'proper')).toBe("O'Neil-Smith 2Nd");
  });
});

function sheetOf(rows: (string | null)[][]) {
  const workbook = createWorkbook();
  const sheet = workbook.sheets[0];
  if (!sheet) throw new Error('No sheet');
  rows.forEach((values, row) =>
    values.forEach((value, col) => {
      if (value !== null) putCell(sheet, row, col, { value });
    }),
  );
  return { workbook, sheet };
}

describe('flashFill', () => {
  it('fills the empty cells below the example, skipping the heading', () => {
    const { workbook, sheet } = sheetOf([
      ['Full Name', 'First'],
      ['John Smith', 'John'],
      ['Mary Jones', null],
      ['Ann Lee', null],
    ]);
    const result = flashFill(workbook, sheet, { row: 2, col: 1 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.writes).toEqual([
      { row: 2, col: 1, input: 'Mary' },
      { row: 3, col: 1, input: 'Ann' },
    ]);
    expect(result.message).toBe('Flash Fill Changed Cells: 2');
  });

  it('skips rows with no source data', () => {
    const { workbook, sheet } = sheetOf([
      ['John Smith', 'Smith', 'x'],
      [null, null, 'y'],
      ['Mary Jones', null, 'z'],
    ]);
    const result = flashFill(workbook, sheet, { row: 0, col: 1 });
    expect(result.ok && result.writes).toEqual([{ row: 2, col: 1, input: 'Jones' }]);
  });

  it("says Excel's message when there's no pattern or nothing to fill", () => {
    const none = sheetOf([
      ['John Smith', 'Pat'],
      ['Mary Jones', 'Kim'],
      ['Ann Lee', null],
    ]);
    expect(flashFill(none.workbook, none.sheet, { row: 2, col: 1 })).toEqual({
      ok: false,
      message: FLASH_FILL_MESSAGE,
    });
    const alone = sheetOf([['John'], ['Mary']]);
    expect(flashFill(alone.workbook, alone.sheet, { row: 0, col: 0 }).ok).toBe(false);
  });
});
