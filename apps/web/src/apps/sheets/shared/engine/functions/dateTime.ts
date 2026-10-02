import { registerFunctions } from './registry';

/** Date & Time functions. Date arithmetic and parsing belong to the format module. */

const MS_PER_DAY = 86_400_000;
/** Days from Excel's day 0 (1899-12-30, given the 1900 leap-year bug) to 1970-01-01. */
const UNIX_EPOCH_SERIAL = 25569;
/** Days between the 1900 and 1904 date systems. */
const DATE1904_OFFSET = 1462;

/** A moment as a date serial number in the computer's time zone. */
export function serialFromTime(ms: number, date1904: boolean): number {
  const local = ms - new Date(ms).getTimezoneOffset() * 60_000;
  return local / MS_PER_DAY + UNIX_EPOCH_SERIAL - (date1904 ? DATE1904_OFFSET : 0);
}

registerFunctions([
  {
    name: 'NOW',
    minArgs: 0,
    maxArgs: 0,
    args: [],
    volatile: true,
    call: (_args, ctx) => serialFromTime(ctx.now(), ctx.date1904),
  },
  {
    name: 'TODAY',
    minArgs: 0,
    maxArgs: 0,
    args: [],
    volatile: true,
    call: (_args, ctx) => Math.floor(serialFromTime(ctx.now(), ctx.date1904)),
  },
]);
