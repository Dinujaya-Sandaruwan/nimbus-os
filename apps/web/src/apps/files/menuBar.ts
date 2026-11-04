import type { MenuBarMenu } from '@/shell/menubar/app-menus';
import type { FileEntry } from '@/system/fs';
import { duplicate, newTextFile } from '@/system/fs/operations';
import { dirname, join } from '@/system/fs/paths';
import { trashFilesDir } from '@/system/fs/trash';

import type { ViewMode } from './Toolbar';
import type { useSelection } from './useSelection';

export interface MenuBarContext {
  path: string;
  home: string;
  /** Nothing new can be put here: it's shut, unreadable, the Trash, or a search's results. */
  readOnly: boolean;
  inTrash: boolean;
  view: ViewMode;
  setView: (view: ViewMode) => void;
  showHidden: boolean;
  setShowHidden: (update: (shown: boolean) => boolean) => void;
  selection: ReturnType<typeof useSelection>;
  selectedEntries: FileEntry[];
  clipboard: {
    paths: string[];
    set: (paths: string[], mode: 'copy' | 'cut') => void;
  };
  createFolder: () => Promise<void>;
  upload: () => void;
  open: (entry: FileEntry) => void;
  setPreview: (entry: FileEntry) => void;
  setInfo: (entry: FileEntry) => void;
  setRenaming: (path: string) => void;
  paste: () => Promise<void>;
  remove: (paths: string[]) => Promise<void>;
  goBack: () => void;
  goForward: () => void;
  goToFolder: () => void;
  navigate: (path: string) => void;
}

/** What Files adds to the menu bar. */
export function filesMenuBar({
  path,
  home,
  readOnly,
  inTrash,
  view,
  setView,
  showHidden,
  setShowHidden,
  selection,
  selectedEntries,
  clipboard,
  createFolder,
  upload,
  open,
  setPreview,
  setInfo,
  setRenaming,
  paste,
  remove,
  goBack,
  goForward,
  goToFolder,
  navigate,
}: MenuBarContext): MenuBarMenu[] {
  const paths = [...selection.selected];
  const first = selectedEntries[0];
  const none = paths.length === 0;
  return [
    {
      label: 'File',
      entries: [
        {
          label: 'New Folder',
          shortcut: '⌥⇧N',
          disabled: readOnly,
          onSelect: () => void createFolder(),
        },
        { label: 'New Text File', disabled: readOnly, onSelect: () => void newTextFile(path) },
        { label: 'Upload Files…', disabled: readOnly, onSelect: upload },
        { type: 'separator' },
        {
          label: 'Open',
          shortcut: '⌥↓',
          disabled: !first,
          onSelect: () => first && open(first),
        },
        {
          label: 'Quick Look',
          shortcut: 'Space',
          disabled: !first,
          onSelect: () => first && setPreview(first),
        },
        {
          label: 'Get Info',
          shortcut: '⌥I',
          disabled: !first,
          onSelect: () => first && setInfo(first),
        },
        {
          label: 'Rename',
          shortcut: 'F2',
          disabled: paths.length !== 1,
          onSelect: () => first && setRenaming(first.path),
        },
      ],
    },
    {
      label: 'Edit',
      replace: true,
      entries: [
        {
          label: 'Cut',
          shortcut: '⌥X',
          disabled: none,
          onSelect: () => clipboard.set(paths, 'cut'),
        },
        {
          label: 'Copy',
          shortcut: '⌥C',
          disabled: none,
          onSelect: () => clipboard.set(paths, 'copy'),
        },
        {
          label: 'Paste',
          shortcut: '⌥V',
          disabled: readOnly || clipboard.paths.length === 0,
          onSelect: () => void paste(),
        },
        { label: 'Select All', shortcut: '⌥A', onSelect: selection.all },
        { type: 'separator' },
        {
          label: 'Duplicate',
          disabled: none,
          onSelect: () => void duplicate(paths).then((d) => selection.set(d)),
        },
        {
          label: inTrash ? 'Delete Immediately…' : 'Move to Trash',
          shortcut: '⌫',
          disabled: none,
          onSelect: () => void remove(paths),
        },
      ],
    },
    {
      label: 'View',
      entries: [
        { label: 'as Icons', checked: view === 'grid', onSelect: () => setView('grid') },
        { label: 'as List', checked: view === 'list', onSelect: () => setView('list') },
        { type: 'separator' },
        {
          label: 'Show Hidden Files',
          checked: showHidden,
          onSelect: () => setShowHidden((v) => !v),
        },
      ],
    },
    {
      label: 'Go',
      entries: [
        { label: 'Back', shortcut: '⌥[', onSelect: goBack },
        { label: 'Forward', shortcut: '⌥]', onSelect: goForward },
        {
          label: 'Enclosing Folder',
          shortcut: '⌥↑',
          onSelect: () => navigate(dirname(path)),
        },
        { label: 'Go to Folder…', shortcut: '⌥G', onSelect: goToFolder },
        { type: 'separator' },
        { label: 'Home', onSelect: () => navigate(home) },
        { label: 'Desktop', onSelect: () => navigate(join(home, 'Desktop')) },
        { label: 'Documents', onSelect: () => navigate(join(home, 'Documents')) },
        { label: 'Downloads', onSelect: () => navigate(join(home, 'Downloads')) },
        { label: 'Pepol Disk', onSelect: () => navigate('/') },
        { label: 'Trash', onSelect: () => navigate(trashFilesDir(home)) },
      ],
    },
  ];
}
