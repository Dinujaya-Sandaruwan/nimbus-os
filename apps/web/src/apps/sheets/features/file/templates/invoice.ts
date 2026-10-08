import type { Workbook } from '../../../shared/model/workbook';

import {
  BOLD,
  CENTER,
  DATE,
  HEADING,
  MONEY,
  PERCENT,
  RIGHT,
  TemplateBook,
  TITLE,
  TOTAL,
} from './build';

const LINES: [string, number, number][] = [
  ['Design consultation', 4, 85],
  ['Logo and brand guide', 1, 950],
  ['Printed business cards (box of 500)', 2, 48.5],
];
const ROWS = 10;

/** A one-page invoice: who it's from and to, its lines, and the total with tax. */
export function invoice(): Workbook {
  const book = new TemplateBook('Invoice').gridlines(false).widths('A', 2, 40, 10, 14, 16);
  book.set('B2', 'INVOICE', TITLE).height(2, 32);
  book
    .set('B4', 'Your Company Name', BOLD)
    .set('B5', '123 Main Street')
    .set('B6', 'City, ST 12345');
  book.set('B7', 'Phone (555) 555-0100');
  book.set('D4', 'Invoice #', RIGHT).set('E4', 1001, CENTER);
  book.set('D5', 'Date', RIGHT).set('E5', '=TODAY()', DATE, CENTER);
  book.set('D6', 'Due', RIGHT).set('E6', '=E5+30', DATE, CENTER);

  book.set('B9', 'Bill to', BOLD).set('B10', 'Client Name').set('B11', 'Client Company');
  book.set('B12', 'Client Address');

  book.set('B14', 'Description', HEADING).set('C14', 'Qty', HEADING, CENTER);
  book.set('D14', 'Unit price', HEADING, RIGHT).set('E14', 'Amount', HEADING, RIGHT);
  for (let i = 0; i < ROWS; i++) {
    const r = String(15 + i);
    const line = LINES[i];
    const rule = { borderBottom: { style: 'thin' as const, color: { theme: 0, tint: -0.15 } } };
    book.set(`B${r}`, line?.[0] ?? null, rule);
    book.set(`C${r}`, line?.[1] ?? null, rule, CENTER);
    book.set(`D${r}`, line?.[2] ?? null, rule, MONEY);
    book.set(`E${r}`, `=IF(C${r}="","",C${r}*D${r})`, rule, MONEY);
  }
  const last = String(14 + ROWS);
  const sub = 16 + ROWS;
  book
    .set(`D${String(sub)}`, 'Subtotal', RIGHT)
    .set(`E${String(sub)}`, `=SUM(E15:E${last})`, MONEY);
  book.set(`D${String(sub + 1)}`, 'Tax rate', RIGHT).set(`E${String(sub + 1)}`, 0.08, PERCENT);
  book.set(`D${String(sub + 2)}`, 'Tax', RIGHT);
  book.set(`E${String(sub + 2)}`, `=ROUND(E${String(sub)}*E${String(sub + 1)},2)`, MONEY);
  book.set(`D${String(sub + 3)}`, 'Total', TOTAL, RIGHT);
  book.set(`E${String(sub + 3)}`, `=E${String(sub)}+E${String(sub + 2)}`, TOTAL, MONEY);
  book.set(`B${String(sub + 5)}`, 'Thank you for your business!', { italic: true });
  return book.done();
}
