import {
  DAY_NAMES,
  type DateSystem,
  MAX_DATE_SERIAL,
  MONTH_NAMES,
  serialToDate,
  splitDayMs,
  weekday,
} from './dates';
import type { DatePart, FormatSection } from './formatCode';
import type { TextBuilder } from './formattedText';

const MS_PER_DAY = 86_400_000;

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * Writes a serial number through a date or time section. False when Excel
 * can't show it (a negative number, or a date past 31 December 9999), so
 * the cell shows #.
 */
export function renderDate(
  section: FormatSection,
  value: number,
  system: DateSystem,
  out: TextBuilder,
): boolean {
  if (!Number.isFinite(value) || value < 0) return false;
  // Excel rounds to the shown fraction of a second, to whole seconds when
  // the format shows a time, and only to the millisecond for a bare date.
  const unit = section.subsecond > 0 ? 10 ** (3 - section.subsecond) : section.time ? 1000 : 1;
  let days = Math.floor(value);
  let ms = Math.round(Math.round((value - days) * MS_PER_DAY) / unit) * unit;
  if (ms >= MS_PER_DAY) {
    days += 1;
    ms -= MS_PER_DAY;
  }
  if (days > MAX_DATE_SERIAL) return false;
  const date = section.date ? serialToDate(days, system) : { year: 1900, month: 1, day: 0 };
  if (!date) return false;
  const time = splitDayMs(ms);
  const twelveHour = section.tokens.some((token) => token.kind === 'ampm');
  const totalMs = days * MS_PER_DAY + ms;

  const show = (part: DatePart): string => {
    switch (part) {
      case 'y2':
        return pad2(date.year % 100);
      case 'y4':
        return String(date.year);
      case 'month':
        return String(date.month);
      case 'month2':
        return pad2(date.month);
      case 'monthShort':
        return (MONTH_NAMES[date.month - 1] ?? '').slice(0, 3);
      case 'monthLong':
        return MONTH_NAMES[date.month - 1] ?? '';
      case 'monthLetter':
        return (MONTH_NAMES[date.month - 1] ?? '').charAt(0);
      case 'day':
        return String(date.day);
      case 'day2':
        return pad2(date.day);
      case 'dayShort':
        return (DAY_NAMES[weekday(days, system)] ?? '').slice(0, 3);
      case 'dayLong':
        return DAY_NAMES[weekday(days, system)] ?? '';
      case 'hour':
      case 'hour2': {
        const hour = twelveHour ? ((time.hour + 11) % 12) + 1 : time.hour;
        return part === 'hour' ? String(hour) : pad2(hour);
      }
      case 'minute':
        return String(time.minute);
      case 'minute2':
        return pad2(time.minute);
      case 'second':
        return String(time.second);
      case 'second2':
        return pad2(time.second);
    }
  };

  for (const token of section.tokens) {
    switch (token.kind) {
      case 'date':
        out.add(show(token.part));
        break;
      case 'ampm':
        out.add(time.hour < 12 ? token.am : token.pm);
        break;
      case 'elapsed': {
        const per = token.unit === 'h' ? 3_600_000 : token.unit === 'm' ? 60_000 : 1000;
        out.add(String(Math.floor(totalMs / per)).padStart(token.width, '0'));
        break;
      }
      case 'subsecond':
        out.add('.' + String(time.millisecond).padStart(3, '0').slice(0, token.digits));
        break;
      case 'literal':
        out.add(token.text);
        break;
      case 'pad':
        out.pad(token.char);
        break;
      case 'fill':
        out.repeat(token.char);
        break;
      default:
        break;
    }
  }
  return true;
}
