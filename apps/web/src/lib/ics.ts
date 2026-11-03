/**
 * Reading and writing iCalendar (RFC 5545) files, enough for a personal
 * calendar: events with times or whole days, locations, notes and simple
 * repeat rules. Times are shown in local time; UTC times are converted.
 */

export type Frequency = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export interface RepeatRule {
  frequency: Frequency;
  interval: number;
  /** Stop after this many occurrences. */
  count?: number;
  /** Stop after this moment. */
  until?: Date;
  /** Weekdays for weekly rules, 0 = Sunday. */
  weekdays?: number[];
}

export interface CalendarEvent {
  uid: string;
  title: string;
  start: Date;
  /** Exclusive end. For all-day events, midnight after the last day. */
  end: Date;
  allDay: boolean;
  location: string;
  notes: string;
  repeat: RepeatRule | null;
}

export interface Calendar {
  name: string;
  color: string;
  events: CalendarEvent[];
}

const WEEKDAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const FREQUENCIES: Frequency[] = ['DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'];

/* -------------------------------------------------------------- reading */

function unfold(text: string): string[] {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\n[ \t]/g, '')
    .split('\n');
}

function unescape(value: string): string {
  return value.replace(/\\([nN,;\\])/g, (_, char: string) =>
    char.toLowerCase() === 'n' ? '\n' : char,
  );
}

/** Parses DATE (all day) and DATE-TIME values, local or UTC. */
export function parseDate(value: string): { date: Date; allDay: boolean } | null {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim());
  if (!match) return null;
  const [, y, mo, d, h, mi, s, utc] = match;
  const parts = [
    Number(y),
    Number(mo) - 1,
    Number(d),
    Number(h ?? 0),
    Number(mi ?? 0),
    Number(s ?? 0),
  ] as const;
  const date = utc ? new Date(Date.UTC(...parts)) : new Date(...parts);
  return { date, allDay: h === undefined };
}

function parseRule(value: string): RepeatRule | null {
  const fields = Object.fromEntries(
    value.split(';').map((part) => {
      const [key = '', val = ''] = part.split('=');
      return [key.toUpperCase(), val];
    }),
  );
  const frequency = FREQUENCIES.find((f) => f === fields.FREQ);
  if (!frequency) return null;
  const rule: RepeatRule = { frequency, interval: Math.max(1, Number(fields.INTERVAL ?? 1) || 1) };
  if (fields.COUNT) rule.count = Number(fields.COUNT);
  if (fields.UNTIL) {
    const until = parseDate(fields.UNTIL);
    if (until) rule.until = until.allDay ? new Date(until.date.getTime() + 86_399_999) : until.date;
  }
  if (fields.BYDAY) {
    const days = fields.BYDAY.split(',')
      .map((day) => WEEKDAYS.indexOf(day.slice(-2)))
      .filter((day) => day >= 0);
    if (days.length) rule.weekdays = days;
  }
  return rule;
}

/** Where a calendar's colour is kept: ours, what this OS wrote under its old name, and Apple's. */
const COLOR_FIELDS = new Set(['X-PEPOL-COLOR', 'X-NIMBUS-COLOR', 'X-APPLE-CALENDAR-COLOR']);

export function parseCalendar(text: string, fallbackName = 'Calendar'): Calendar {
  const calendar: Calendar = { name: fallbackName, color: '', events: [] };
  let event: (Partial<CalendarEvent> & { duration?: number }) | null = null;

  for (const line of unfold(text)) {
    const colon = line.indexOf(':');
    if (colon < 0) continue;
    const head = line.slice(0, colon);
    const value = line.slice(colon + 1);
    const name = (head.split(';')[0] ?? '').toUpperCase();

    if (name === 'BEGIN' && value.trim().toUpperCase() === 'VEVENT') {
      event = { title: '', location: '', notes: '', repeat: null, allDay: false };
      continue;
    }
    if (name === 'END' && value.trim().toUpperCase() === 'VEVENT') {
      if (event?.start) {
        const start = event.start;
        const end =
          event.end ??
          new Date(start.getTime() + (event.duration ?? (event.allDay ? 86_400_000 : 3_600_000)));
        calendar.events.push({
          uid: event.uid ?? `${start.getTime()}-${calendar.events.length}@nimbus`,
          title: event.title ?? '',
          start,
          end,
          allDay: event.allDay ?? false,
          location: event.location ?? '',
          notes: event.notes ?? '',
          repeat: event.repeat ?? null,
        });
      }
      event = null;
      continue;
    }

    if (!event) {
      if (name === 'X-WR-CALNAME') calendar.name = unescape(value);
      else if (COLOR_FIELDS.has(name)) calendar.color = value.trim();
      continue;
    }

    switch (name) {
      case 'UID':
        event.uid = value.trim();
        break;
      case 'SUMMARY':
        event.title = unescape(value);
        break;
      case 'LOCATION':
        event.location = unescape(value);
        break;
      case 'DESCRIPTION':
        event.notes = unescape(value);
        break;
      case 'DTSTART': {
        const parsed = parseDate(value);
        if (parsed) {
          event.start = parsed.date;
          event.allDay = parsed.allDay;
        }
        break;
      }
      case 'DTEND': {
        const parsed = parseDate(value);
        if (parsed) event.end = parsed.date;
        break;
      }
      case 'DURATION': {
        const match = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(
          value.trim(),
        );
        if (match) {
          // Groups that did not match are undefined at run time.
          const [w = 0, d = 0, h = 0, m = 0, s = 0] = match
            .slice(1)
            .map((part: string | undefined) => (part ? Number(part) : 0));
          event.duration = (((w * 7 + d) * 24 + h) * 60 + m) * 60_000 + s * 1000;
        }
        break;
      }
      case 'RRULE':
        event.repeat = parseRule(value);
        break;
    }
  }
  return calendar;
}

/* -------------------------------------------------------------- writing */

function escape(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/** Lines longer than 75 octets continue on the next line after a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  for (const char of line) {
    if (encoder.encode(current + char).length > (parts.length ? 74 : 75)) {
      parts.push(current);
      current = char;
    } else current += char;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

export function formatDate(date: Date, allDay: boolean): string {
  const day = `${pad(date.getFullYear(), 4)}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  if (allDay) return day;
  return `${day}T${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

function formatRule(rule: RepeatRule): string {
  const parts = [`FREQ=${rule.frequency}`];
  if (rule.interval > 1) parts.push(`INTERVAL=${rule.interval}`);
  if (rule.count) parts.push(`COUNT=${rule.count}`);
  if (rule.until) {
    const u = rule.until;
    parts.push(
      `UNTIL=${pad(u.getUTCFullYear(), 4)}${pad(u.getUTCMonth() + 1)}${pad(u.getUTCDate())}T${pad(u.getUTCHours())}${pad(u.getUTCMinutes())}${pad(u.getUTCSeconds())}Z`,
    );
  }
  if (rule.weekdays?.length) parts.push(`BYDAY=${rule.weekdays.map((d) => WEEKDAYS[d]).join(',')}`);
  return parts.join(';');
}

export function serializeCalendar(calendar: Calendar, now = new Date()): string {
  const stamp = `${pad(now.getUTCFullYear(), 4)}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Pepol OS//Calendar//EN',
    `X-WR-CALNAME:${escape(calendar.name)}`,
    ...(calendar.color ? [`X-PEPOL-COLOR:${calendar.color}`] : []),
  ];
  for (const event of calendar.events) {
    const value = event.allDay ? ';VALUE=DATE' : '';
    lines.push(
      'BEGIN:VEVENT',
      `UID:${event.uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART${value}:${formatDate(event.start, event.allDay)}`,
      `DTEND${value}:${formatDate(event.end, event.allDay)}`,
      `SUMMARY:${escape(event.title)}`,
    );
    if (event.location) lines.push(`LOCATION:${escape(event.location)}`);
    if (event.notes) lines.push(`DESCRIPTION:${escape(event.notes)}`);
    if (event.repeat) lines.push(`RRULE:${formatRule(event.repeat)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

/* ----------------------------------------------------------- repetition */

export interface Occurrence {
  event: CalendarEvent;
  start: Date;
  end: Date;
}

function addPeriod(date: Date, frequency: Frequency, amount: number): Date {
  const next = new Date(date);
  if (frequency === 'DAILY') next.setDate(next.getDate() + amount);
  else if (frequency === 'WEEKLY') next.setDate(next.getDate() + 7 * amount);
  else if (frequency === 'MONTHLY') next.setMonth(next.getMonth() + amount);
  else next.setFullYear(next.getFullYear() + amount);
  return next;
}

/** Occurrences of an event that overlap [from, to). */
export function occurrences(
  event: CalendarEvent,
  from: Date,
  to: Date,
  limit = 1000,
): Occurrence[] {
  const duration = event.end.getTime() - event.start.getTime();
  const overlaps = (start: Date) =>
    start.getTime() < to.getTime() && start.getTime() + duration > from.getTime();
  const rule = event.repeat;
  if (!rule) return overlaps(event.start) ? [{ event, start: event.start, end: event.end }] : [];

  const result: Occurrence[] = [];
  let produced = 0;
  const emit = (start: Date): boolean => {
    if (rule.until && start > rule.until) return false;
    if (rule.count !== undefined && produced >= rule.count) return false;
    produced++;
    if (overlaps(start)) result.push({ event, start, end: new Date(start.getTime() + duration) });
    return start.getTime() < to.getTime() && result.length < limit;
  };

  if (rule.frequency === 'WEEKLY' && rule.weekdays?.length) {
    // Walk week by week from the week of the first event.
    const weekStart = new Date(event.start);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay());
    for (let week = 0; week < 5000; week += rule.interval) {
      for (const day of [...rule.weekdays].sort()) {
        const start = new Date(weekStart);
        start.setDate(weekStart.getDate() + week * 7 + day);
        if (start < event.start) continue;
        if (!emit(start)) return result;
      }
    }
    return result;
  }

  for (let i = 0; i < 20_000; i++) {
    const start = addPeriod(event.start, rule.frequency, i * rule.interval);
    // Months without the day (31st, 29 February) are skipped, as RFC 5545 says.
    if (
      (rule.frequency === 'MONTHLY' || rule.frequency === 'YEARLY') &&
      start.getDate() !== event.start.getDate()
    ) {
      continue;
    }
    if (!emit(start)) break;
  }
  return result;
}
