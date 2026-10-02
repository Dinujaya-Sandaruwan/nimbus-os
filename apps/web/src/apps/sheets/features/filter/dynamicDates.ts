import { dateToSerial, serialToDate, weekday, type DateSystem } from '../../shared/format/dates';
import type { DynamicFilterType } from '../../shared/model/filter';

/**
 * The dates Date Filters' relative choices cover, worked out from today as
 * Excel does: weeks run Sunday to Saturday, quarters start in January,
 * April, July and October, and Year to Date runs to the end of today.
 */

/** Serial dates from `from` up to, not including, `to`. */
export interface DateSpan {
  from: number;
  to: number;
}

/** The months each of Q1 to Q4 and M1 to M12 covers, in any year. */
export function periodMonths(type: DynamicFilterType): number[] | undefined {
  const quarter = /^Q([1-4])$/.exec(type);
  if (quarter) {
    const first = (Number(quarter[1]) - 1) * 3 + 1;
    return [first, first + 1, first + 2];
  }
  const month = /^M(\d{1,2})$/.exec(type);
  return month ? [Number(month[1])] : undefined;
}

/**
 * The span a relative date filter covers on `today` (a serial date), or
 * undefined for the average filters and Q1 to M12, which have none.
 */
export function dynamicSpan(
  type: DynamicFilterType,
  today: number,
  system: DateSystem = 1900,
): DateSpan | undefined {
  const day = Math.floor(today);
  const date = serialToDate(day, system);
  if (!date) return undefined;
  const { year, month } = date;
  const at = (y: number, m: number, d = 1) => dateToSerial(y, m, d, system) ?? 0;
  const days = (from: number, length: number) => ({ from, to: from + length });
  const sunday = day - weekday(day, system);
  const quarter = Math.floor((month - 1) / 3) * 3 + 1;
  switch (type) {
    case 'yesterday':
      return days(day - 1, 1);
    case 'today':
      return days(day, 1);
    case 'tomorrow':
      return days(day + 1, 1);
    case 'lastWeek':
      return days(sunday - 7, 7);
    case 'thisWeek':
      return days(sunday, 7);
    case 'nextWeek':
      return days(sunday + 7, 7);
    case 'lastMonth':
      return { from: at(year, month - 1), to: at(year, month) };
    case 'thisMonth':
      return { from: at(year, month), to: at(year, month + 1) };
    case 'nextMonth':
      return { from: at(year, month + 1), to: at(year, month + 2) };
    case 'lastQuarter':
      return { from: at(year, quarter - 3), to: at(year, quarter) };
    case 'thisQuarter':
      return { from: at(year, quarter), to: at(year, quarter + 3) };
    case 'nextQuarter':
      return { from: at(year, quarter + 3), to: at(year, quarter + 6) };
    case 'lastYear':
      return { from: at(year - 1, 1), to: at(year, 1) };
    case 'thisYear':
      return { from: at(year, 1), to: at(year + 1, 1) };
    case 'nextYear':
      return { from: at(year + 1, 1), to: at(year + 2, 1) };
    case 'yearToDate':
      return { from: at(year, 1), to: day + 1 };
    default:
      return undefined;
  }
}
