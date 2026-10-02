import type { ReactNode } from 'react';

import styles from './FilterMenu.module.css';

/** One line of the filter drop-down or of a submenu. */
export type MenuEntry =
  | {
      kind: 'item';
      id: string;
      label: string;
      /** Shown before the label, e.g. a colour swatch. */
      icon?: ReactNode;
      checked?: boolean;
      disabled?: boolean;
      /** Work the item starts; a promise keeps the item spinning until it settles. */
      onSelect?: () => unknown;
      submenu?: MenuEntry[];
    }
  | { kind: 'separator' }
  | { kind: 'heading'; label: string };

/**
 * A run of menu entries. Items with a submenu open it beside them on
 * hover or click; `busy` names the item whose work is running, which
 * shows a spinner once `spinning`.
 */
export function MenuList({
  entries,
  busy,
  spinning,
  open,
  onOpen,
}: {
  entries: readonly MenuEntry[];
  busy: string | undefined;
  spinning: boolean;
  /** The id of the open submenu at this level and below, outermost first. */
  open: readonly string[];
  onOpen: (path: string[]) => void;
}) {
  const [here, ...deeper] = open;
  return (
    <>
      {entries.map((entry, index) => {
        if (entry.kind === 'separator')
          return <div key={`s${String(index)}`} className={styles.separator} role="separator" />;
        if (entry.kind === 'heading')
          return (
            <div key={`h${String(index)}`} className={styles.heading} role="presentation">
              {entry.label}
            </div>
          );
        const expanded = entry.submenu ? here === entry.id : undefined;
        return (
          <div key={entry.id} style={{ position: 'relative' }}>
            <button
              type="button"
              role={entry.submenu ? 'menuitem' : 'menuitemcheckbox'}
              className={styles.item}
              disabled={entry.disabled}
              aria-checked={entry.submenu ? undefined : Boolean(entry.checked)}
              aria-haspopup={entry.submenu ? 'menu' : undefined}
              aria-expanded={expanded}
              aria-busy={busy === entry.id || undefined}
              data-checked={(entry.submenu && entry.checked) || undefined}
              data-spinning={(spinning && busy === entry.id) || undefined}
              onMouseEnter={() => onOpen(entry.submenu && !entry.disabled ? [entry.id] : [])}
              onClick={() => {
                if (entry.submenu) onOpen(expanded ? [] : [entry.id]);
                else void entry.onSelect?.();
              }}
            >
              {entry.icon}
              <span className={styles.label}>{entry.label}</span>
              {entry.submenu && <span className={styles.chevron}>▸</span>}
            </button>
            {entry.submenu && expanded && (
              <div className={styles.submenu} role="menu" aria-label={entry.label}>
                <MenuList
                  entries={entry.submenu}
                  busy={busy}
                  spinning={spinning}
                  open={deeper}
                  onOpen={(path) => onOpen([entry.id, ...path])}
                />
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
