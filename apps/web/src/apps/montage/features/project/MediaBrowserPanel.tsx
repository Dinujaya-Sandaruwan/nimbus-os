/**
 * The Media Browser: finds media in the Linux filesystem without leaving
 * the editor. Double-click or Import brings files into the project; they
 * can also be dragged onto the Project panel.
 */
import { ChevronUp, FileAudio, FileImage, FileVideo, Folder } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { formatBytes } from '@/lib/format';
import { useWindow } from '@/shell/window/WindowContext';
import { fs } from '@/system/fs';
import { setDraggedPaths } from '@/system/fs/dnd';
import { basename } from '@/system/fs/paths';
import { typeOfName } from '@/system/fs/types';

import { useMontageStore } from '../../shared/store/store';
import { importInto } from './actions';
import { isFolder } from './import';
import { browsable, parentFolder, startFolder, type BrowsableEntry } from './media-browser';
import styles from './MediaBrowser.module.css';

function EntryIcon({ entry }: { entry: BrowsableEntry }) {
  if (entry.folder) return <Folder size={13} className={styles.folderIcon} />;
  const { category } = typeOfName(entry.name);
  if (category === 'audio') return <FileAudio size={13} className={styles.icon} />;
  if (category === 'image') return <FileImage size={13} className={styles.icon} />;
  return <FileVideo size={13} className={styles.icon} />;
}

export function MediaBrowserPanel() {
  const store = useMontageStore();
  const { id: windowId } = useWindow();
  const [folder, setFolder] = useState<string | null>(null);
  const [entries, setEntries] = useState<BrowsableEntry[]>([]);
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [failed, setFailed] = useState(false);
  const [listed, setListed] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    let live = true;
    void startFolder(store.getState().project).then((start) => {
      if (live) setFolder(start);
    });
    return () => {
      live = false;
    };
  }, [store]);

  useEffect(() => {
    if (!folder) return;
    let live = true;
    fs.list(folder).then(
      (children) => {
        if (!live) return;
        setEntries(browsable(children, isFolder));
        setFailed(false);
        setListed(folder);
      },
      () => {
        if (!live) return;
        setEntries([]);
        setFailed(true);
        setListed(folder);
      },
    );
    return () => {
      live = false;
    };
  }, [folder]);

  const open = (path: string) => {
    setSelected([]);
    setFolder(path);
  };

  const importPaths = async (paths: readonly string[]) => {
    if (!paths.length || busy.current) return;
    busy.current = true;
    setImporting(true);
    try {
      await importInto(store, paths, store.getState().currentBin, windowId);
    } finally {
      busy.current = false;
      setImporting(false);
    }
  };

  const select = (event: React.MouseEvent, path: string) => {
    if (event.metaKey || event.ctrlKey) {
      setSelected((now) => (now.includes(path) ? now.filter((p) => p !== path) : [...now, path]));
    } else if (event.shiftKey && selected.length) {
      const anchor = entries.findIndex((entry) => entry.path === selected[0]);
      const end = entries.findIndex((entry) => entry.path === path);
      const [from, to] = anchor < end ? [anchor, end] : [end, anchor];
      setSelected(entries.slice(from, to + 1).map((entry) => entry.path));
    } else {
      setSelected([path]);
    }
  };

  const loading = folder !== listed;
  const up = folder ? parentFolder(folder) : null;
  const files = selected.filter((path) => entries.some((e) => e.path === path && !e.folder));

  return (
    <div className={styles.browser} role="group" aria-label="Media Browser">
      <div className={styles.bar}>
        <button
          type="button"
          className={styles.up}
          aria-label="Up one folder"
          title="Up one folder"
          disabled={up === null}
          onClick={() => {
            if (up) open(up);
          }}
        >
          <ChevronUp size={14} />
        </button>
        <span className={styles.path} title={folder ?? undefined}>
          {folder ? basename(folder) || '/' : ''}
        </span>
        {loading && <span className={styles.spinner} aria-label="Loading" />}
      </div>
      <div className={styles.list} role="listbox" aria-multiselectable="true" aria-label="Files">
        {entries.map((entry) => (
          <button
            key={entry.path}
            type="button"
            role="option"
            aria-selected={selected.includes(entry.path)}
            className={styles.row}
            draggable={!entry.folder}
            onDragStart={(event) => {
              const paths = selected.includes(entry.path) ? files : [entry.path];
              setDraggedPaths(event.dataTransfer, [...paths]);
            }}
            onClick={(event) => {
              select(event, entry.path);
            }}
            onDoubleClick={() => {
              if (entry.folder) open(entry.path);
              else void importPaths([entry.path]);
            }}
          >
            <EntryIcon entry={entry} />
            <span className={styles.name}>{entry.name}</span>
            {!entry.folder && <span className={styles.size}>{formatBytes(entry.size)}</span>}
          </button>
        ))}
        {!entries.length && !loading && (
          <div className={styles.empty}>
            {failed ? 'This folder can’t be read.' : 'No media files in this folder.'}
          </div>
        )}
      </div>
      <div className={styles.footer}>
        <span className={styles.count}>
          {files.length ? `${String(files.length)} selected` : 'Double-click a file to import it'}
        </span>
        <button
          type="button"
          className={styles.import}
          data-pending={importing || undefined}
          aria-busy={importing || undefined}
          disabled={!files.length || importing}
          onClick={() => void importPaths(files)}
        >
          Import
        </button>
      </div>
    </div>
  );
}
