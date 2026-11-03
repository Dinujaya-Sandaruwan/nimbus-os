/** The side panels both readers share: contents and search. */
import { Search, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

import styles from '../panels.module.css';
import { IconButton, Spinner } from '../ui';
import { useDelayed } from '../usePending';

export function Sidebar({
  side = 'left',
  title,
  onClose,
  tabs,
  children,
  footer,
}: {
  side?: 'left' | 'right';
  title: string;
  onClose: () => void;
  tabs?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <aside className={styles.sidebar} data-side={side} aria-label={title}>
      <div className={styles.panelHeader}>
        <span>{title}</span>
        <IconButton label={`Close ${title}`} onClick={onClose}>
          <X size={15} />
        </IconButton>
      </div>
      {tabs && <div className={styles.panelTabs}>{tabs}</div>}
      {children}
      {footer && <div className={styles.panelFooter}>{footer}</div>}
    </aside>
  );
}

export interface OutlineRow {
  id: string;
  label: string;
  depth: number;
}

export function ContentsList({
  rows,
  current,
  pending,
  empty,
  onSelect,
}: {
  rows: OutlineRow[];
  current: string | null;
  pending?: string | null;
  empty: string;
  onSelect: (id: string) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const showPending = useDelayed(Boolean(pending));
  useEffect(() => {
    const node = scroller.current?.querySelector('[aria-current="true"]');
    node?.scrollIntoView({ block: 'center' });
  }, [current]);
  if (rows.length === 0) return <div className={styles.panelEmpty}>{empty}</div>;
  return (
    <div className={styles.panelScroll} ref={scroller}>
      {rows.map((row) => (
        <button
          key={row.id}
          type="button"
          className={styles.tocItem}
          data-depth={Math.min(row.depth, 3)}
          style={{ '--depth': Math.min(row.depth, 3) } as React.CSSProperties}
          aria-current={row.id === current}
          onClick={() => {
            onSelect(row.id);
          }}
        >
          {row.label}
          {showPending && pending === row.id && (
            <span className={styles.rowSpinner}>
              <Spinner size={13} />
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export interface SearchRow {
  id: string;
  group: string;
  before: string;
  match: string;
  after: string;
}

export function SearchPanel({
  query,
  onQuery,
  rows,
  searching,
  progress,
  active,
  onSelect,
  onClose,
  scope,
}: {
  query: string;
  onQuery: (query: string) => void;
  rows: SearchRow[];
  searching: boolean;
  /** How far through the book, from 0 to 1. */
  progress: number;
  active: string | null;
  onSelect: (row: SearchRow) => void;
  onClose: () => void;
  scope: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const showSpinner = useDelayed(searching);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const hasQuery = query.trim().length > 0;
  return (
    <Sidebar side="right" title="Search" onClose={onClose}>
      <label className={styles.searchField}>
        <Search size={14} />
        <input
          ref={input}
          type="text"
          value={query}
          placeholder={`Search this ${scope}`}
          spellCheck={false}
          aria-label={`Search this ${scope}`}
          onChange={(event) => {
            onQuery(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation();
              onClose();
            }
          }}
        />
      </label>
      {hasQuery && (
        <div className={styles.searchStatus} aria-live="polite">
          {showSpinner && <Spinner size={12} />}
          <span>
            {searching
              ? `${String(rows.length)} found, ${String(Math.round(progress * 100))}% searched`
              : rows.length === 0
                ? 'No matches'
                : `${String(rows.length)} ${rows.length === 1 ? 'match' : 'matches'}`}
          </span>
        </div>
      )}
      {!hasQuery && (
        <div className={styles.panelEmpty}>Words or phrases, in any case and with or without accents.</div>
      )}
      <div className={styles.panelScroll}>
        {rows.map((row, index) => {
          const heading = row.group !== rows[index - 1]?.group ? row.group : null;
          return (
            <div key={row.id}>
              {heading && <div className={styles.resultGroup}>{heading}</div>}
              <button
                type="button"
                className={styles.result}
                aria-current={row.id === active}
                onClick={() => {
                  onSelect(row);
                }}
              >
                {row.before}
                <mark>{row.match}</mark>
                {row.after}
              </button>
            </div>
          );
        })}
      </div>
    </Sidebar>
  );
}
