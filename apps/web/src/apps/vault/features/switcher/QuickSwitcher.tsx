import { CornerDownLeft, FilePlus2, FileText } from 'lucide-react';
import { useMemo, useState } from 'react';

import type { NoteFacts } from '../../shared/markdown/facts';
import type { VaultFile } from '../../shared/types';
import { Spinner } from '../../shared/ui';
import { Highlighted, Palette } from '../../shared/ui/Palette';
import styles from '../../shared/ui/Palette.module.css';
import { usePending } from '../../shared/ui/usePending';

import { canCreate, rankNotes } from './rank';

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
  const { pending, run } = usePending();

  const notes = useMemo(
    () => rankNotes(query, files.values(), facts, recents),
    [query, files, facts, recents],
  );
  const creatable = !listing && canCreate(query, notes);
  const count = notes.length + (creatable ? 1 : 0);
  const current = Math.min(picked, Math.max(0, count - 1));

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

  return (
    <Palette
      label="Open a note"
      placeholder="Find a note…"
      inputLabel="Note name"
      listLabel="Notes"
      query={query}
      onQueryChange={(next) => {
        setQuery(next);
        setPicked(0);
      }}
      count={count}
      current={current}
      onPick={setPicked}
      onChoose={choose}
      onClose={onClose}
      hint={
        <>
          <span>
            <CornerDownLeft size={11} /> Open
          </span>
          <span>⌘↵ New tab</span>
          <span>esc Close</span>
        </>
      }
    >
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
    </Palette>
  );
}
