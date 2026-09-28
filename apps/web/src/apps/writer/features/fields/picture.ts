/**
 * Word's date-time pictures, the `\@` switch of DATE and TIME fields:
 * `dddd, MMMM d, yyyy` is "Tuesday, September 29, 2026". Upper-case M is
 * the month and lower-case m the minute; text in single quotes is kept.
 */

const TOKEN =
  /dddd|ddd|dd|d|MMMM|MMM|MM|M|yyyy|yy|HH|H|hh|h|mm|m|ss|s|AM\/PM|am\/pm|A\/P|a\/p|'[^']*'/g;

const pad = (n: number) => String(n).padStart(2, '0');

function name(date: Date, lang: string, options: Intl.DateTimeFormatOptions): string {
  try {
    return date.toLocaleString(lang, options);
  } catch {
    return date.toLocaleString('en-US', options);
  }
}

export function formatDate(date: Date, picture: string, lang = 'en-US'): string {
  const hours = date.getHours();
  const twelve = hours % 12 || 12;
  return picture.replace(TOKEN, (token) => {
    switch (token) {
      case 'dddd':
        return name(date, lang, { weekday: 'long' });
      case 'ddd':
        return name(date, lang, { weekday: 'short' });
      case 'dd':
        return pad(date.getDate());
      case 'd':
        return String(date.getDate());
      case 'MMMM':
        return name(date, lang, { month: 'long' });
      case 'MMM':
        return name(date, lang, { month: 'short' });
      case 'MM':
        return pad(date.getMonth() + 1);
      case 'M':
        return String(date.getMonth() + 1);
      case 'yyyy':
        return String(date.getFullYear());
      case 'yy':
        return pad(date.getFullYear() % 100);
      case 'HH':
        return pad(hours);
      case 'H':
        return String(hours);
      case 'hh':
        return pad(twelve);
      case 'h':
        return String(twelve);
      case 'mm':
        return pad(date.getMinutes());
      case 'm':
        return String(date.getMinutes());
      case 'ss':
        return pad(date.getSeconds());
      case 's':
        return String(date.getSeconds());
      case 'AM/PM':
        return hours < 12 ? 'AM' : 'PM';
      case 'am/pm':
        return hours < 12 ? 'am' : 'pm';
      case 'A/P':
        return hours < 12 ? 'A' : 'P';
      case 'a/p':
        return hours < 12 ? 'a' : 'p';
      default:
        return token.slice(1, -1);
    }
  });
}

/** The pictures Insert ▸ Date & Time lists for English (United States), in Word's order. */
export const DATE_PICTURES: readonly string[] = [
  'M/d/yyyy',
  'dddd, MMMM d, yyyy',
  'MMMM d, yyyy',
  'M/d/yy',
  'yyyy-MM-dd',
  'd-MMM-yy',
  'M.d.yyyy',
  'MMM. d, yy',
  'd MMMM yyyy',
  'MMMM yy',
  'MMM-yy',
  'M/d/yyyy h:mm AM/PM',
  'M/d/yyyy h:mm:ss AM/PM',
  'h:mm AM/PM',
  'h:mm:ss AM/PM',
  'HH:mm',
  'HH:mm:ss',
];

/** Whether a picture shows only the time, so its field is a TIME field. */
export const isTimePicture = (picture: string) =>
  !/d|M|y/.test(picture.replace(/'[^']*'|AM\/PM|am\/pm|A\/P|a\/p/g, ''));
