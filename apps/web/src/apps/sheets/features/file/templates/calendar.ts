import type { Workbook } from '../../../shared/model/workbook';

import { BOLD, CENTER, TemplateBook, TITLE } from './build';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/**
 * A year at a glance: twelve months in three rows of four, weeks starting
 * on Sunday, for the year it is now.
 */
export function yearCalendar(today = new Date()): Workbook {
  const year = today.getFullYear();
  const book = new TemplateBook(String(year)).gridlines(false);
  // Seven narrow day columns per month, a gap column between months.
  book.widths('A', 2, ...Array.from({ length: 4 * 8 }, (_, i) => (i % 8 === 7 ? 2 : 3.6)));
  book.set('B2', `${String(year)} Calendar`, TITLE).height(2, 36);
  MONTHS.forEach((month, m) => {
    const top = 4 + Math.floor(m / 4) * 10;
    const left = 1 + (m % 4) * 8;
    const col = (c: number) => columnLetters(left + c);
    book.set(`${col(0)}${String(top)}`, month, BOLD, CENTER, {
      fontColor: { theme: 4 },
      fontSize: 13,
    });
    book.merge(`${col(0)}${String(top)}:${col(6)}${String(top)}`);
    DAYS.forEach((day, d) =>
      book.set(`${col(d)}${String(top + 1)}`, day, CENTER, {
        fontColor: { theme: 1, tint: 0.5 },
        bold: true,
      }),
    );
    const first = new Date(year, m, 1).getDay();
    const days = new Date(year, m + 1, 0).getDate();
    for (let day = 1; day <= days; day++) {
      const slot = first + day - 1;
      const weekend = slot % 7 === 0 || slot % 7 === 6;
      book.set(
        `${col(slot % 7)}${String(top + 2 + Math.floor(slot / 7))}`,
        day,
        CENTER,
        weekend ? { fontColor: { theme: 4 } } : {},
      );
    }
  });
  return book.done();
}

function columnLetters(col: number): string {
  let name = '';
  for (let n = col + 1; n > 0; n = Math.floor((n - 1) / 26))
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}
