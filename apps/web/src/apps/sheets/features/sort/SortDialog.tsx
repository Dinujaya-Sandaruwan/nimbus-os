import { ChevronDown, ChevronUp, Copy, Plus, X } from 'lucide-react';
import { useState } from 'react';

import type { ColorTheme } from '@/components/office/color';
import { Dialog } from '@/components/office/Dialog';
import { Check } from '@/components/office/DialogFields';

import type { RangeRef } from '../../shared/model/address';
import { MAX_SORT_LEVELS, type SortState } from '../../shared/model/sort';
import type { Color } from '../../shared/model/styles';

import { CustomListsDialog } from './CustomListsDialog';
import {
  blankLevel,
  checkLevels,
  levelsFromState,
  stateFromLevels,
  type LevelDraft,
  type SortKey,
} from './levels';
import { PendingButton } from './PendingButton';
import { dataRange } from './quickSort';
import type { CellIcon } from './sort';
import styles from './SortDialog.module.css';
import { SortLevel } from './SortLevel';
import { SortOptionsDialog, type SortChoices } from './SortOptionsDialog';
import { usePending } from './usePending';

export interface SortDialogProps {
  /** The range sorted, its header row (or column) included. */
  range: RangeRef;
  /** Whether the range starts with a header, as guessed from the sheet. */
  header: boolean;
  /** A table's or AutoFilter's header, which My data has headers can't turn off. */
  headerFixed?: boolean;
  /** The sort last made, which the dialog reopens on when it sorted the same data. */
  initial?: SortState;
  /** The keys to offer, with or without a header, by column or (left to right) by row. */
  keysFor: (header: boolean, byColumns: boolean) => SortKey[];
  /** The fill or font colours along a key within `data`. */
  colorsFor: (
    line: number,
    sortOn: 'cellColor' | 'fontColor',
    data: RangeRef,
    byColumns: boolean,
  ) => (Color | null)[];
  /** The conditional formatting icons along a key within `data`. */
  iconsFor?: (line: number, data: RangeRef, byColumns: boolean) => CellIcon[];
  theme: ColorTheme;
  /** The custom lists people have added. */
  customLists: readonly (readonly string[])[];
  onCustomListsChange: (lists: string[][]) => void;
  /** Import list from cells, for Custom Lists. */
  importList?: (reference: string) => string[] | { error: string };
  /** Sorts; it may return a promise while the sort runs, and the OK button spins. */
  onSort: (state: SortState) => unknown;
  onCancel: () => void;
}

interface Level extends LevelDraft {
  id: number;
}

let nextId = 1;
const withId = (level: LevelDraft): Level => ({ ...level, id: nextId++ });

/**
 * Data > Sort: levels of Column, Sort On and Order, with Add, Delete and
 * Copy Level, the move arrows, Options and My data has headers. OK hands
 * back the sort; Excel's checks for a missing or doubled key run first.
 */
export function SortDialog(props: SortDialogProps) {
  const { range, headerFixed, initial, theme } = props;
  const [choices, setChoices] = useState<SortChoices>({
    caseSensitive: initial?.caseSensitive ?? false,
    byColumns: initial?.byColumns ?? false,
  });
  const { byColumns } = choices;
  const [header, setHeader] = useState(props.header);
  const [levels, setLevels] = useState<Level[]>(() =>
    levelsFromState(initial, dataRange({ range, header: props.header }, byColumns)).map(withId),
  );
  const [selected, setSelected] = useState(0);
  const [error, setError] = useState<string>();
  const [dialog, setDialog] = useState<'options' | { list: number }>();

  const keys = props.keysFor(header, byColumns);
  const data = dataRange({ range, header }, byColumns);
  const colorsFor = (level: LevelDraft): (Color | null)[] =>
    level.line !== null && (level.sortOn === 'cellColor' || level.sortOn === 'fontColor')
      ? props.colorsFor(level.line, level.sortOn, data, byColumns)
      : [];
  const iconsFor = (level: LevelDraft): CellIcon[] =>
    level.line !== null && level.sortOn === 'icon'
      ? (props.iconsFor?.(level.line, data, byColumns) ?? [])
      : [];

  const change = (index: number, next: LevelDraft) => {
    const old = levels[index];
    const level = { ...next };
    // A new key or Sort On starts on the first colour or icon along the key, as in Excel.
    if (old && (old.line !== level.line || old.sortOn !== level.sortOn)) {
      if (level.sortOn === 'cellColor' || level.sortOn === 'fontColor')
        level.color = colorsFor(level)[0] ?? null;
      if (level.sortOn === 'icon') {
        const icon = iconsFor(level)[0];
        level.iconSet = icon?.iconSet ?? '3TrafficLights1';
        if (icon) level.iconId = icon.iconId;
        else delete level.iconId;
      }
    }
    setLevels(levels.map((item, i) => (i === index ? { ...level, id: item.id } : item)));
    setError(undefined);
  };

  const full = levels.length >= MAX_SORT_LEVELS;
  const current = levels[selected];
  const insert = (level: LevelDraft) => {
    const at = Math.min(selected + 1, levels.length);
    setLevels([...levels.slice(0, at), withId(level), ...levels.slice(at)]);
    setSelected(at);
  };
  const remove = () => {
    setLevels(levels.filter((_, i) => i !== selected));
    setSelected(Math.max(0, Math.min(selected, levels.length - 2)));
    setError(undefined);
  };
  const move = (by: -1 | 1) => {
    const to = selected + by;
    const a = levels[selected];
    const b = levels[to];
    if (!a || !b) return;
    const next = [...levels];
    next[selected] = b;
    next[to] = a;
    setLevels(next);
    setSelected(to);
  };

  const { run, pending, spinning } = usePending(() => {
    if (!levels.length) {
      props.onCancel();
      return;
    }
    const problem = checkLevels(levels, keys);
    if (problem) {
      setError(problem);
      return;
    }
    return props.onSort(stateFromLevels(levels, range, { header, ...choices }));
  });

  const options = (next: SortChoices) => {
    setDialog(undefined);
    if (next.byColumns !== byColumns) {
      // Turning the sort on its side changes every key from a column to a row.
      setLevels([withId(blankLevel())]);
      setSelected(0);
      if (next.byColumns) setHeader(false);
      else setHeader(props.header);
    }
    setChoices(next);
    setError(undefined);
  };

  const listLevel = typeof dialog === 'object' ? levels[dialog.list] : undefined;

  return (
    <>
      <Dialog
        title="Sort"
        width={640}
        onOk={run}
        onCancel={props.onCancel}
        buttons={
          <>
            <PendingButton primary pending={pending} spinning={spinning} onClick={run}>
              OK
            </PendingButton>
            <PendingButton
              pending={false}
              spinning={false}
              disabled={pending}
              onClick={props.onCancel}
            >
              Cancel
            </PendingButton>
          </>
        }
      >
        <div className={styles.toolbar}>
          <button
            type="button"
            className={styles.tool}
            disabled={full}
            onClick={() => insert(blankLevel())}
          >
            <Plus size={12} aria-hidden="true" /> Add Level
          </button>
          <button type="button" className={styles.tool} disabled={!current} onClick={remove}>
            <X size={12} aria-hidden="true" /> Delete Level
          </button>
          <button
            type="button"
            className={styles.tool}
            disabled={!current || full}
            onClick={() => current && insert(current)}
          >
            <Copy size={12} aria-hidden="true" /> Copy Level
          </button>
          <button
            type="button"
            className={styles.tool}
            aria-label="Move Up"
            disabled={selected <= 0}
            onClick={() => move(-1)}
          >
            <ChevronUp size={14} aria-hidden="true" />
          </button>
          <button
            type="button"
            className={styles.tool}
            aria-label="Move Down"
            disabled={selected >= levels.length - 1}
            onClick={() => move(1)}
          >
            <ChevronDown size={14} aria-hidden="true" />
          </button>
          <button type="button" className={styles.tool} onClick={() => setDialog('options')}>
            Options…
          </button>
          <span className={styles.headers}>
            <Check
              label="My data has headers"
              checked={header}
              disabled={headerFixed || byColumns}
              onChange={(checked) => {
                setHeader(checked);
                setError(undefined);
              }}
            />
          </span>
        </div>
        <div className={styles.levels}>
          {levels.map((level, i) => (
            <SortLevel
              key={level.id}
              name={i === 0 ? 'Sort by' : 'Then by'}
              level={level}
              keys={keys}
              byColumns={byColumns}
              selected={i === selected}
              colors={colorsFor(level)}
              icons={iconsFor(level)}
              theme={theme}
              onSelect={() => setSelected(i)}
              onChange={(next) => change(i, next)}
              onCustomList={() => setDialog({ list: i })}
            />
          ))}
        </div>
        {error && (
          <div className={styles.error} role="alert">
            {error}
          </div>
        )}
      </Dialog>
      {dialog === 'options' && (
        <SortOptionsDialog initial={choices} onOk={options} onCancel={() => setDialog(undefined)} />
      )}
      {typeof dialog === 'object' && listLevel && (
        <CustomListsDialog
          lists={props.customLists}
          selected={listLevel.customList}
          onListsChange={props.onCustomListsChange}
          importFrom={props.importList}
          onOk={(list) => {
            setDialog(undefined);
            if (list) change(dialog.list, { ...listLevel, customList: list, descending: false });
          }}
          onCancel={() => setDialog(undefined)}
        />
      )}
    </>
  );
}
