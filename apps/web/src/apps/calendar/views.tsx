import { useEffect, useRef } from 'react';

import type { Occurrence } from '@/lib/ics';

import styles from './Calendar.module.css';
import {
  formatTime,
  layoutDay,
  monthGrid,
  onDay,
  sameDay,
  startOfDay,
  weekdayNames,
} from './dates';

export interface Shown extends Occurrence {
  color: string;
  calendarPath: string;
}

interface ViewProps {
  items: Shown[];
  today: Date;
  selected: Date;
  hour12: boolean;
  onSelectDay: (day: Date) => void;
  onOpenDay: (day: Date) => void;
  onCreate: (start: Date, allDay: boolean) => void;
  onEdit: (item: Shown) => void;
}

const HOUR = 48;
const MAX_CHIPS = 3;

function Chip({
  item,
  hour12,
  onEdit,
}: {
  item: Shown;
  hour12: boolean;
  onEdit: (item: Shown) => void;
}) {
  const allDay = item.event.allDay;
  return (
    <button
      type="button"
      className={styles.chip}
      data-all-day={allDay || undefined}
      style={{ '--event': item.color } as React.CSSProperties}
      title={item.event.title}
      onClick={(event) => {
        event.stopPropagation();
        onEdit(item);
      }}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {!allDay && <span className={styles.dot} />}
      <span className={styles.chipTitle}>{item.event.title || 'New Event'}</span>
      {!allDay && <time>{formatTime(item.start, hour12)}</time>}
    </button>
  );
}

export function MonthView({
  items,
  today,
  selected,
  hour12,
  onSelectDay,
  onOpenDay,
  onCreate,
  onEdit,
}: ViewProps) {
  const days = monthGrid(selected);
  const month = selected.getMonth();
  return (
    <div className={styles.month}>
      <div className={styles.weekdays}>
        {weekdayNames().map((name) => (
          <div key={name}>{name}</div>
        ))}
      </div>
      <div className={styles.monthGrid} role="grid" aria-label="Month">
        {days.map((day) => {
          const events = onDay(items, day) as Shown[];
          const hidden = events.length - MAX_CHIPS;
          return (
            <div
              key={day.getTime()}
              role="gridcell"
              aria-selected={sameDay(day, selected)}
              className={styles.dayCell}
              data-outside={day.getMonth() !== month || undefined}
              onClick={() => onSelectDay(day)}
              onDoubleClick={() => {
                const start = startOfDay(day);
                start.setHours(9);
                onCreate(start, false);
              }}
            >
              <span className={styles.dayNumber} data-today={sameDay(day, today) || undefined}>
                {day.getDate() === 1
                  ? day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
                  : day.getDate()}
              </span>
              {events.slice(0, hidden > 0 ? MAX_CHIPS - 1 : MAX_CHIPS).map((item) => (
                <Chip
                  key={`${item.event.uid}-${item.start.getTime()}`}
                  item={item}
                  hour12={hour12}
                  onEdit={onEdit}
                />
              ))}
              {hidden > 0 && (
                <button
                  type="button"
                  className={styles.more}
                  onClick={(event) => {
                    event.stopPropagation();
                    onOpenDay(day);
                  }}
                >
                  {hidden + 1} more
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function TimeGridView({
  days,
  items,
  today,
  selected,
  hour12,
  onSelectDay,
  onCreate,
  onEdit,
}: ViewProps & { days: Date[] }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const now = new Date();

  // Start the day at 7:30 rather than midnight.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = HOUR * 7.5;
  }, []);

  return (
    <div className={styles.timeGrid} style={{ '--days': days.length } as React.CSSProperties}>
      <div className={styles.columnsHeader}>
        <div className={styles.gutter} />
        {days.map((day) => (
          <button
            key={day.getTime()}
            type="button"
            className={styles.columnHeader}
            data-today={sameDay(day, today) || undefined}
            aria-pressed={sameDay(day, selected)}
            onClick={() => onSelectDay(day)}
          >
            <span>{day.toLocaleDateString(undefined, { weekday: 'short' })}</span>
            <strong>{day.getDate()}</strong>
          </button>
        ))}
      </div>
      <div className={styles.allDayRow}>
        <div className={styles.gutter}>all-day</div>
        {days.map((day) => (
          <div
            key={day.getTime()}
            className={styles.allDayCell}
            onDoubleClick={() => onCreate(startOfDay(day), true)}
          >
            {(onDay(items, day) as Shown[])
              .filter((item) => item.event.allDay)
              .map((item) => (
                <Chip
                  key={`${item.event.uid}-${item.start.getTime()}`}
                  item={item}
                  hour12={hour12}
                  onEdit={onEdit}
                />
              ))}
          </div>
        ))}
      </div>
      <div ref={scrollRef} className={styles.hours}>
        <div className={styles.hoursInner} style={{ height: HOUR * 24 }}>
          <div className={styles.gutter}>
            {Array.from({ length: 24 }, (_, hour) => (
              <span key={hour} style={{ top: hour * HOUR }}>
                {hour === 0 ? '' : formatTime(new Date(2026, 0, 1, hour), hour12)}
              </span>
            ))}
          </div>
          {days.map((day) => (
            <div
              key={day.getTime()}
              className={styles.dayColumn}
              data-today={sameDay(day, today) || undefined}
              onClick={(event) => {
                if (event.target !== event.currentTarget) return;
                const rect = event.currentTarget.getBoundingClientRect();
                const minutes = Math.floor(((event.clientY - rect.top) / HOUR) * 2) * 30;
                const start = startOfDay(day);
                start.setMinutes(minutes);
                onCreate(start, false);
              }}
            >
              {layoutDay(onDay(items, day), day).map((placed) => {
                const item = placed.occurrence as Shown;
                return (
                  <button
                    key={`${item.event.uid}-${item.start.getTime()}`}
                    type="button"
                    className={styles.block}
                    style={
                      {
                        '--event': item.color,
                        top: (placed.top / 60) * HOUR,
                        height: (placed.height / 60) * HOUR - 2,
                        left: `calc(${(placed.column / placed.columns) * 100}% + 2px)`,
                        width: `calc(${100 / placed.columns}% - 4px)`,
                      } as React.CSSProperties
                    }
                    onClick={() => onEdit(item)}
                  >
                    <strong>{item.event.title || 'New Event'}</strong>
                    <span>
                      {formatTime(item.start, hour12)}
                      {item.event.location && ` · ${item.event.location}`}
                    </span>
                  </button>
                );
              })}
              {sameDay(day, now) && (
                <div
                  className={styles.nowLine}
                  style={{ top: ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR }}
                />
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
