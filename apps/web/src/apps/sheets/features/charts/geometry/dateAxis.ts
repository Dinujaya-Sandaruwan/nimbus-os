import { dateToSerial, serialToDate, type DateSystem } from '../../../shared/format/dates';

/**
 * A date axis, as Excel makes one when the categories are dates: points
 * spread by date rather than one per category, in the base unit the data
 * steps by (days, or months and years when every date falls on the same
 * day of the month or of the year), so missing dates leave gaps.
 */
export interface DateSlots {
  base: 'days' | 'months' | 'years';
  /** Slots from the first date to the last, inclusive. */
  count: number;
  slotOf: (serial: number) => number;
  /** The date at the start of a slot. */
  serialAt: (slot: number) => number;
}

/** Excel gives up spreading by date past this many slots and draws them as text. */
const MAX_SLOTS = 4000;

export function dateSlots(
  serials: readonly (number | null)[],
  system: DateSystem = 1900,
): DateSlots | null {
  const dates = serials
    .filter((s): s is number => s !== null && Number.isFinite(s))
    .map(Math.floor)
    .sort((a, b) => a - b);
  const first = dates[0];
  const last = dates[dates.length - 1];
  if (first === undefined || last === undefined) return null;
  const parts = dates.map((s) => serialToDate(s, system));
  if (parts.some((p) => !p)) return null;
  const valid = parts.filter((p) => p !== undefined);
  const start = valid[0] ?? { year: 1900, month: 1, day: 1 };
  const sameDay = valid.every((p) => p.day === start.day);
  const sameMonth = sameDay && valid.every((p) => p.month === start.month);
  let smallest = Infinity;
  for (let i = 1; i < dates.length; i++) {
    const gap = (dates[i] ?? 0) - (dates[i - 1] ?? 0);
    if (gap > 0) smallest = Math.min(smallest, gap);
  }

  const toSerial = (year: number, month: number) => dateToSerial(year, month, 1, system) ?? first;
  let slots: DateSlots;
  if (sameMonth && smallest >= 365 && Number.isFinite(smallest)) {
    slots = {
      base: 'years',
      count: 0,
      slotOf: (serial) => (serialToDate(serial, system)?.year ?? start.year) - start.year,
      serialAt: (slot) => toSerial(start.year + slot, start.month),
    };
  } else if (sameDay && smallest >= 28 && Number.isFinite(smallest)) {
    const index = (serial: number) => {
      const d = serialToDate(serial, system) ?? start;
      return d.year * 12 + d.month - 1;
    };
    const origin = start.year * 12 + start.month - 1;
    slots = {
      base: 'months',
      count: 0,
      slotOf: (serial) => index(serial) - origin,
      serialAt: (slot) => toSerial(Math.floor((origin + slot) / 12), ((origin + slot) % 12) + 1),
    };
  } else {
    slots = {
      base: 'days',
      count: 0,
      slotOf: (serial) => Math.floor(serial) - first,
      serialAt: (slot) => first + slot,
    };
  }
  slots.count = slots.slotOf(last) + 1;
  return slots.count > MAX_SLOTS ? null : slots;
}
