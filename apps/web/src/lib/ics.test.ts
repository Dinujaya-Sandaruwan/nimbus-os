import { describe, expect, it } from 'vitest';

import {
  occurrences,
  parseCalendar,
  parseDate,
  serializeCalendar,
  type CalendarEvent,
} from './ics';

const SAMPLE = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'X-WR-CALNAME:Work',
  'X-NIMBUS-COLOR:#ff9500',
  'BEGIN:VEVENT',
  'UID:standup@nimbus',
  'DTSTART:20260921T093000',
  'DTEND:20260921T094500',
  'SUMMARY:Stand-up\\, daily\\; quick',
  'DESCRIPTION:Line one\\nLine two',
  'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=6',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:holiday@nimbus',
  'DTSTART;VALUE=DATE:20261225',
  'SUMMARY:A very long holiday title that goes on and on so that the line has t',
  ' o be folded across lines',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:call@nimbus',
  'DTSTART:20260925T160000Z',
  'DURATION:PT30M',
  'SUMMARY:Call',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

describe('parseCalendar', () => {
  const calendar = parseCalendar(SAMPLE);
  const [standup, holiday, call] = calendar.events as [CalendarEvent, CalendarEvent, CalendarEvent];

  it('reads the calendar name, colour and events', () => {
    expect(calendar.name).toBe('Work');
    expect(calendar.color).toBe('#ff9500');
    expect(calendar.events).toHaveLength(3);
  });

  it('unescapes text and unfolds lines', () => {
    expect(standup.title).toBe('Stand-up, daily; quick');
    expect(standup.notes).toBe('Line one\nLine two');
    expect(holiday.title).toBe(
      'A very long holiday title that goes on and on so that the line has to be folded across lines',
    );
  });

  it('reads all-day events and durations', () => {
    expect(holiday.allDay).toBe(true);
    expect(holiday.end.getTime() - holiday.start.getTime()).toBe(86_400_000);
    expect(call.start.toISOString()).toBe('2026-09-25T16:00:00.000Z');
    expect(call.end.getTime() - call.start.getTime()).toBe(30 * 60_000);
  });

  it('reads repeat rules', () => {
    expect(standup.repeat).toEqual({
      frequency: 'WEEKLY',
      interval: 1,
      count: 6,
      weekdays: [1, 3, 5],
    });
  });
});

describe('serializeCalendar', () => {
  it('keeps the colour under the current name, which reads back', () => {
    const text = serializeCalendar({ name: 'Work', color: '#ff9500', events: [] });
    expect(text).toContain('X-PEPOL-COLOR:#ff9500');
    expect(parseCalendar(text).color).toBe('#ff9500');
  });

  it('round-trips events', () => {
    const calendar = parseCalendar(SAMPLE);
    const again = parseCalendar(serializeCalendar(calendar));
    expect(again).toEqual(calendar);
  });

  it('folds long lines to 75 octets', () => {
    const text = serializeCalendar(parseCalendar(SAMPLE));
    for (const line of text.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
  });
});

describe('occurrences', () => {
  const weekly = parseCalendar(SAMPLE).events[0]!;

  it('expands weekly rules on the given weekdays, up to the count', () => {
    const days = occurrences(weekly, new Date(2026, 8, 1), new Date(2026, 11, 1)).map((o) =>
      o.start.getDate(),
    );
    // Mon 21, Wed 23, Fri 25, Mon 28, Wed 30 September, Fri 2 October.
    expect(days).toEqual([21, 23, 25, 28, 30, 2]);
  });

  it('limits results to the range', () => {
    expect(occurrences(weekly, new Date(2026, 8, 24), new Date(2026, 8, 26))).toHaveLength(1);
  });

  it('skips months without the day', () => {
    const monthly: CalendarEvent = {
      ...weekly,
      start: new Date(2026, 0, 31, 10),
      end: new Date(2026, 0, 31, 11),
      repeat: { frequency: 'MONTHLY', interval: 1, count: 3 },
    };
    const months = occurrences(monthly, new Date(2026, 0, 1), new Date(2027, 0, 1)).map((o) =>
      o.start.getMonth(),
    );
    expect(months).toEqual([0, 2, 4]);
  });

  it('includes events that started before the range but are still going', () => {
    const multi: CalendarEvent = {
      ...weekly,
      repeat: null,
      start: new Date(2026, 8, 20),
      end: new Date(2026, 8, 23),
      allDay: true,
    };
    expect(occurrences(multi, new Date(2026, 8, 22), new Date(2026, 8, 23))).toHaveLength(1);
  });
});

describe('parseDate', () => {
  it('rejects malformed values', () => {
    expect(parseDate('2026-09-25')).toBeNull();
  });
});
