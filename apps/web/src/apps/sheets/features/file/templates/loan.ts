import type { Workbook } from '../../../shared/model/workbook';

import {
  BAND,
  BOLD,
  CENTER,
  DATE,
  HEADING,
  MONEY,
  PERCENT,
  TemplateBook,
  TITLE,
  TOTAL,
} from './build';

/** Rows for every payment of a 30-year monthly loan; later rows stay blank for shorter ones. */
const ROWS = 360;

/** A loan's payment and its schedule: each payment split into interest and principal. */
export function loanAmortization(today = new Date()): Workbook {
  const book = new TemplateBook('Loan Amortization').gridlines(false);
  book.widths('A', 2, 8, 14, 14, 14, 14, 14, 16);
  book.set('B2', 'Loan Amortization Schedule', TITLE).height(2, 32);

  const inputs: [string, string | number, ...object[]][] = [
    ['Loan amount', 25000, MONEY],
    ['Annual interest rate', 0.055, PERCENT],
    ['Loan period in years', 5],
    ['Payments per year', 12],
    [
      'Start date of loan',
      `=DATE(${String(today.getFullYear())},${String(today.getMonth() + 2)},1)`,
      DATE,
    ],
  ];
  inputs.forEach(([label, value, ...looks], i) => {
    const r = String(4 + i);
    book.set(`B${r}`, label).merge(`B${r}:C${r}`);
    book.set(`D${r}`, value, BAND, ...looks);
  });
  book.set('F4', 'Scheduled payment').set('H4', '=IFERROR(-PMT(D5/D7,D6*D7,D4),0)', BOLD, MONEY);
  book.set('F5', 'Number of payments').set('H5', '=D6*D7', BOLD, CENTER);
  book.set('F6', 'Total interest').set('H6', `=SUM(F12:F${String(11 + ROWS)})`, BOLD, MONEY);
  book.set('F7', 'Total cost of loan').set('H7', '=D4+H6', TOTAL, MONEY);

  const heads = [
    'No.',
    'Payment date',
    'Beginning balance',
    'Payment',
    'Interest',
    'Principal',
    'Ending balance',
  ];
  heads.forEach((head, i) =>
    book.set(`${String.fromCharCode(66 + i)}11`, head, HEADING, { wrap: true, hAlign: 'center' }),
  );
  book.height(11, 30);
  for (let i = 0; i < ROWS; i++) {
    const r = 12 + i;
    const at = String(r);
    const shown = `IF(B${at}="",""`;
    book.set(`B${at}`, `=IF(${String(i + 1)}<=$H$5,${String(i + 1)},"")`, CENTER);
    book.set(`C${at}`, `=${shown},EDATE($D$8,(B${at}-1)*12/$D$7))`, DATE);
    book.set(`D${at}`, i === 0 ? `=${shown},$D$4)` : `=${shown},H${String(r - 1)})`, MONEY);
    book.set(`E${at}`, `=${shown},MIN($H$4,D${at}+F${at}))`, MONEY);
    book.set(`F${at}`, `=${shown},ROUND(D${at}*$D$5/$D$7,2))`, MONEY);
    book.set(`G${at}`, `=${shown},E${at}-F${at})`, MONEY);
    book.set(`H${at}`, `=${shown},D${at}-G${at})`, MONEY);
  }
  return book.freeze(11).done();
}
