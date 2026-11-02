import type { Workbook } from '../../../shared/model/workbook';

import { BAND, BOLD, HEADING, MONEY, TemplateBook, TITLE, TOTAL } from './build';

const INCOME: [string, number][] = [
  ['Salary', 4200],
  ['Side work', 600],
  ['Other', 150],
];

const EXPENSES: [string, number, number][] = [
  ['Rent or mortgage', 1500, 1500],
  ['Utilities', 220, 236],
  ['Groceries', 520, 548],
  ['Transport', 260, 214],
  ['Insurance', 180, 180],
  ['Phone and internet', 95, 95],
  ['Eating out', 200, 265],
  ['Savings', 800, 800],
];

/** A month's income and spending, planned against actual, with what's left over. */
export function monthlyBudget(): Workbook {
  const book = new TemplateBook('Monthly Budget').gridlines(false).widths('A', 2, 26, 14, 14, 14);
  book.set('B2', 'Monthly Budget', TITLE).height(2, 32);

  book.set('B4', 'Income', HEADING);
  book
    .set('C4', 'Projected', HEADING)
    .set('D4', 'Actual', HEADING)
    .set('E4', 'Difference', HEADING);
  INCOME.forEach(([item, amount], i) => {
    const r = 5 + i;
    const band = i % 2 ? [BAND] : [];
    book.set(`B${String(r)}`, item, ...band);
    book.set(`C${String(r)}`, amount, MONEY, ...band);
    book.set(`D${String(r)}`, amount, MONEY, ...band);
    book.set(`E${String(r)}`, `=D${String(r)}-C${String(r)}`, MONEY, ...band);
  });
  const incomeTotal = 5 + INCOME.length;
  book.set(`B${String(incomeTotal)}`, 'Total income', TOTAL);
  for (const col of ['C', 'D', 'E'])
    book.set(
      `${col}${String(incomeTotal)}`,
      `=SUM(${col}5:${col}${String(incomeTotal - 1)})`,
      TOTAL,
      MONEY,
    );

  const head = incomeTotal + 2;
  book.set(`B${String(head)}`, 'Expenses', HEADING);
  book.set(`C${String(head)}`, 'Projected', HEADING);
  book.set(`D${String(head)}`, 'Actual', HEADING);
  book.set(`E${String(head)}`, 'Difference', HEADING);
  EXPENSES.forEach(([item, planned, actual], i) => {
    const r = String(head + 1 + i);
    const band = i % 2 ? [BAND] : [];
    book.set(`B${r}`, item, ...band);
    book.set(`C${r}`, planned, MONEY, ...band);
    book.set(`D${r}`, actual, MONEY, ...band);
    book.set(`E${r}`, `=C${r}-D${r}`, MONEY, ...band);
  });
  const expenseTotal = head + 1 + EXPENSES.length;
  const first = String(head + 1);
  book.set(`B${String(expenseTotal)}`, 'Total expenses', TOTAL);
  for (const col of ['C', 'D', 'E'])
    book.set(
      `${col}${String(expenseTotal)}`,
      `=SUM(${col}${first}:${col}${String(expenseTotal - 1)})`,
      TOTAL,
      MONEY,
    );

  const balance = String(expenseTotal + 2);
  book.set(`B${balance}`, 'Balance (income less expenses)', BOLD);
  book.set(`C${balance}`, `=C${String(incomeTotal)}-C${String(expenseTotal)}`, BOLD, MONEY);
  book.set(`D${balance}`, `=D${String(incomeTotal)}-D${String(expenseTotal)}`, BOLD, MONEY);
  return book.done();
}
