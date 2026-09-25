import { AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { useNow } from '@/hooks/useNow';
import { occurrences, type CalendarEvent } from '@/lib/ics';
import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';
import { useWindow } from '@/shell/window/WindowContext';
import { showDialog } from '@/stores/dialogs';
import { useSessionStore } from '@/stores/session';
import { useSettingsStore } from '@/stores/settings';

import styles from './Calendar.module.css';
import { useCalendarFiles, type CalendarFile } from './data';
import {
  addDays,
  addMonths,
  DAY,
  monthGrid,
  sameDay,
  startOfDay,
  startOfWeek,
  weekdayNames,
} from './dates';
import { EventEditor, type EditorState } from './EventEditor';
import { MonthView, TimeGridView, type Shown } from './views';

type View = 'day' | 'week' | 'month';

function newUid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}@nimbus`;
}

function MiniMonth({
  selected,
  today,
  busy,
  onSelect,
}: {
  selected: Date;
  today: Date;
  busy: (day: Date) => boolean;
  onSelect: (day: Date) => void;
}) {
  const [shown, setShown] = useState(selected);
  const [followed, setFollowed] = useState(selected);
  // Follow the main view when it moves to another month.
  if (followed !== selected) {
    setFollowed(selected);
    setShown(selected);
  }
  const month = shown.getMonth();
  return (
    <div className={styles.mini}>
      <div className={styles.miniHeader}>
        <strong>{shown.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => setShown(addMonths(shown, -1))}
        >
          <ChevronLeft size={14} />
        </button>
        <button type="button" aria-label="Next month" onClick={() => setShown(addMonths(shown, 1))}>
          <ChevronRight size={14} />
        </button>
      </div>
      <div className={styles.miniGrid}>
        {weekdayNames(0, 'narrow').map((name, i) => (
          <span key={i} className={styles.miniWeekday}>
            {name}
          </span>
        ))}
        {monthGrid(shown).map((day) => (
          <button
            key={day.getTime()}
            type="button"
            className={styles.miniDay}
            data-outside={day.getMonth() !== month || undefined}
            data-today={sameDay(day, today) || undefined}
            data-busy={busy(day) || undefined}
            aria-pressed={sameDay(day, selected)}
            onClick={() => onSelect(day)}
          >
            {day.getDate()}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function CalendarApp(_props: AppProps) {
  const window = useWindow();
  const user = useSessionStore((s) => s.user);
  const home = user === 'root' ? '/root' : `/home/${user}`;
  const hour12 = !useSettingsStore((s) => s.use24HourClock);
  const now = useNow(60_000);
  const today = startOfDay(now);
  const { calendars, save, create } = useCalendarFiles(home);
  const [view, setView] = useState<View>('month');
  const [selected, setSelected] = useState(today);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<EditorState | null>(null);

  // The visible range, with a margin for events that spill across it.
  const range = useMemo(() => {
    if (view === 'month') {
      const grid = monthGrid(selected);
      return { from: grid[0] ?? selected, to: addDays(grid[41] ?? selected, 1) };
    }
    const from = view === 'week' ? startOfWeek(selected) : startOfDay(selected);
    return { from, to: addDays(from, view === 'week' ? 7 : 1) };
  }, [view, selected]);

  const items = useMemo<Shown[]>(
    () =>
      calendars
        .filter((calendar) => !hidden.has(calendar.path))
        .flatMap((calendar) =>
          calendar.events.flatMap((event) =>
            occurrences(event, range.from, range.to).map((o) => ({
              ...o,
              color: calendar.color,
              calendarPath: calendar.path,
            })),
          ),
        ),
    [calendars, hidden, range],
  );

  // Days with events in the mini calendar (±6 weeks around the selection).
  const busyDays = useMemo(() => {
    const from = addDays(selected, -45);
    const to = addDays(selected, 45);
    const days = new Set<number>();
    for (const calendar of calendars) {
      if (hidden.has(calendar.path)) continue;
      for (const event of calendar.events) {
        for (const o of occurrences(event, from, to)) {
          for (let d = startOfDay(o.start); d < o.end; d = addDays(d, 1)) days.add(d.getTime());
        }
      }
    }
    return days;
  }, [calendars, hidden, selected]);

  const title =
    view === 'month'
      ? selected.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
      : view === 'week'
        ? startOfWeek(selected).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
        : selected.toLocaleDateString(undefined, {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            year: 'numeric',
          });

  useEffect(() => {
    window.setTitle(title);
  }, [title, window]);

  const move = (direction: 1 | -1) => {
    if (view === 'month') setSelected(addMonths(selected, direction));
    else setSelected(addDays(selected, (view === 'week' ? 7 : 1) * direction));
  };

  const startNew = (start: Date, allDay: boolean) => {
    const calendar = calendars.find((c) => !hidden.has(c.path)) ?? calendars[0];
    if (!calendar) return;
    const end = allDay ? new Date(start.getTime() + DAY) : new Date(start.getTime() + 3_600_000);
    setEditing({
      isNew: true,
      calendarPath: calendar.path,
      event: {
        uid: newUid(),
        title: '',
        start,
        end,
        allDay,
        location: '',
        notes: '',
        repeat: null,
      },
    });
  };

  const saveEvent = async (event: CalendarEvent, calendarPath: string) => {
    const previous = editing?.calendarPath;
    setEditing(null);
    const updates: CalendarFile[] = [];
    for (const calendar of calendars) {
      let events = calendar.events;
      if (calendar.path === previous && previous !== calendarPath) {
        events = events.filter((e) => e.uid !== event.uid);
      }
      if (calendar.path === calendarPath) {
        events = events.some((e) => e.uid === event.uid)
          ? events.map((e) => (e.uid === event.uid ? event : e))
          : [...events, event];
      }
      if (events !== calendar.events) updates.push({ ...calendar, events });
    }
    for (const calendar of updates) await save(calendar);
  };

  const deleteEvent = async () => {
    if (!editing) return;
    const { event, calendarPath } = editing;
    if (event.repeat) {
      const ok = await showDialog({
        title: `Delete “${event.title || 'New Event'}” and all its repeats?`,
        windowId: window.id,
        buttons: [
          { label: 'Cancel', value: false, role: 'cancel' },
          { label: 'Delete All', value: true, role: 'destructive' },
        ],
      });
      if (!ok) return;
    }
    setEditing(null);
    const calendar = calendars.find((c) => c.path === calendarPath);
    if (calendar)
      await save({ ...calendar, events: calendar.events.filter((e) => e.uid !== event.uid) });
  };

  const newStart = () => {
    const start = new Date(selected);
    const hour = sameDay(selected, now) ? now.getHours() + 1 : 9;
    start.setHours(hour, 0, 0, 0);
    return start;
  };

  const menus = useMemo<MenuBarMenu[]>(
    () => [
      {
        label: 'File',
        entries: [
          { label: 'New Event', shortcut: '⌥⇧E', onSelect: () => startNew(newStart(), false) },
          { label: 'New Calendar', onSelect: () => void create('Calendar') },
        ],
      },
      {
        label: 'View',
        entries: [
          { label: 'Day', shortcut: '⌥1', checked: view === 'day', onSelect: () => setView('day') },
          {
            label: 'Week',
            shortcut: '⌥2',
            checked: view === 'week',
            onSelect: () => setView('week'),
          },
          {
            label: 'Month',
            shortcut: '⌥3',
            checked: view === 'month',
            onSelect: () => setView('month'),
          },
          { type: 'separator' },
          { label: 'Go to Today', shortcut: '⌥T', onSelect: () => setSelected(today) },
          { label: 'Next', shortcut: '⌥→', onSelect: () => move(1) },
          { label: 'Previous', shortcut: '⌥←', onSelect: () => move(-1) },
        ],
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view, selected, calendars, hidden],
  );
  useAppMenus(window.id, menus);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (editing || (event.target as HTMLElement).closest('input, textarea, select')) return;
    const code = event.code;
    if (event.altKey && code === 'Digit1') setView('day');
    else if (event.altKey && code === 'Digit2') setView('week');
    else if (event.altKey && code === 'Digit3') setView('month');
    else if (event.altKey && code === 'KeyT') setSelected(today);
    else if (event.altKey && code === 'ArrowRight') move(1);
    else if (event.altKey && code === 'ArrowLeft') move(-1);
    else if (event.altKey && event.shiftKey && code === 'KeyE') startNew(newStart(), false);
    else return;
    event.preventDefault();
  };

  const viewProps = {
    items,
    today,
    selected,
    hour12,
    onSelectDay: setSelected,
    onOpenDay: (day: Date) => {
      setSelected(day);
      setView('day');
    },
    onCreate: startNew,
    onEdit: (item: Shown) =>
      setEditing({ isNew: false, calendarPath: item.calendarPath, event: item.event }),
  };

  return (
    <div className={styles.calendar} onKeyDown={onKeyDown} tabIndex={-1}>
      <aside className={styles.sidebar}>
        <div
          className={styles.sidebarTop}
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) window.startDrag(event);
          }}
        />
        <MiniMonth
          selected={selected}
          today={today}
          busy={(day) => busyDays.has(day.getTime())}
          onSelect={setSelected}
        />
        <div className={styles.calendars}>
          <div className={styles.calendarsTitle}>Calendars</div>
          {calendars.map((calendar) => (
            <label key={calendar.path} className={styles.calendarRow}>
              <input
                type="checkbox"
                checked={!hidden.has(calendar.path)}
                style={{ accentColor: calendar.color }}
                onChange={() =>
                  setHidden((h) => {
                    const next = new Set(h);
                    if (next.has(calendar.path)) next.delete(calendar.path);
                    else next.add(calendar.path);
                    return next;
                  })
                }
              />
              {calendar.name}
            </label>
          ))}
        </div>
      </aside>
      <main className={styles.main}>
        <div
          className={styles.toolbar}
          onPointerDown={(event) => {
            if (!(event.target as HTMLElement).closest('button')) window.startDrag(event);
          }}
          onDoubleClick={(event) => {
            if (!(event.target as HTMLElement).closest('button')) window.toggleMaximize();
          }}
        >
          <h1>{title}</h1>
          <div className={styles.segmented} role="radiogroup" aria-label="View">
            {(['day', 'week', 'month'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={view === v}
                onClick={() => setView(v)}
              >
                {v === 'day' ? 'Day' : v === 'week' ? 'Week' : 'Month'}
              </button>
            ))}
          </div>
          <div className={styles.navigation}>
            <button type="button" aria-label="Previous" onClick={() => move(-1)}>
              <ChevronLeft size={16} />
            </button>
            <button type="button" className={styles.todayButton} onClick={() => setSelected(today)}>
              Today
            </button>
            <button type="button" aria-label="Next" onClick={() => move(1)}>
              <ChevronRight size={16} />
            </button>
          </div>
          <button
            type="button"
            className={styles.addButton}
            aria-label="New event"
            title="New Event"
            onClick={() => startNew(newStart(), false)}
          >
            <Plus size={16} />
          </button>
        </div>
        <div className={styles.view}>
          {view === 'month' ? (
            <MonthView {...viewProps} />
          ) : (
            <TimeGridView
              {...viewProps}
              days={
                view === 'week'
                  ? Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(selected), i))
                  : [startOfDay(selected)]
              }
            />
          )}
        </div>
      </main>
      <AnimatePresence>
        {editing && (
          <EventEditor
            key={editing.event.uid}
            state={editing}
            calendars={calendars}
            onSave={(event, path) => void saveEvent(event, path)}
            onDelete={() => void deleteEvent()}
            onClose={() => setEditing(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
