import { CornerDownLeft, FilePlus2, FileText } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import type { NoteFacts } from '../../shared/markdown/facts';
import type { VaultFile } from '../../shared/types';
import { Spinner } from '../../shared/ui';
import { usePending } from '../../shared/ui/usePending';

import { canCreate, rankNotes } from './rank';
import styles from './QuickSwitcher.module.css';

interface QuickSwitcherProps {
  files: ReadonlyMap<string, VaultFile>;
  facts: ReadonlyMap<string, NoteFacts>;
  recents: readonly string[];
  /** Still finding notes, so a name not there yet may yet turn up. */
  listing: boolean;
  onOpen: (rel: string, newTab: boolean) => void;
  /** Creates a note and opens it; the switcher stays until that's done. */
  onCreate: (name: string) => Promise<unknown>;
  onClose: () => void;
}

function Highlighted({ text, positions }: { text: string; positions: number[] }) {
  if (!positions.length) return <>{text}</>;
  const marked = new Set(positions);
  const parts: ReactNode[] = [];
  let run = 0;
  for (let at = 1; at <= text.length; at++) {
    if (at === text.length || marked.has(at) !== marked.has(run)) {
      const part = text.slice(run, at);
      parts.push(marked.has(run) ? <mark key={run}>{part}</mark> : part);
      run = at;
    }
  }
  return <>{parts}</>;
}

/** Cmd+O: jump to any note by typing a few letters of its name. */
export function QuickSwitcher({
  files,
  facts,
  recents,
  listing,
  onOpen,
  onCreate,
  onClose,
}: QuickSwitcherProps) {
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const { pending, run } = usePending();

  const notes = useMemo(
    () => rankNotes(query, files.values(), facts, recents),
    [query, files, facts, recents],
  );
  const creatable = !listing && canCreate(query, notes);
  const count = notes.length + (creatable ? 1 : 0);
  const current = Math.min(picked, Math.max(0, count - 1));

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [current]);

  const choose = (index: number, newTab: boolean) => {
    const note = notes[index];
    if (note) {
      onOpen(note.rel, newTab);
      onClose();
    } else if (creatable) {
      run(async () => {
        await onCreate(query.trim());
        onClose();
      });
    }
  };

  const keyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!count) return;
      const by = event.key === 'ArrowDown' ? 1 : -1;
      setPicked((current + by + count) % count);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!event.nativeEvent.isComposing) choose(current, event.metaKey || event.ctrlKey);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  };

  return (
    <div className={styles.backdrop} onMouseDown={onClose}>
      <div
        className={styles.panel}
        role="dialog"
        aria-label="Open a note"
        onMouseDown={(event) => event.stopPropagation()}
        onKeyDown={keyDown}
      >
        <input
          className={styles.input}
          placeholder="Find a note…"
          aria-label="Note name"
          autoFocus
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPicked(0);
          }}
        />
        <ul ref={list} className={styles.list} role="listbox" aria-label="Notes">
          {notes.map((note, index) => (
            <li
              key={note.rel}
              role="option"
              aria-selected={index === current}
              className={`${styles.row} ${index === current ? styles.picked : ''}`}
              onMouseEnter={() => setPicked(index)}
              onClick={(event) => choose(index, event.metaKey || event.ctrlKey)}
            >
              <FileText size={14} className={styles.icon} />
              <span className={styles.title}>
                <Highlighted text={note.title} positions={note.positions} />
                {note.alias && <span className={styles.alias}>{note.alias}</span>}
              </span>
              {note.folder && <span className={styles.folder}>{note.folder}</span>}
            </li>
          ))}
          {creatable && (
            <li
              role="option"
              aria-selected={current === notes.length}
              aria-busy={pending}
              className={`${styles.row} ${current === notes.length ? styles.picked : ''}`}
              onMouseEnter={() => setPicked(notes.length)}
              onClick={() => choose(notes.length, false)}
            >
              {pending ? <Spinner size={14} /> : <FilePlus2 size={14} className={styles.icon} />}
              <span className={styles.title}>Create “{query.trim()}”</span>
            </li>
          )}
          {count === 0 && (
            <li className={styles.empty}>
              {listing ? (
                <>
                  <Spinner size={13} /> Still finding notes…
                </>
              ) : query.trim() ? (
                'No notes match'
              ) : (
                'No notes in this vault yet'
              )}
            </li>
          )}
        </ul>
        <div className={styles.hint}>
          <span>
            <CornerDownLeft size={11} /> Open
          </span>
          <span>⌘↵ New tab</span>
          <span>esc Close</span>
        </div>
      </div>
    </div>
  );
}
