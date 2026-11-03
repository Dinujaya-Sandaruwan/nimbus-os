import { formatMoment } from './moment';

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function plusDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/** That weekday in the same Monday-started week, as Periodic Notes means it. */
function weekday(date: Date, day: number): Date {
  const fromMonday = (date.getDay() + 6) % 7;
  return plusDays(date, ((day + 6) % 7) - fromMonday);
}

/**
 * Fills in Obsidian's template variables: {{title}}, {{date}}, {{time}}, each with
 * an optional :format, and Periodic Notes' {{yesterday}}, {{tomorrow}} and {{monday}}.
 * Anything else, a Templater <% %> command included, is left exactly as written.
 */
export function applyTemplate(
  template: string,
  {
    title,
    now,
    dateFormat = 'YYYY-MM-DD',
    timeFormat = 'HH:mm',
  }: { title: string; now: Date; dateFormat?: string; timeFormat?: string },
): string {
  return template.replace(
    /\{\{\s*([a-zA-Z]+)\s*(?::([^}]*?))?\s*\}\}/g,
    (whole, name: string, given: string | undefined) => {
      const key = name.toLowerCase();
      if (key === 'title') return title;
      const written = given?.trim() === '' ? undefined : given?.trim();
      const stamp = (date: Date, fallback = dateFormat) => formatMoment(date, written ?? fallback);
      if (key === 'date') return stamp(now);
      if (key === 'time') return stamp(now, timeFormat);
      if (key === 'yesterday') return stamp(plusDays(now, -1));
      if (key === 'tomorrow') return stamp(plusDays(now, 1));
      const day = DAY_NAMES.indexOf(key);
      return day === -1 ? whole : stamp(weekday(now, day));
    },
  );
}
