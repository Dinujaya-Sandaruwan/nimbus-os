import { useState } from 'react';

import { Dialog, DialogButton } from '@/components/office/Dialog';
import styles from '@/components/office/Dialog.module.css';
import { Check, Section } from '@/components/office/DialogFields';

import type { DateSystem } from '../../../shared/format/dates';
import { formatValue } from '../../../shared/format/numberFormat';
import { parseInput } from '../../../shared/format/parseInput';
import type { DateGroupBy, PivotCache } from '../../../shared/model/pivot';
import { BusyButton } from '../../../shared/ui/BusyButton';
import { useBusy } from '../../../shared/ui/useBusy';
import { DATE_UNITS, defaultGroupSpec, type GroupSpec } from '../group';
import { fieldKind } from '../items';

/** The dialog's first proposal: the field's grouping as it stands, or Excel's default. */
function initialSpec(cache: PivotCache, field: number): GroupSpec | undefined {
  const group = cache.fields[field]?.group;
  const base = group?.base ?? field;
  if (!group) return defaultGroupSpec(cache, base, fieldKind(cache, base) === 'date');
  const common = {
    start: group.start,
    end: group.end,
    autoStart: group.autoStart,
    autoEnd: group.autoEnd,
  };
  if (group.by === 'range') return { type: 'number', ...common, interval: group.interval };
  const units = cache.fields
    .filter((f) => f.group?.base === base && f.group.by !== 'range')
    .map((f) => f.group?.by as DateGroupBy);
  return { type: 'date', ...common, units, days: group.by === 'days' ? group.interval : 1 };
}

/**
 * Group Field's Grouping dialog: Starting at and Ending at, each with Auto,
 * and By, a step for numbers or the date units (with Number of days).
 * `onOk` answers an error to show, as "Cannot group that selection.".
 */
export function GroupingDialog({
  cache,
  field,
  dateSystem = 1900,
  onOk,
  onCancel,
}: {
  cache: PivotCache;
  field: number;
  dateSystem?: DateSystem;
  onOk: (spec: GroupSpec) => string | undefined | Promise<string | undefined>;
  onCancel: () => void;
}) {
  const [spec, setSpec] = useState(() => initialSpec(cache, field));
  const shown = (n: number) =>
    spec?.type === 'date'
      ? formatValue(n, 'm/d/yyyy', { dateSystem }).text
      : formatValue(n, 'General').text;
  const [startText, setStartText] = useState(() => (spec ? shown(spec.start) : ''));
  const [endText, setEndText] = useState(() => (spec ? shown(spec.end) : ''));
  const [byText, setByText] = useState(() =>
    String(spec?.type === 'number' ? spec.interval : (spec?.days ?? 1)),
  );
  const [error, setError] = useState<string>();
  const [busy, run] = useBusy();

  if (!spec)
    return (
      <Dialog title="Grouping" onOk={onCancel} onCancel={onCancel}>
        <p className={styles.note} role="alert">
          Cannot group that selection.
        </p>
      </Dialog>
    );

  const read = (text: string) => {
    const parsed = parseInput(text.trim(), { dateSystem });
    return 'value' in parsed && typeof parsed.value === 'number' ? parsed.value : undefined;
  };

  const ok = () => {
    const start = read(startText);
    const end = read(endText);
    const by = Number(byText);
    if (start === undefined || end === undefined || !(by > 0)) {
      setError('The number you entered is not valid.');
      return;
    }
    if (end <= start) {
      setError('The ending number must be greater than the starting number.');
      return;
    }
    if (spec.type === 'date' && !spec.units.length) {
      setError('Select at least one grouping type.');
      return;
    }
    const made: GroupSpec =
      spec.type === 'number'
        ? { ...spec, start, end, interval: by }
        : { ...spec, start, end, days: Math.round(by) };
    run(async () => {
      setError(await onOk(made));
    });
  };

  const onlyDays = spec.type === 'date' && spec.units.length === 1 && spec.units[0] === 'days';

  const toggleUnit = (unit: DateGroupBy, on: boolean) => {
    if (spec.type !== 'date') return;
    const units = DATE_UNITS.map((u) => u.id).filter((id) =>
      id === unit ? on : spec.units.includes(id),
    );
    setSpec({ ...spec, units });
  };

  return (
    <Dialog
      title="Grouping"
      onOk={ok}
      onCancel={onCancel}
      width={320}
      buttons={
        <>
          <BusyButton primary busy={busy} onClick={ok}>
            OK
          </BusyButton>
          <DialogButton onClick={onCancel}>Cancel</DialogButton>
        </>
      }
    >
      <Section title="Auto">
        <Check
          label="Starting at:"
          checked={spec.autoStart}
          onChange={(autoStart) => setSpec({ ...spec, autoStart })}
        />
        <input
          className={styles.input}
          aria-label="Starting at"
          value={startText}
          data-autofocus
          onChange={(event) => {
            setStartText(event.target.value);
            setSpec({ ...spec, autoStart: false });
          }}
        />
        <Check
          label="Ending at:"
          checked={spec.autoEnd}
          onChange={(autoEnd) => setSpec({ ...spec, autoEnd })}
        />
        <input
          className={styles.input}
          aria-label="Ending at"
          value={endText}
          onChange={(event) => {
            setEndText(event.target.value);
            setSpec({ ...spec, autoEnd: false });
          }}
        />
      </Section>
      <div>
        {spec.type === 'date' && (
          <div role="group" aria-label="By">
            {[...DATE_UNITS].reverse().map((unit) => (
              <Check
                key={unit.id}
                label={unit.label}
                checked={spec.units.includes(unit.id)}
                onChange={(on) => toggleUnit(unit.id, on)}
              />
            ))}
          </div>
        )}
        {(spec.type === 'number' || onlyDays) && (
          <input
            className={styles.input}
            aria-label={spec.type === 'number' ? 'By' : 'Number of days'}
            value={byText}
            onChange={(event) => setByText(event.target.value)}
          />
        )}
      </div>
      {error && (
        <p className={styles.note} role="alert">
          {error}
        </p>
      )}
    </Dialog>
  );
}
