import { ChevronDown, LoaderCircle } from 'lucide-react';
import { Fragment, useRef, useState, type DragEvent } from 'react';

import dialog from '@/components/office/Dialog.module.css';
import { Check } from '@/components/office/DialogFields';
import { Popover } from '@/components/office/Popover';
import { TaskPane } from '@/components/office/TaskPane';

import { VALUES_FIELD, type PivotCache, type PivotTable } from '../../../shared/model/pivot';
import { BusyButton } from '../../../shared/ui/BusyButton';
import { useBusy } from '../../../shared/ui/useBusy';
import {
  addField,
  fieldName,
  fieldUsed,
  moveField,
  removeField,
  toggleField,
  type AreaSlot,
  type PivotArea,
} from '../definition';
import { areaLength, areaMenu } from './areaMenu';
import styles from './PivotFieldsPane.module.css';

const AREAS: readonly { area: PivotArea; title: string }[] = [
  { area: 'pages', title: 'Filters' },
  { area: 'cols', title: 'Columns' },
  { area: 'rows', title: 'Rows' },
  { area: 'data', title: 'Values' },
];

/** What is being dragged: a field from the list, or a chip from an area. */
type Dragging = { field: number } | { slot: AreaSlot };

/**
 * The PivotTable Fields pane: tick fields into the report, drag them
 * between Filters, Columns, Rows and Values, and use each chip's menu.
 * Every change goes to `onChange` as the new definition; with Defer
 * Layout Update ticked, changes wait for Update.
 */
export function PivotFieldsPane({
  cache,
  table,
  onChange,
  onFieldSettings,
  onValueFieldSettings,
  onClose,
}: {
  cache: PivotCache;
  table: PivotTable;
  onChange: (table: PivotTable) => unknown;
  /** Field Settings… for a row, column or filter field. */
  onFieldSettings: (field: number) => void;
  /** Value Field Settings… for the value field at an index in `data`. */
  onValueFieldSettings: (index: number) => void;
  onClose: () => void;
}) {
  const [search, setSearch] = useState('');
  const [defer, setDefer] = useState(false);
  // Changes held back by Defer Layout Update, dropped if the table changes meanwhile.
  const [held, setHeld] = useState<{ base: PivotTable; table: PivotTable }>();
  const [menu, setMenu] = useState<{ slot: AreaSlot; anchor: HTMLElement }>();
  const [over, setOver] = useState<PivotArea>();
  const dragging = useRef<Dragging>(undefined);
  const [busy, run] = useBusy();
  const draft = held?.base === table ? held.table : undefined;
  const current = draft ?? table;

  const commit = (next: PivotTable) => {
    setHeld(undefined);
    run(() => onChange(next));
  };

  const apply = (next: PivotTable) => {
    if (next === current) return;
    if (defer) setHeld({ base: table, table: next });
    else commit(next);
  };

  const settings = (slot: AreaSlot) => {
    if (slot.area === 'data') onValueFieldSettings(slot.index);
    else {
      const field = current[slot.area][slot.index];
      if (field !== undefined) onFieldSettings(field);
    }
  };

  const slotName = (slot: AreaSlot) => {
    if (slot.area === 'data') return current.data[slot.index]?.name ?? '';
    const field = current[slot.area][slot.index] ?? 0;
    return field === VALUES_FIELD
      ? `Σ ${current.options.dataCaption}`
      : fieldName(cache, current, field);
  };

  const startDrag = (event: DragEvent, what: Dragging) => {
    dragging.current = what;
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', 'field' in what ? String(what.field) : what.slot.area);
  };

  const drop = (area: PivotArea, before?: number) => {
    const what = dragging.current;
    dragging.current = undefined;
    setOver(undefined);
    if (!what) return;
    let index = before ?? areaLength(current, area);
    if ('field' in what) {
      apply(addField(cache, current, what.field, area, index));
      return;
    }
    if (what.slot.area === area && what.slot.index < index) index--;
    if (what.slot.area === area && what.slot.index === index) return;
    apply(moveField(cache, current, what.slot, { area, index }));
  };

  const dropOnList = () => {
    const what = dragging.current;
    dragging.current = undefined;
    if (what && 'slot' in what) apply(removeField(current, what.slot));
  };

  const lower = search.trim().toLowerCase();
  const fields = cache.fields
    .map((field, index) => ({ name: field.name, index }))
    .filter((field) => !lower || field.name.toLowerCase().includes(lower));

  const footer = (
    <div className={styles.footer}>
      <Check
        label="Defer Layout Update"
        checked={defer}
        onChange={(checked) => {
          setDefer(checked);
          if (!checked && draft) commit(draft);
        }}
      />
      {defer ? (
        <BusyButton
          busy={busy}
          disabled={!draft}
          onClick={() => {
            if (draft) commit(draft);
          }}
        >
          Update
        </BusyButton>
      ) : (
        busy && (
          <span className={styles.updating} role="status">
            <LoaderCircle size={12} /> Updating…
          </span>
        )
      )}
    </div>
  );

  return (
    <TaskPane title="PivotTable Fields" onClose={onClose} footer={footer}>
      <div className={styles.content}>
        <p className={styles.caption}>Choose fields to add to report:</p>
        <input
          className={`${dialog.input} ${styles.search}`}
          type="search"
          placeholder="Search"
          aria-label="Search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <div
          className={styles.fields}
          role="group"
          aria-label="Fields"
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            dropOnList();
          }}
        >
          {fields.map((field) => (
            <div
              key={field.index}
              className={styles.field}
              draggable
              onDragStart={(event) => startDrag(event, { field: field.index })}
            >
              <Check
                label={field.name}
                checked={fieldUsed(current, field.index)}
                onChange={(checked) => apply(toggleField(cache, current, field.index, checked))}
              />
            </div>
          ))}
        </div>
        <p className={styles.caption}>Drag fields between areas below:</p>
        <div className={styles.areas}>
          {AREAS.map(({ area, title }) => (
            <div
              key={area}
              className={styles.area}
              data-over={over === area || undefined}
              onDragOver={(event) => {
                event.preventDefault();
                setOver(area);
              }}
              onDragLeave={() => setOver(undefined)}
              onDrop={(event) => {
                event.preventDefault();
                drop(area);
              }}
            >
              <div className={styles.areaTitle}>{title}</div>
              <ul className={styles.chips} aria-label={title}>
                {Array.from({ length: areaLength(current, area) }, (_, index) => {
                  const slot = { area, index };
                  return (
                    <li
                      key={`${area}-${String(index)}`}
                      draggable
                      onDragStart={(event) => startDrag(event, { slot })}
                      onDrop={(event) => {
                        event.preventDefault();
                        event.stopPropagation();
                        drop(area, index);
                      }}
                    >
                      <button
                        type="button"
                        className={styles.chip}
                        aria-haspopup="menu"
                        onClick={(event) => setMenu({ slot, anchor: event.currentTarget })}
                      >
                        {slotName(slot)}
                        <ChevronDown size={12} aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        {menu && (
          <Popover anchor={menu.anchor} onClose={() => setMenu(undefined)} label="Field menu">
            <div className={styles.menu} role="menu">
              {areaMenu(cache, current, menu.slot).map((command, index) =>
                command ? (
                  <button
                    key={command.label}
                    type="button"
                    role="menuitem"
                    disabled={command.disabled}
                    onClick={() => {
                      const result = command.run();
                      setMenu(undefined);
                      if (result === 'settings') settings(menu.slot);
                      else apply(result);
                    }}
                  >
                    {command.label}
                  </button>
                ) : (
                  <Fragment key={`rule-${String(index)}`}>
                    <hr />
                  </Fragment>
                ),
              )}
            </div>
          </Popover>
        )}
      </div>
    </TaskPane>
  );
}
