import { useMemo } from 'react';

import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';

interface Options {
  windowId: string;
  finished: boolean;
  onClose: () => void;
  onPanel: (panel: 'toc' | 'search' | 'notes') => void;
  onFinished: () => void;
  onFont: (step: number) => void;
  onFocus: () => void;
}

/** The reader's entries in the desktop's menu bar. */
export function useEpubMenus({ windowId, finished, onClose, onPanel, onFinished, onFont, onFocus }: Options) {
  const menus = useMemo<MenuBarMenu[]>(
    () => [
      {
        label: 'Book',
        entries: [
          { label: 'Back to Library', shortcut: 'Esc', onSelect: onClose },
          { type: 'separator' },
          { label: 'Contents', shortcut: 'T', onSelect: () => { onPanel('toc'); } },
          { label: 'Search in Book', shortcut: '/', onSelect: () => { onPanel('search'); } },
          { label: 'Notes and Bookmarks', shortcut: 'N', onSelect: () => { onPanel('notes'); } },
          { type: 'separator' },
          { label: 'Finished', checked: finished, onSelect: onFinished },
        ],
      },
      {
        label: 'View',
        entries: [
          { label: 'Bigger Text', shortcut: '⌥=', onSelect: () => { onFont(1); } },
          { label: 'Smaller Text', shortcut: '⌥-', onSelect: () => { onFont(-1); } },
          { type: 'separator' },
          { label: 'Focus Mode', shortcut: 'F', onSelect: onFocus },
        ],
      },
    ],
    [finished, onClose, onFinished, onFocus, onFont, onPanel],
  );
  useAppMenus(windowId, menus);
}
