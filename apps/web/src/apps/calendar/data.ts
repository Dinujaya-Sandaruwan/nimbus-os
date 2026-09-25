/**
 * Calendars are the .ics files in ~/Calendar. They are read when they
 * change on disk and written back whenever an event is edited.
 */
import { useEffect, useMemo, useState } from 'react';

import { parseCalendar, serializeCalendar, type Calendar } from '@/lib/ics';
import { fs, useDirectory } from '@/system/fs';
import { join, stem } from '@/system/fs/paths';

export const CALENDAR_FOLDER = 'Calendar';
export const COLORS = ['#3b82f6', '#f97316', '#22c55e', '#a855f7', '#ef4444', '#eab308', '#14b8a6'];

export interface CalendarFile extends Calendar {
  path: string;
}

export function useCalendarFiles(home: string) {
  const folder = join(home, CALENDAR_FOLDER);
  const directory = useDirectory(folder);
  const [files, setFiles] = useState<Record<string, { mtime: number; calendar: Calendar }>>({});

  const entries = useMemo(
    () => directory.entries.filter((e) => e.type === 'file' && /\.ics$/i.test(e.name)),
    [directory.entries],
  );

  // A fresh system gets a first calendar.
  const refresh = directory.refresh;
  const empty = !directory.loading && entries.length === 0;
  useEffect(() => {
    if (!empty) return;
    void (async () => {
      await fs.mkdir(folder).catch(() => undefined);
      const path = join(folder, 'Personal.ics');
      if (!(await fs.stat(path))) {
        await fs.write(
          path,
          serializeCalendar({ name: 'Personal', color: COLORS[0] ?? '', events: [] }),
        );
      }
      refresh();
    })();
  }, [empty, folder, refresh]);

  useEffect(() => {
    let cancelled = false;
    for (const entry of entries) {
      if (files[entry.path]?.mtime === entry.mtime) continue;
      void fs.readText(entry.path).then(
        (text) => {
          if (cancelled) return;
          const calendar = parseCalendar(text, stem(entry.name));
          setFiles((f) => ({ ...f, [entry.path]: { mtime: entry.mtime, calendar } }));
        },
        () => undefined,
      );
    }
    return () => {
      cancelled = true;
    };
  }, [entries, files]);

  const calendars: CalendarFile[] = entries
    .map((entry, index) => {
      const known = files[entry.path];
      if (!known) return null;
      return {
        ...known.calendar,
        color: known.calendar.color || (COLORS[index % COLORS.length] ?? '#3b82f6'),
        path: entry.path,
      };
    })
    .filter((c): c is CalendarFile => c !== null)
    .sort((a, b) => a.name.localeCompare(b.name));

  const save = async (calendar: CalendarFile) => {
    const { path, ...data } = calendar;
    const entry = await fs.write(path, serializeCalendar(data));
    setFiles((f) => ({ ...f, [path]: { mtime: entry.mtime, calendar: data } }));
  };

  const create = async (name: string) => {
    const taken = new Set(entries.map((e) => e.name.toLowerCase()));
    let file = `${name}.ics`;
    for (let n = 2; taken.has(file.toLowerCase()); n++) file = `${name} ${n}.ics`;
    const calendar: CalendarFile = {
      name,
      color: COLORS[entries.length % COLORS.length] ?? '#3b82f6',
      events: [],
      path: join(folder, file),
    };
    await save(calendar);
    refresh();
    return calendar;
  };

  return { calendars, loading: directory.loading, save, create, folder };
}
