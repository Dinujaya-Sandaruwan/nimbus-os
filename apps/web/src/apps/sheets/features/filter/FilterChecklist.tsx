import { useEffect, useRef, useState } from 'react';

import { MONTH_NAMES, dayKey, type Checklist, type ChecklistSelection } from './checklist';
import {
  allTick,
  branchTick,
  daysUnder,
  tickAll,
  tickDays,
  tickValue,
  type Tick,
} from './checklistTicks';
import styles from './FilterMenu.module.css';

/** A checkbox that can show a tick filled in part. */
function TickBox({
  label,
  tick,
  onChange,
}: {
  label: string;
  tick: Tick;
  onChange: (on: boolean) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = tick === 'mixed';
  }, [tick]);
  return (
    <label className={styles.row}>
      <input
        ref={ref}
        type="checkbox"
        checked={tick === true}
        aria-checked={tick === 'mixed' ? 'mixed' : tick}
        onChange={(event) => onChange(event.target.checked)}
      />
      {label}
    </label>
  );
}

/**
 * The drop-down's checklist: (Select All), then the dates as a tree of
 * years, months and days, the other values, and (Blanks). While a search
 * runs, (Select All) reads (Select All Search Results).
 */
export function FilterChecklist({
  checklist,
  selection,
  searching,
  onChange,
}: {
  /** What to list: the column's checklist, or what the search matched. */
  checklist: Checklist;
  selection: ChecklistSelection;
  searching: boolean;
  onChange: (selection: ChecklistSelection) => void;
}) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const expanded = (key: string) => searching || open.has(key);
  const twisty = (key: string, label: string) => (
    <button
      type="button"
      className={styles.twisty}
      aria-label={`${expanded(key) ? 'Collapse' : 'Expand'} ${label}`}
      aria-expanded={expanded(key)}
      onClick={() =>
        setOpen((current) => {
          const next = new Set(current);
          if (next.has(key)) next.delete(key);
          else next.add(key);
          return next;
        })
      }
    >
      {expanded(key) ? '▾' : '▸'}
    </button>
  );

  return (
    <div className={styles.list} role="group" aria-label="Filter values">
      <TickBox
        label={searching ? '(Select All Search Results)' : '(Select All)'}
        tick={allTick(checklist, selection)}
        onChange={(on) => onChange(tickAll(checklist, selection, on))}
      />
      {checklist.dates.map((year) => (
        <div key={year.year}>
          <div className={styles.row}>
            {twisty(String(year.year), String(year.year))}
            <TickBox
              label={String(year.year)}
              tick={branchTick(selection, year)}
              onChange={(on) => onChange(tickDays(selection, daysUnder(year), on))}
            />
          </div>
          {expanded(String(year.year)) &&
            year.months.map((month) => {
              const key = `${String(year.year)}-${String(month.month)}`;
              const name = MONTH_NAMES[month.month - 1] ?? '';
              return (
                <div key={key} style={{ paddingLeft: 20 }}>
                  <div className={styles.row}>
                    {twisty(key, `${name} ${String(year.year)}`)}
                    <TickBox
                      label={name}
                      tick={branchTick(selection, year, month)}
                      onChange={(on) => onChange(tickDays(selection, daysUnder(year, month), on))}
                    />
                  </div>
                  {expanded(key) &&
                    month.days.map((day) => {
                      const dayId = dayKey(year.year, month.month, day);
                      return (
                        <div key={dayId} style={{ paddingLeft: 40 }}>
                          <TickBox
                            label={String(day).padStart(2, '0')}
                            tick={selection.days.has(dayId)}
                            onChange={(on) => onChange(tickDays(selection, [dayId], on))}
                          />
                        </div>
                      );
                    })}
                </div>
              );
            })}
        </div>
      ))}
      {checklist.values.map((item) => (
        <TickBox
          key={item.text}
          label={item.text}
          tick={selection.values.has(item.text.toLowerCase())}
          onChange={(on) => onChange(tickValue(selection, item.text, on))}
        />
      ))}
      {checklist.blanks && (
        <TickBox
          label="(Blanks)"
          tick={selection.blank}
          onChange={(on) => onChange({ ...selection, blank: on })}
        />
      )}
    </div>
  );
}
