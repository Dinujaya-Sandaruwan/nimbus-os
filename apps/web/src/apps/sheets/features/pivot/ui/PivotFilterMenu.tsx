import { ChevronRight } from 'lucide-react';
import { useState } from 'react';

import { DialogButton } from '@/components/office/Dialog';
import dialog from '@/components/office/Dialog.module.css';
import { Check } from '@/components/office/DialogFields';
import { Popover } from '@/components/office/Popover';

import type { DateSystem } from '../../../shared/format/dates';
import type {
  PivotCache,
  PivotFilterType,
  PivotTable,
  PivotFieldOptions,
} from '../../../shared/model/pivot';
import type { CellValue } from '../../../shared/model/values';
import { BusyButton } from '../../../shared/ui/BusyButton';
import { useBusy } from '../../../shared/ui/useBusy';
import { fieldName } from '../definition';
import {
  clearFieldFilters,
  fieldFiltered,
  isLabelFilter,
  LABEL_FILTERS,
  setFieldFilter,
  VALUE_FILTERS,
} from '../filters';
import { compareItems, fieldItems, itemIn, itemKey } from '../items';
import { PivotFilterDialog } from './PivotFilterDialog';
import styles from './PivotFilterMenu.module.css';

const ALL = '(All)';

/**
 * The drop-down on a PivotTable field's button: sorting, Clear Filter,
 * Label Filters and Value Filters (each opening its dialog), and the
 * item list with search and (Select All). On a filter field it picks one
 * item or, with Select Multiple Items, several.
 */
export function PivotFilterMenu({
  cache,
  table,
  field,
  anchor,
  dateSystem = 1900,
  onChange,
  onClose,
}: {
  cache: PivotCache;
  table: PivotTable;
  field: number;
  anchor: HTMLElement;
  dateSystem?: DateSystem;
  onChange: (table: PivotTable) => unknown;
  onClose: () => void;
}) {
  const options = table.fields[field];
  const page = table.pages.includes(field);
  const [search, setSearch] = useState('');
  const [hidden, setHidden] = useState<CellValue[]>(options?.hidden ?? []);
  const [pageItem, setPageItem] = useState(options?.pageItem);
  const [multiple, setMultiple] = useState(options?.multipleItems ?? false);
  const [submenu, setSubmenu] = useState<'label' | 'value'>();
  const [filterType, setFilterType] = useState<PivotFilterType>();
  const [busy, run] = useBusy();
  if (!options) return null;

  const name = fieldName(cache, table, field);
  const items = [...fieldItems(cache, field, dateSystem).items].sort(compareItems);
  if (options.sort === 'descending') items.reverse();
  const lower = search.trim().toLowerCase();
  const shown = items.filter((item) => !lower || item.label.toLowerCase().includes(lower));
  const isShown = (value: CellValue) => !itemIn(hidden, value);
  const allShown = shown.every((item) => isShown(item.value));
  const someShown = shown.some((item) => isShown(item.value));

  const withField = (changes: Partial<PivotFieldOptions>): PivotTable => ({
    ...table,
    fields: table.fields.map((o, i) => (i === field ? { ...o, ...changes } : o)),
  });

  const finish = (next: PivotTable) =>
    run(async () => {
      await onChange(next);
      onClose();
    });

  const toggle = (value: CellValue, on: boolean) => {
    const key = itemKey(value);
    setHidden(on ? hidden.filter((h) => itemKey(h) !== key) : [...hidden, value]);
  };

  const selectAll = (on: boolean) => {
    const keys = new Set(shown.map((item) => itemKey(item.value)));
    const rest = hidden.filter((h) => !keys.has(itemKey(h)));
    setHidden(on ? rest : [...rest, ...shown.map((item) => item.value)]);
  };

  const ok = () => {
    // Searching then OK keeps only the matches, as Excel's search does.
    const finalHidden = lower
      ? items.filter((item) => !shown.includes(item) || !isShown(item.value)).map((i) => i.value)
      : hidden;
    if (page && !multiple) finish(withField({ pageItem, multipleItems: false, hidden: [] }));
    else finish(withField({ hidden: finalHidden, multipleItems: multiple, pageItem: undefined }));
  };

  if (filterType)
    return (
      <PivotFilterDialog
        cache={cache}
        table={table}
        field={field}
        type={filterType}
        filter={table.filters.find(
          (f) => f.field === field && isLabelFilter(f.type) === isLabelFilter(filterType),
        )}
        onOk={(filter) => finish(setFieldFilter(table, filter))}
        onCancel={onClose}
      />
    );

  const menuButton = (label: string, onClick: () => void, disabled = false) => (
    <button type="button" role="menuitem" disabled={disabled} onClick={onClick}>
      {label}
    </button>
  );

  const filterList = (kind: 'label' | 'value') => (
    <div
      className={styles.submenu}
      role="menu"
      aria-label={`${kind === 'label' ? 'Label' : 'Value'} Filters`}
    >
      {(kind === 'label' ? LABEL_FILTERS : VALUE_FILTERS).map((entry) =>
        menuButton(
          entry.label,
          () => setFilterType(entry.type),
          kind === 'value' && !table.data.length,
        ),
      )}
    </div>
  );

  return (
    <Popover anchor={anchor} onClose={onClose} label={`${name} filter`}>
      <div className={styles.menu} role="menu" aria-label={name}>
        {!page && (
          <>
            {menuButton('Sort A to Z', () =>
              finish(withField({ sort: 'ascending', sortBy: undefined })),
            )}
            {menuButton('Sort Z to A', () =>
              finish(withField({ sort: 'descending', sortBy: undefined })),
            )}
            <hr />
          </>
        )}
        {menuButton(
          `Clear Filter From "${name}"`,
          () => finish(clearFieldFilters(table, field)),
          !fieldFiltered(table, field),
        )}
        {!page &&
          (['label', 'value'] as const).map((kind) => (
            <div key={kind}>
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={submenu === kind}
                className={styles.parent}
                onClick={() => setSubmenu(submenu === kind ? undefined : kind)}
              >
                {kind === 'label' ? 'Label Filters' : 'Value Filters'}
                <ChevronRight size={12} aria-hidden />
              </button>
              {submenu === kind && filterList(kind)}
            </div>
          ))}
        <input
          className={`${dialog.input} ${styles.search}`}
          type="search"
          placeholder="Search"
          aria-label="Search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div className={styles.items} role="group" aria-label="Items">
          {page && !multiple ? (
            [{ label: ALL, value: undefined as CellValue | undefined }, ...shown].map((item) => (
              <button
                key={item.value === undefined ? 'all' : itemKey(item.value)}
                type="button"
                role="menuitemradio"
                aria-checked={
                  item.value === undefined
                    ? pageItem === undefined
                    : pageItem !== undefined && itemKey(pageItem) === itemKey(item.value)
                }
                className={styles.item}
                onClick={() => setPageItem(item.value ?? undefined)}
              >
                {item.label}
              </button>
            ))
          ) : (
            <>
              <Check
                label="(Select All)"
                checked={allShown ? true : someShown ? undefined : false}
                onChange={selectAll}
              />
              {shown.map((item) => (
                <Check
                  key={itemKey(item.value)}
                  label={item.label}
                  checked={isShown(item.value)}
                  onChange={(on) => toggle(item.value, on)}
                />
              ))}
            </>
          )}
        </div>
        {page && <Check label="Select Multiple Items" checked={multiple} onChange={setMultiple} />}
        <div className={styles.buttons}>
          <BusyButton primary busy={busy} disabled={!page && !someShown && !lower} onClick={ok}>
            OK
          </BusyButton>
          <DialogButton onClick={onClose}>Cancel</DialogButton>
        </div>
      </div>
    </Popover>
  );
}
