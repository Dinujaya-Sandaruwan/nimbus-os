import { useMemo } from 'react';

import { useAppMenus, type MenuBarMenu } from '@/shell/menubar/app-menus';

import type { PdfMode } from '../../shared/prefs';

interface Options {
  windowId: string;
  finished: boolean;
  mode: PdfMode;
  dark: boolean;
  onClose: () => void;
  onPanel: (panel: 'pages' | 'search' | 'notes') => void;
  onFinished: () => void;
  onMode: (mode: PdfMode) => void;
  onZoomBy: (factor: number) => void;
  onFit: (fit: 'width' | 'page') => void;
  onRotate: (step: 90 | -90) => void;
  onDark: () => void;
  onFocus: () => void;
}

/** The PDF reader's entries in the desktop's menu bar. */
export function usePdfMenus({
  windowId,
  finished,
  mode,
  dark,
  onClose,
  onPanel,
  onFinished,
  onMode,
  onZoomBy,
  onFit,
  onRotate,
  onDark,
  onFocus,
}: Options) {
  const menus = useMemo<MenuBarMenu[]>(
    () => [
      {
        label: 'Book',
        entries: [
          { label: 'Back to Library', shortcut: 'Esc', onSelect: onClose },
          { type: 'separator' },
          { label: 'Pages and Outline', shortcut: 'T', onSelect: () => { onPanel('pages'); } },
          { label: 'Search in Document', shortcut: '/', onSelect: () => { onPanel('search'); } },
          { label: 'Notes and Bookmarks', shortcut: 'N', onSelect: () => { onPanel('notes'); } },
          { type: 'separator' },
          { label: 'Finished', checked: finished, onSelect: onFinished },
        ],
      },
      {
        label: 'View',
        entries: [
          { label: 'Continuous Scroll', checked: mode === 'continuous', onSelect: () => { onMode('continuous'); } },
          { label: 'Single Page', checked: mode === 'single', onSelect: () => { onMode('single'); } },
          { label: 'Two Pages', checked: mode === 'two', onSelect: () => { onMode('two'); } },
          { type: 'separator' },
          { label: 'Zoom In', shortcut: '+', onSelect: () => { onZoomBy(1.2); } },
          { label: 'Zoom Out', shortcut: '-', onSelect: () => { onZoomBy(1 / 1.2); } },
          { label: 'Fit Width', onSelect: () => { onFit('width'); } },
          { label: 'Fit Page', onSelect: () => { onFit('page'); } },
          { type: 'separator' },
          { label: 'Rotate Left', shortcut: '⇧R', onSelect: () => { onRotate(-90); } },
          { label: 'Rotate Right', shortcut: 'R', onSelect: () => { onRotate(90); } },
          { label: 'Dark Pages', shortcut: 'D', checked: dark, onSelect: onDark },
          { type: 'separator' },
          { label: 'Focus Mode', shortcut: 'F', onSelect: onFocus },
        ],
      },
    ],
    [dark, finished, mode, onClose, onDark, onFinished, onFit, onFocus, onMode, onPanel, onRotate, onZoomBy],
  );
  useAppMenus(windowId, menus);
}
