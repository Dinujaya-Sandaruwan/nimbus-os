import {
  Bold,
  CheckSquare,
  Code,
  Eye,
  Heading,
  Italic,
  List,
  Pencil,
  Search,
  SquarePen,
  Strikethrough,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { AppProps } from '@/apps/types';
import { useLatest } from '@/hooks/useLatest';
import { Markdown } from '@/lib/markdown/Markdown';
import { toggleCheckbox } from '@/lib/markdown/parse';
import { openContextMenu } from '@/shell/menu/context-menu';
import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';
import { useCloseGuard, useWindow } from '@/shell/window/WindowContext';
import { useSessionStore } from '@/stores/session';
import { fs, useDirectory } from '@/system/fs';
import { trash } from '@/system/fs/operations';
import { basename, dirname, join } from '@/system/fs/paths';
import { launchApp } from '@/system/launch';
import { openUrl } from '@/system/open';

import {
  applyFormat,
  fileNameFor,
  groupLabel,
  isNoteFile,
  NOTES_FOLDER,
  snippetOf,
  titleOf,
  UNTITLED,
} from './model';
import styles from './Notes.module.css';

const SAVE_DELAY = 500;

/** The current path of a note that may have been renamed since. */
function followRenames(renames: Map<string, string>, path: string): string {
  let current = path;
  for (let i = 0; i < 10; i++) {
    const next = renames.get(current);
    if (next === undefined) break;
    current = next;
  }
  return current;
}

type Format = Parameters<typeof applyFormat>[2];

export default function NotesApp({ args }: AppProps) {
  const window = useWindow();
  const user = useSessionStore((s) => s.user);
  const home = user === 'root' ? '/root' : `/home/${user}`;
  const folder = join(home, NOTES_FOLDER);
  const directory = useDirectory(folder);

  /** Note text read from disk, by path, with the time it was read at. */
  const [disk, setDisk] = useState<Record<string, { mtime: number; text: string }>>({});
  const [selected, setSelected] = useState<string | null>(
    typeof args?.path === 'string' ? args.path : null,
  );
  /** Unsaved text of the selected note. */
  const [draft, setDraft] = useState<{ path: string; text: string } | null>(null);
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // The folder may not exist yet on a fresh system.
  const refresh = directory.refresh;
  useEffect(() => {
    void fs
      .mkdir(folder)
      .then(refresh)
      .catch(() => undefined);
  }, [folder, refresh]);

  const notes = useMemo(
    () =>
      directory.entries
        .filter((entry) => entry.type === 'file' && isNoteFile(entry.name))
        .sort((a, b) => b.mtime - a.mtime),
    [directory.entries],
  );

  // Read notes that are new or changed on disk.
  useEffect(() => {
    let cancelled = false;
    for (const entry of notes) {
      const known = disk[entry.path];
      if (known?.mtime === entry.mtime) continue;
      void fs.readText(entry.path).then(
        (text) => {
          if (cancelled) return;
          setDisk((d) => ({ ...d, [entry.path]: { mtime: entry.mtime, text } }));
        },
        () => undefined,
      );
    }
    return () => {
      cancelled = true;
    };
  }, [notes, disk]);

  // Pick the most recent note when nothing (or a deleted note) is selected.
  // A note just created or renamed is known locally before the listing
  // catches up, so it is not treated as gone.
  const first = notes[0]?.path ?? null;
  const known = selected !== null && (notes.some((n) => n.path === selected) || selected in disk);
  if ((selected === null || !known) && selected !== first && !directory.loading) {
    setSelected(first);
  }

  const text = draft?.path === selected ? draft.text : selected ? (disk[selected]?.text ?? '') : '';

  /* ------------------------------------------------------------ saving */

  /** Where renamed notes went, so saves queued before a rename follow it. */
  const renames = useRef(new Map<string, string>());

  const save = useCallback(
    async (queued: string, value: string) => {
      const path = followRenames(renames.current, queued);
      const entry = await fs.write(path, value);
      setDisk((d) => ({ ...d, [path]: { mtime: entry.mtime, text: value } }));
      // Keep the file named after the note's title.
      const wanted = fileNameFor(
        titleOf(value),
        notes.filter((n) => n.path !== path).map((n) => n.name),
      );
      let finalPath = path;
      if (wanted !== basename(path)) {
        finalPath = join(dirname(path), wanted);
        await fs.rename(path, finalPath).catch(() => (finalPath = path));
        if (finalPath !== path) {
          renames.current.set(path, finalPath);
          setDisk((d) => {
            const { [path]: _old, ...rest } = d;
            return { ...rest, [finalPath]: { mtime: entry.mtime, text: value } };
          });
          setSelected((current) => (current === path ? finalPath : current));
        }
      }
      setDraft((d) => {
        if (d?.path !== path) return d;
        // Saved exactly what was pending; otherwise typing continues on the
        // (possibly renamed) file.
        return d.text === value ? null : { ...d, path: finalPath };
      });
    },
    [notes],
  );

  const latestDraft = useLatest(draft);
  /** Saves pending edits now (before switching notes or closing). */
  const flush = async () => {
    clearTimeout(saveTimer.current);
    const pending = latestDraft.current;
    if (pending) await save(pending.path, pending.text);
  };

  const edit = (value: string) => {
    if (!selected) return;
    // The note being edited lives at this path now; an old rename from the
    // same name (an earlier "New Note.md") must not redirect its saves.
    renames.current.delete(selected);
    setDraft({ path: selected, text: value });
    clearTimeout(saveTimer.current);
    const path = selected;
    saveTimer.current = setTimeout(() => void save(path, value), SAVE_DELAY);
  };

  useCloseGuard(async () => {
    await flush();
    return true;
  });

  const select = async (path: string) => {
    await flush();
    setSelected(path);
    setPreview(false);
  };

  const newNote = async () => {
    await flush();
    const name = fileNameFor(
      UNTITLED,
      notes.map((n) => n.name),
    );
    const path = join(folder, name);
    renames.current.delete(path);
    await fs.write(path, '');
    setDisk((d) => ({ ...d, [path]: { mtime: Date.now(), text: '' } }));
    setSelected(path);
    setQuery('');
    setPreview(false);
    requestAnimationFrame(() => textRef.current?.focus());
  };

  const remove = async (path: string) => {
    if (draft?.path === path) {
      clearTimeout(saveTimer.current);
      setDraft(null);
    }
    const index = notes.findIndex((n) => n.path === path);
    const next = notes[index + 1] ?? notes[index - 1];
    await trash([path]);
    setDisk((d) => {
      const { [path]: _gone, ...rest } = d;
      return rest;
    });
    setSelected(next?.path ?? null);
  };

  /* ---------------------------------------------------------- editing */

  const format = (kind: Format) => {
    const area = textRef.current;
    if (!area || preview) return;
    const result = applyFormat(text, { start: area.selectionStart, end: area.selectionEnd }, kind);
    edit(result.text);
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(result.start, result.end);
    });
  };

  const onTextKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (!event.altKey) return;
    const shortcuts: Record<string, Format> = {
      KeyB: 'bold',
      KeyI: 'italic',
      KeyU: 'strike',
      KeyE: 'code',
    };
    const kind = event.shiftKey
      ? ({ KeyL: 'checklist', KeyH: 'heading', KeyQ: 'quote' } as Record<string, Format>)[
          event.code
        ]
      : shortcuts[event.code];
    if (kind) {
      event.preventDefault();
      format(kind);
    }
  };

  /* ------------------------------------------------------------ menus */

  const title = selected ? titleOf(text) : 'Notes';
  useEffect(() => {
    window.setTitle(selected ? title : 'Notes');
  }, [selected, title, window]);

  const menus = useMemo<MenuBarMenu[]>(
    () => [
      {
        label: 'File',
        entries: [
          { label: 'New Note', shortcut: '⌥⇧N', onSelect: () => void newNote() },
          {
            label: 'Delete Note',
            disabled: !selected,
            onSelect: () => selected && void remove(selected),
          },
          { type: 'separator' },
          {
            label: 'Open in Editor',
            disabled: !selected,
            onSelect: () => selected && launchApp('editor', { path: selected }),
          },
          { label: 'Show Notes Folder', onSelect: () => launchApp('files', { path: folder }) },
        ],
      },
      {
        label: 'Format',
        entries: [
          { label: 'Bold', shortcut: '⌥B', onSelect: () => format('bold') },
          { label: 'Italic', shortcut: '⌥I', onSelect: () => format('italic') },
          { label: 'Strikethrough', shortcut: '⌥U', onSelect: () => format('strike') },
          { label: 'Code', shortcut: '⌥E', onSelect: () => format('code') },
          { type: 'separator' },
          { label: 'Heading', shortcut: '⌥⇧H', onSelect: () => format('heading') },
          { label: 'Bulleted List', onSelect: () => format('list') },
          { label: 'Checklist', shortcut: '⌥⇧L', onSelect: () => format('checklist') },
          { label: 'Quote', shortcut: '⌥⇧Q', onSelect: () => format('quote') },
        ],
      },
      {
        label: 'View',
        entries: [
          {
            label: 'Preview',
            shortcut: '⌥⇧P',
            checked: preview,
            onSelect: () => setPreview((v) => !v),
          },
        ],
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selected, preview, text],
  );
  useAppMenus(window.id, menus);

  const onAppKeyDown = (event: React.KeyboardEvent) => {
    if (!event.altKey || !event.shiftKey) return;
    if (event.code === 'KeyN') {
      event.preventDefault();
      void newNote();
    } else if (event.code === 'KeyP') {
      event.preventDefault();
      setPreview((v) => !v);
    }
  };

  /* ------------------------------------------------------------- list */

  const q = query.trim().toLowerCase();
  const visible = notes.filter((entry) => {
    if (!q) return true;
    const body = entry.path === draft?.path ? draft.text : (disk[entry.path]?.text ?? '');
    return entry.name.toLowerCase().includes(q) || body.toLowerCase().includes(q);
  });
  const headers = visible.map((entry, index) => {
    const group = groupLabel(entry.mtime);
    const previous = visible[index - 1];
    return previous && groupLabel(previous.mtime) === group ? null : group;
  });

  return (
    <div className={styles.notes} onKeyDown={onAppKeyDown}>
      <aside className={styles.sidebar}>
        <div
          className={styles.sidebarBar}
          onPointerDown={(event) => {
            if (!(event.target as HTMLElement).closest('button, input')) window.startDrag(event);
          }}
        >
          <button
            type="button"
            className={styles.tool}
            aria-label="New note"
            title="New Note"
            onClick={() => void newNote()}
          >
            <SquarePen size={16} />
          </button>
        </div>
        <label className={styles.search}>
          <Search size={13} />
          <input
            type="search"
            placeholder="Search"
            aria-label="Search notes"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        <div className={styles.list} role="listbox" aria-label="Notes">
          {visible.map((entry, index) => {
            const body = entry.path === draft?.path ? draft.text : (disk[entry.path]?.text ?? '');
            const header = headers[index];
            return (
              <div key={entry.path}>
                {header && <div className={styles.groupLabel}>{header}</div>}
                <div
                  role="option"
                  tabIndex={0}
                  aria-selected={entry.path === selected}
                  className={styles.item}
                  onClick={() => void select(entry.path)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void select(entry.path);
                  }}
                  onContextMenu={(event) =>
                    openContextMenu(event, [
                      {
                        label: 'Open in Editor',
                        onSelect: () => launchApp('editor', { path: entry.path }),
                      },
                      { type: 'separator' },
                      {
                        label: 'Delete Note',
                        danger: true,
                        onSelect: () => void remove(entry.path),
                      },
                    ])
                  }
                >
                  <strong>{titleOf(body)}</strong>
                  <span>
                    <time>
                      {new Date(entry.mtime).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </time>{' '}
                    {snippetOf(body) || 'No additional text'}
                  </span>
                </div>
              </div>
            );
          })}
          {notes.length > 0 && visible.length === 0 && (
            <p className={styles.empty}>No notes match “{query}”.</p>
          )}
        </div>
      </aside>

      <main className={styles.main}>
        <div
          className={styles.toolbar}
          onPointerDown={(event) => {
            if (!(event.target as HTMLElement).closest('button, input')) window.startDrag(event);
          }}
          onDoubleClick={(event) => {
            if (!(event.target as HTMLElement).closest('button, input')) window.toggleMaximize();
          }}
        >
          {(
            [
              ['bold', Bold, 'Bold'],
              ['italic', Italic, 'Italic'],
              ['strike', Strikethrough, 'Strikethrough'],
              ['code', Code, 'Code'],
              ['heading', Heading, 'Heading'],
              ['list', List, 'Bulleted list'],
              ['checklist', CheckSquare, 'Checklist'],
            ] as const
          ).map(([kind, Icon, label]) => (
            <button
              key={kind}
              type="button"
              className={styles.tool}
              aria-label={label}
              title={label}
              disabled={!selected || preview}
              onClick={() => format(kind)}
            >
              <Icon size={15} />
            </button>
          ))}
          <span className={styles.spacer} />
          <button
            type="button"
            className={styles.tool}
            aria-label={preview ? 'Edit' : 'Preview'}
            aria-pressed={preview}
            title={preview ? 'Edit' : 'Preview'}
            disabled={!selected}
            onClick={() => setPreview((v) => !v)}
          >
            {preview ? <Pencil size={15} /> : <Eye size={15} />}
          </button>
          <button
            type="button"
            className={styles.tool}
            aria-label="Delete note"
            title="Delete Note"
            disabled={!selected}
            onClick={() => selected && void remove(selected)}
          >
            <Trash2 size={15} />
          </button>
        </div>
        {selected ? (
          preview ? (
            <div className={styles.preview}>
              <Markdown
                source={text}
                onToggle={(line) => {
                  const next = toggleCheckbox(text, line);
                  edit(next);
                }}
                onOpenLink={openUrl}
              />
            </div>
          ) : (
            <textarea
              ref={textRef}
              className={styles.editor}
              aria-label="Note"
              placeholder="Start writing…"
              spellCheck
              value={text}
              onChange={(event) => edit(event.target.value)}
              onKeyDown={onTextKeyDown}
            />
          )
        ) : (
          <div className={styles.placeholder}>
            <p>{directory.loading ? 'Loading notes…' : 'No notes yet.'}</p>
            {!directory.loading && (
              <button type="button" className={styles.newButton} onClick={() => void newNote()}>
                <SquarePen size={14} /> New Note
              </button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
