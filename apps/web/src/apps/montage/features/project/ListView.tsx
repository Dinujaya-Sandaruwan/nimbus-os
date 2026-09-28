/** The Project panel's list view: a row per item with its metadata columns. */
import { ChevronDown, ChevronRight, ArrowDown, ArrowUp } from 'lucide-react';

import { labelColor } from '../../shared/model/labels';
import type { Id } from '../../shared/model/types';
import { useMontage } from '../../shared/store/store';
import { cellText, COLUMNS } from './columns';
import { NameField } from './NameField';
import { useProjectPrefs } from './prefs';
import styles from './Project.module.css';
import { Thumbnail } from './Thumbnail';
import { itemHandlers, type ViewProps } from './views';

interface Props extends ViewProps {
  expanded: ReadonlySet<Id>;
  onToggle: (id: Id) => void;
}

const INDENT = 14;
const TEMPLATE = COLUMNS.map((c) => `${String(c.width)}px`).join(' ');

export function ListView({
  rows,
  offline,
  selected,
  dropTarget,
  events,
  expanded,
  onToggle,
}: Props) {
  const project = useMontage((s) => s.project);
  const sort = useProjectPrefs((s) => s.sort);
  const setSort = useProjectPrefs((s) => s.setSort);

  return (
    <div className={styles.list} role="grid" aria-label="Project items" aria-multiselectable>
      <div className={styles.head} role="row" style={{ gridTemplateColumns: TEMPLATE }}>
        {COLUMNS.map((column) => {
          const sorted = sort.column === column.id;
          return (
            <button
              key={column.id}
              type="button"
              role="columnheader"
              className={styles.headCell}
              data-numeric={column.numeric || undefined}
              aria-sort={sorted ? (sort.descending ? 'descending' : 'ascending') : undefined}
              onClick={() => {
                setSort({ column: column.id, descending: sorted && !sort.descending });
              }}
            >
              <span>{column.label}</span>
              {sorted && (sort.descending ? <ArrowDown size={11} /> : <ArrowUp size={11} />)}
            </button>
          );
        })}
      </div>
      {rows.map(({ item, depth }) => {
        const isOffline = offline.has(item.id);
        return (
          <div
            key={item.id}
            role="row"
            className={styles.row}
            style={{ gridTemplateColumns: TEMPLATE }}
            aria-selected={selected.has(item.id)}
            data-drop={dropTarget === item.id || undefined}
            data-item-id={item.id}
            {...itemHandlers(item, events)}
          >
            {COLUMNS.map((column) =>
              column.id === 'name' ? (
                <div key="name" role="gridcell" className={styles.nameCell}>
                  <span style={{ width: depth * INDENT }} className={styles.indent} />
                  {item.kind === 'bin' ? (
                    <button
                      type="button"
                      className={styles.twirl}
                      aria-label={expanded.has(item.id) ? 'Collapse' : 'Expand'}
                      onPointerDown={(event) => {
                        event.stopPropagation();
                      }}
                      onClick={(event) => {
                        event.stopPropagation();
                        onToggle(item.id);
                      }}
                      onDoubleClick={(event) => {
                        event.stopPropagation();
                      }}
                    >
                      {expanded.has(item.id) ? (
                        <ChevronDown size={12} />
                      ) : (
                        <ChevronRight size={12} />
                      )}
                    </button>
                  ) : (
                    <span className={styles.twirl} />
                  )}
                  <span className={styles.swatch} style={{ background: labelColor(item.label) }} />
                  <Thumbnail item={item} time={0} width={28} height={16} offline={isOffline} />
                  <NameField item={item} offline={isOffline} />
                </div>
              ) : (
                <div
                  key={column.id}
                  role="gridcell"
                  className={styles.cell}
                  data-numeric={column.numeric || undefined}
                >
                  {cellText(project, item, column.id)}
                </div>
              ),
            )}
          </div>
        );
      })}
    </div>
  );
}
