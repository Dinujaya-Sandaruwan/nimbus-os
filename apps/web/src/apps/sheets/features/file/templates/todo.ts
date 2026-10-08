import type { Workbook } from '../../../shared/model/workbook';

import { BAND, CENTER, DATE, HEADING, TemplateBook, TITLE } from './build';

const TASKS: [string, string, number, string, string][] = [
  ['Plan the week', 'Me', 0, 'High', 'Done'],
  ['Book the venue', 'Sam', 2, 'High', 'In progress'],
  ['Send invitations', 'Me', 5, 'Medium', 'Not started'],
  ['Order supplies', 'Alex', 7, 'Low', 'Not started'],
];
const ROWS = 20;

/** Tasks with who does them, when they're due, how much they matter and how far along they are. */
export function todoList(): Workbook {
  const book = new TemplateBook('To-Do List').widths('A', 2, 36, 14, 14, 12, 14);
  book.set('B2', 'To-Do List', TITLE).height(2, 32);
  const heads = ['Task', 'Owner', 'Due', 'Priority', 'Status'];
  heads.forEach((head, i) => book.set(`${String.fromCharCode(66 + i)}4`, head, HEADING));
  for (let i = 0; i < ROWS; i++) {
    const r = String(5 + i);
    const band = i % 2 ? [BAND] : [];
    const task = TASKS[i];
    book.set(`B${r}`, task?.[0] ?? null, ...band);
    book.set(`C${r}`, task?.[1] ?? null, ...band);
    book.set(`D${r}`, task ? `=TODAY()+${String(task[2])}` : null, DATE, ...band);
    book.set(`E${r}`, task?.[3] ?? null, CENTER, ...band);
    book.set(`F${r}`, task?.[4] ?? null, ...band);
  }
  book.set('H4', 'Done', HEADING).set('H5', `=COUNTIF(F5:F${String(4 + ROWS)},"Done")`, CENTER);
  book.set('I4', 'Open', HEADING);
  book.set('I5', `=COUNTA(B5:B${String(4 + ROWS)})-H5`, CENTER);
  return book.freeze(4).done();
}
