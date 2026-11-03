import { ChevronRight, HardDrive, House, Loader2, Lock, Trash2 } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { fs, type FileEntry } from '@/system/fs';
import { listingCache } from '@/system/fs/listing-cache';
import { basename, dirname, displayPath } from '@/system/fs/paths';
import { trashFilesDir } from '@/system/fs/trash';
import { isShut, lockedRootOf, useLocks } from '@/system/locks';
import { useContextMenu } from '@/shell/menu/context-menu';
import type { MenuEntry } from '@/shell/menu/types';

import {
  completeTo,
  crumbs,
  isFolder,
  matchFolders,
  resolveTyped,
  suggestionQuery,
} from './pathInput';
import styles from './PathBar.module.css';

/** Long enough that a quick answer never flashes a spinner. */
const PENDING_DELAY = 120;
/** Long enough not to list a folder for every letter typed. */
const SUGGEST_DELAY = 80;

export interface PathBarProps {
  path: string;
  home: string;
  editing: boolean;
  onEditingChange: (editing: boolean) => void;
  onNavigate: (path: string) => void;
  /** Goes to the folder holding a file and selects it. */
  onReveal: (path: string) => void;
  canDrop: (event: React.DragEvent) => boolean;
  onDrop: (event: React.DragEvent, dir: string) => void;
}

const ROOT_ICONS = {
  home: <House size={12} aria-hidden />,
  disk: <HardDrive size={12} aria-hidden />,
  trash: <Trash2 size={12} aria-hidden />,
};

const foldersOf = async (dir: string): Promise<FileEntry[]> =>
  listingCache.get(dir) ?? (await fs.list(dir));

/** The bottom of a Files window: click a folder on the way here, or click it to type a path. */
export function PathBar(props: PathBarProps) {
  return props.editing ? <PathInput {...props} /> : <PathCrumbs {...props} />;
}

function PathCrumbs({ path, home, onEditingChange, onNavigate, canDrop, onDrop }: PathBarProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [listing, setListing] = useState<string | null>(null);
  const trail = crumbs(path, home, trashFilesDir(home));

  // A deep folder keeps the end of its path in view, which is the part that says where you are.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element) element.scrollLeft = element.scrollWidth;
  }, [path]);

  const showFolders = async (event: React.MouseEvent<HTMLButtonElement>, dir: string) => {
    if (listing) return;
    const { left, top } = event.currentTarget.getBoundingClientRect();
    const point = { x: left, y: top };
    setListing(dir);
    let entries: MenuEntry[];
    try {
      const folders = (await foldersOf(dir))
        .filter(isFolder)
        .filter((entry) => !entry.name.startsWith('.'))
        .sort((a, b) =>
          a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }),
        );
      entries = folders.length
        ? folders.map((entry) => ({
            label: entry.name,
            icon: isShut(entry.path, home) ? <Lock size={13} aria-hidden /> : undefined,
            onSelect: () => onNavigate(entry.path),
          }))
        : [{ label: 'No folders inside', disabled: true }];
    } catch {
      entries = [{ label: "Can't open this folder", disabled: true }];
    }
    setListing(null);
    useContextMenu.getState().open(point, entries);
  };

  return (
    <div
      ref={scroller}
      className={styles.crumbs}
      role="navigation"
      aria-label="Folder path"
      onClick={(event) => {
        if (event.target === event.currentTarget) onEditingChange(true);
      }}
    >
      {trail.map((crumb, index) => {
        const last = index === trail.length - 1;
        return (
          <span key={crumb.path} className={styles.crumb} data-last={last || undefined}>
            <button
              type="button"
              className={styles.crumbName}
              data-drop-target={target === crumb.path || undefined}
              aria-current={last ? 'location' : undefined}
              title={last ? 'Click to type a path' : displayPath(crumb.path, home)}
              onClick={() => (last ? onEditingChange(true) : onNavigate(crumb.path))}
              onDragOver={(event) => {
                if (!canDrop(event)) return;
                event.preventDefault();
                setTarget(crumb.path);
              }}
              onDragLeave={() => setTarget(null)}
              onDrop={(event) => {
                setTarget(null);
                onDrop(event, crumb.path);
              }}
            >
              {crumb.root ? ROOT_ICONS[crumb.root] : null}
              <span className={styles.crumbLabel}>{crumb.label}</span>
            </button>
            <button
              type="button"
              className={styles.chevron}
              aria-label={`Folders in ${crumb.label}`}
              aria-haspopup="menu"
              aria-busy={listing === crumb.path || undefined}
              disabled={isShut(crumb.path, home)}
              onClick={(event) => void showFolders(event, crumb.path)}
            >
              {listing === crumb.path ? (
                <Loader2 size={11} className={styles.spin} aria-hidden />
              ) : (
                <ChevronRight size={11} aria-hidden />
              )}
            </button>
          </span>
        );
      })}
    </div>
  );
}

function initialText(path: string, home: string): string {
  const shown = displayPath(path, home);
  return shown.endsWith('/') ? shown : `${shown}/`;
}

function PathInput({ path, home, onEditingChange, onNavigate, onReveal }: PathBarProps) {
  const unlocked = useLocks((state) => state.unlocked);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(() => initialText(path, home));
  const [listing, setListing] = useState<{ dir: string; entries: FileEntry[] } | null>(null);
  const [highlight, setHighlight] = useState(-1);
  const [problem, setProblem] = useState<string | null>(null);
  const [going, setGoing] = useState(false);
  const goingRef = useRef(false);
  // Cancelling while a slow disk is still answering must not go there anyway.
  const cancelled = useRef(false);
  useEffect(() => {
    cancelled.current = false;
    return () => {
      cancelled.current = true;
    };
  }, []);

  useLayoutEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  const { dir, prefix } = suggestionQuery(text, path, home);
  const dirShut = isShut(dir, home, unlocked);

  useEffect(() => {
    if (dirShut) return;
    let stale = false;
    const timer = window.setTimeout(
      () => {
        foldersOf(dir).then(
          (entries) => {
            if (!stale) setListing({ dir, entries });
          },
          () => {
            if (!stale) setListing({ dir, entries: [] });
          },
        );
      },
      listingCache.get(dir) ? 0 : SUGGEST_DELAY,
    );
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [dir, dirShut]);

  const suggestions = !dirShut && listing?.dir === dir ? matchFolders(listing.entries, prefix) : [];
  // Nothing to suggest once the only match is what's already been typed in full.
  const shown = suggestions.length === 1 && suggestions[0]?.name === prefix ? [] : suggestions;

  const close = () => onEditingChange(false);

  const edit = (next: string) => {
    setText(next);
    setHighlight(-1);
    setProblem(null);
  };

  const go = async (raw: string) => {
    if (goingRef.current) return;
    const resolved = resolveTyped(raw, path, home);
    if (!resolved || resolved === path) {
      close();
      return;
    }
    // Asking about anything inside a shut folder would say what's in it, so ask for the password first.
    const root = lockedRootOf(resolved, home);
    if (root && isShut(resolved, home, unlocked)) {
      onNavigate(root);
      close();
      return;
    }
    goingRef.current = true;
    const spinner = window.setTimeout(() => setGoing(true), PENDING_DELAY);
    try {
      const entry = await fs.stat(resolved);
      if (cancelled.current) return;
      if (!entry) {
        setProblem(
          `Can't find “${basename(resolved) || resolved}” in ${displayPath(dirname(resolved), home)}`,
        );
        return;
      }
      if (isFolder(entry)) onNavigate(resolved);
      else onReveal(resolved);
      close();
    } catch {
      if (cancelled.current) return;
      setProblem(`Can't open ${displayPath(resolved, home)}`);
    } finally {
      window.clearTimeout(spinner);
      goingRef.current = false;
      setGoing(false);
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    // Files' own shortcuts mustn't act on what's being typed here.
    event.stopPropagation();
    const pick = shown[highlight] ?? null;
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      void go(pick ? completeTo(text, pick.name) : text);
    } else if (event.key === 'Tab') {
      event.preventDefault();
      const next = pick ?? shown[0];
      if (next) edit(completeTo(text, next.name));
    } else if (event.key === 'ArrowDown' && shown.length) {
      event.preventDefault();
      setHighlight((current) => (current + 1) % shown.length);
    } else if (event.key === 'ArrowUp' && shown.length) {
      event.preventDefault();
      setHighlight((current) => (current <= 0 ? shown.length - 1 : current - 1));
    }
  };

  return (
    <div className={styles.editor}>
      {shown.length > 0 && !problem ? (
        <ul className={styles.suggestions} role="listbox" aria-label="Folders">
          {shown.map((entry, index) => (
            <li key={entry.path} role="presentation">
              <button
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={index === highlight}
                className={styles.suggestion}
                // Keeps the field focused, or leaving it would cancel the typing.
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => void go(completeTo(text, entry.name))}
              >
                <span className={styles.crumbLabel}>{entry.name}</span>
                {isShut(entry.path, home, unlocked) ? <Lock size={11} aria-label="Locked" /> : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {problem ? (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      ) : null}
      <input
        ref={input}
        className={styles.input}
        data-problem={problem ? true : undefined}
        aria-label="Go to folder"
        aria-busy={going || undefined}
        spellCheck={false}
        autoComplete="off"
        autoCapitalize="off"
        value={text}
        onChange={(event) => edit(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={close}
      />
      {going ? (
        <Loader2 size={12} className={styles.inputSpinner} aria-label="Going there" />
      ) : null}
    </div>
  );
}
