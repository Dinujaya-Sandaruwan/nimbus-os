/** Date arithmetic and event layout for the Calendar views. */
import type { Occurrence } from '@/lib/ics';

export const DAY = 86_400_000;

export function startOfDay(date: Date): Date {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  return result;
}

export function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

export function addMonths(date: Date, months: number): Date {
  const result = new Date(date.getFullYear(), date.getMonth() + months, 1);
  // Keep the day where the month allows it (31 January + 1 month → 28/29 February).
  const lastDay = new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate();
  result.setDate(Math.min(date.getDate(), lastDay));
  return result;
}

export function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/** First day of the week containing `date` (weeks start on `weekStart`, 0 = Sunday). */
export function startOfWeek(date: Date, weekStart = 0): Date {
  const day = startOfDay(date);
  return addDays(day, -((day.getDay() - weekStart + 7) % 7));
}

/** Six weeks covering the month, as a month view shows them. */
export function monthGrid(date: Date, weekStart = 0): Date[] {
  const first = startOfWeek(new Date(date.getFullYear(), date.getMonth(), 1), weekStart);
  return Array.from({ length: 42 }, (_, i) => addDays(first, i));
}

export function weekdayNames(weekStart = 0, style: 'short' | 'narrow' = 'short'): string[] {
  const sunday = new Date(2026, 0, 4); // a Sunday
  return Array.from({ length: 7 }, (_, i) =>
    addDays(sunday, (i + weekStart) % 7).toLocaleDateString(undefined, { weekday: style }),
  );
}

/** Occurrences touching a given day, all-day ones first, then by time. */
export function onDay(items: Occurrence[], day: Date): Occurrence[] {
  const start = startOfDay(day).getTime();
  const end = start + DAY;
  return items
    .filter((o) => o.start.getTime() < end && o.end.getTime() > start)
    .sort(
      (a, b) =>
        Number(b.event.allDay) - Number(a.event.allDay) || a.start.getTime() - b.start.getTime(),
    );
}

export interface Placed {
  occurrence: Occurrence;
  /** Minutes from midnight, clipped to the day. */
  top: number;
  height: number;
  column: number;
  columns: number;
}

/**
 * Places a day's timed events in columns so overlapping ones sit side by
 * side, each group of overlaps sharing the width.
 */
export function layoutDay(items: Occurrence[], day: Date, minimum = 20): Placed[] {
  const dayStart = startOfDay(day).getTime();
  const timed = items
    .filter((o) => !o.event.allDay)
    .map((occurrence) => {
      const top = Math.max(0, (occurrence.start.getTime() - dayStart) / 60_000);
      const bottom = Math.min(1440, (occurrence.end.getTime() - dayStart) / 60_000);
      return { occurrence, top, height: Math.max(minimum, bottom - top) };
    })
    .filter((item) => item.top < 1440)
    .sort((a, b) => a.top - b.top || b.height - a.height);

  const placed: Placed[] = [];
  let group: Placed[] = [];
  let groupEnd = -1;
  const closeGroup = () => {
    const columns = Math.max(1, ...group.map((p) => p.column + 1));
    for (const p of group) p.columns = columns;
    group = [];
  };

  for (const item of timed) {
    if (item.top >= groupEnd) closeGroup();
    // First column whose last event has ended.
    let column = 0;
    while (group.some((p) => p.column === column && p.top + p.height > item.top)) column++;
    const entry: Placed = { ...item, column, columns: 1 };
    group.push(entry);
    placed.push(entry);
    groupEnd = Math.max(groupEnd, item.top + item.height);
  }
  closeGroup();
  return placed;
}

export function formatTime(date: Date, hour12 = true): string {
  return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12 });
}

/** "2026-09-25" for date inputs, in local time. */
export function toDateInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** "09:30" for time inputs. */
export function toTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function fromInputs(date: string, time = '00:00'): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  return new Date(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]));
}
