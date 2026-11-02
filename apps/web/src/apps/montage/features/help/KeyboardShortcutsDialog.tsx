/**
 * Help › Keyboard Shortcuts (Ctrl+Alt+K): every key the menus answer to,
 * by menu, with a search. Read from the menus themselves, so it can't go
 * out of date.
 */
import { useMemo, useState } from 'react';

import { shortcutGroups, type MontageMenu } from '../../shared/commands/shortcuts';
import { Dialog } from '../../shared/ui/Dialog';
import styles from './KeyboardShortcutsDialog.module.css';

export function KeyboardShortcutsDialog({
  onClose,
  menus,
}: {
  onClose: () => void;
  menus: MontageMenu[];
}) {
  const [query, setQuery] = useState('');
  const groups = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return shortcutGroups(menus)
      .map((group) => ({
        ...group,
        rows: group.rows.filter((row) => {
          const text = `${group.menu} ${row.command} ${row.keys.join(' ')}`.toLowerCase();
          return words.every((word) => text.includes(word));
        }),
      }))
      .filter((group) => group.rows.length > 0);
  }, [menus, query]);

  return (
    <Dialog
      title="Keyboard Shortcuts"
      onOk={onClose}
      onCancel={onClose}
      okLabel="Done"
      noCancel
      width={520}
    >
      <input
        className={styles.search}
        type="search"
        placeholder="Search commands or keys"
        aria-label="Search shortcuts"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
        }}
      />
      <div className={styles.list}>
        {groups.map((group) => (
          <section key={group.menu} aria-label={group.menu}>
            <h3 className={styles.menu}>{group.menu}</h3>
            {group.rows.map((row) => (
              <div key={row.command} className={styles.row}>
                <span className={styles.command}>{row.command}</span>
                <span className={styles.keys}>
                  {row.keys.map((keys) => (
                    <kbd key={keys} className={styles.key}>
                      {keys}
                    </kbd>
                  ))}
                </span>
              </div>
            ))}
          </section>
        ))}
        {groups.length === 0 && <p className={styles.empty}>No shortcuts match “{query}”.</p>}
      </div>
    </Dialog>
  );
}
