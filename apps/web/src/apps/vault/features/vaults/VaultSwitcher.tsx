import { CornerDownLeft, FolderOpen, Vault, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { displayPath, dirname } from '@/system/fs/paths';

import { fuzzyMatch } from '../../shared/fuzzy';
import type { VaultIo } from '../../shared/types';
import { Spinner } from '../../shared/ui';
import { Highlighted, Palette } from '../../shared/ui/Palette';
import palette from '../../shared/ui/Palette.module.css';
import { usePending } from '../../shared/ui/usePending';

import { folderName } from './folders';
import { FolderBrowser } from './FolderBrowser';
import { forgetVault, loadRecentVaults } from './recents';
import styles from './VaultSwitcher.module.css';

interface VaultSwitcherProps {
  /** The vault this window has open. */
  root: string;
  home: string;
  io: Pick<VaultIo, 'list' | 'stat'>;
  /** Saves what's open here and swaps this window over; the box stays until that's done. */
  onOpen: (path: string) => Promise<void>;
  onClose: () => void;
}

/** Picks which vault this window shows: one opened lately, or any folder on the disk. */
export function VaultSwitcher({ root, home, io, onOpen, onClose }: VaultSwitcherProps) {
  const [browsing, setBrowsing] = useState(false);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState(0);
  const [opening, setOpening] = useState<string | null>(null);
  const [recents, setRecents] = useState(() => loadRecentVaults().filter((path) => path !== root));
  const [missing, setMissing] = useState<ReadonlySet<string>>(new Set());
  const { run } = usePending();

  useEffect(() => {
    let stale = false;
    void Promise.all(
      loadRecentVaults().map((path) =>
        io.stat(path).then(
          (entry) => (entry ? null : path),
          () => null,
        ),
      ),
    ).then((gone) => {
      if (!stale) setMissing(new Set(gone.filter((path) => path !== null)));
    });
    return () => {
      stale = true;
    };
  }, [io]);

  const rows = useMemo(() => {
    const found = recents.flatMap((path) => {
      const name = folderName(path);
      const match = fuzzyMatch(query, name);
      return match ? [{ path, name, positions: match.positions, score: match.score }] : [];
    });
    return query.trim() ? found.sort((a, b) => b.score - a.score) : found;
  }, [recents, query]);
  const count = rows.length + 1;
  const current = Math.min(picked, count - 1);

  const choose = (index: number) => {
    const row = rows[index];
    if (!row) {
      setBrowsing(true);
      return;
    }
    setOpening(row.path);
    run(async () => {
      await onOpen(row.path);
      onClose();
    });
  };

  const forget = (path: string) => {
    forgetVault(path);
    setRecents((list) => list.filter((other) => other !== path));
  };

  if (browsing) {
    return (
      <FolderBrowser
        start={dirname(root)}
        root={root}
        home={home}
        io={io}
        onBack={() => setBrowsing(false)}
        onOpen={onOpen}
        onClose={onClose}
      />
    );
  }

  return (
    <Palette
      label="Open another vault"
      placeholder="Find a recent vault…"
      inputLabel="Vault name"
      listLabel="Recent vaults"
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
          <span>esc Close</span>
          <span className={styles.replaces}>
            Opens here in place of “{folderName(root)}”, after saving it
          </span>
        </>
      }
    >
      {rows.map((row, index) => (
        <li
          key={row.path}
          role="option"
          aria-selected={index === current}
          aria-busy={opening === row.path}
          className={`${palette.row} ${styles.recent} ${index === current ? palette.picked : ''}`}
          onMouseMove={() => setPicked(index)}
          onClick={() => choose(index)}
        >
          {opening === row.path ? (
            <Spinner size={14} />
          ) : (
            <Vault size={14} className={palette.icon} />
          )}
          <span className={palette.title}>
            <Highlighted text={row.name} positions={row.positions} />
          </span>
          <span className={palette.folder} title={row.path}>
            {missing.has(row.path) ? 'Not found' : displayPath(row.path, home)}
          </span>
          <button
            type="button"
            className={styles.forget}
            aria-label={`Remove ${row.name} from this list`}
            title="Remove from this list"
            onClick={(event) => {
              event.stopPropagation();
              forget(row.path);
            }}
          >
            <X size={12} />
          </button>
        </li>
      ))}
      <li
        role="option"
        aria-selected={current === rows.length}
        className={`${palette.row} ${current === rows.length ? palette.picked : ''}`}
        onMouseMove={() => setPicked(rows.length)}
        onClick={() => choose(rows.length)}
      >
        <FolderOpen size={14} className={palette.icon} />
        <span className={palette.title}>Choose Folder…</span>
      </li>
    </Palette>
  );
}
