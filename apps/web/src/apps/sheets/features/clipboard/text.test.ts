import { describe, expect, it } from 'vitest';

import { activeSheetOf, createSheetsStore } from '../../shared/store/store';

import { copyRange } from './snapshot';
import {
  clipIdOf,
  htmlSnapshot,
  parseTabText,
  snapshotHtml,
  snapshotText,
  textSnapshot,
} from './text';

function copied() {
  const store = createSheetsStore();
  const sheet = () => activeSheetOf(store.getState());
  const type = (row: number, col: number, text: string) =>
    store.getState().transact('Typing', (tx) => tx.enter(sheet().id, row, col, text));
  type(0, 0, 'Name');
  type(0, 1, '12%');
  type(1, 0, 'Two\nlines');
  type(1, 1, '=2+3');
  store
    .getState()
    .transact('Bold', (tx) =>
      tx.patchStyle(sheet().id, [{ top: 0, left: 0, bottom: 0, right: 0 }], { bold: true }),
    );
  return copyRange(store.getState().engine.workbook, sheet(), {
    top: 0,
    left: 0,
    bottom: 1,
    right: 1,
  });
}

describe('clipboard text', () => {
  it('writes cells as they show, tab separated with CRLF', () => {
    expect(snapshotText(copied())).toBe('Name\t12%\r\n"Two\nlines"\t5\r\n');
  });

  it('writes an HTML table Sheets knows again', () => {
    const html = snapshotHtml(copied(), 'abc');
    expect(clipIdOf(html)).toBe('abc');
    expect(html).toContain('font-weight:700');
    expect(html).toContain('Two<br>lines');
  });

  it('reads quoted fields and a last line break', () => {
    expect(parseTabText('a\tb\r\n"x\ny"\t"say ""hi"""\r\n')).toEqual([
      ['a', 'b'],
      ['x\ny', 'say "hi"'],
    ]);
    expect(textSnapshot('1\t\t3')).toMatchObject({ rows: 1, cols: 3 });
    expect(textSnapshot('')).toBeNull();
  });

  it('reads another app’s table with its spans and formatting', () => {
    const snapshot = htmlSnapshot(
      '<style>.h{font-weight:bold}</style><table><tr><td class="h" colspan="2">Head</td></tr>' +
        '<tr><td style="color:#ff0000;text-align:right">1</td><td>2</td></tr></table>',
    );
    expect(snapshot).toMatchObject({
      rows: 2,
      cols: 2,
      merges: [{ top: 0, left: 0, bottom: 0, right: 1 }],
    });
    const head = snapshot?.cells.get(0)?.get(0);
    expect(head?.text).toBe('Head');
    expect(snapshot?.styles[head?.style ?? 0]?.bold).toBe(true);
    const one = snapshot?.cells.get(1)?.get(0);
    expect(snapshot?.styles[one?.style ?? 0]).toMatchObject({
      fontColor: '#FF0000',
      hAlign: 'right',
    });
    expect(htmlSnapshot('<p>no table</p>')).toBeNull();
  });
});
