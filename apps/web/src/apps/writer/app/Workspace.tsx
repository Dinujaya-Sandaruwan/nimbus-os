import type { MouseEvent, PointerEvent } from 'react';

import { useWindow } from '@/shell/window/WindowContext';

import { PrintLayout } from '../features/pages/PrintLayout';
import { isDirty, useWriter } from '../shared/editor/store';

import styles from './Workspace.module.css';

/** Starts a window drag from empty title bar space, not from its controls. */
function useDragHandle() {
  const window = useWindow();
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if ((event.target as HTMLElement).closest('button, input, select, [role="menu"]')) return;
      window.startDrag(event);
    },
    onDoubleClick: (event: MouseEvent) => {
      if ((event.target as HTMLElement).closest('button, input, select')) return;
      window.toggleMaximize();
    },
  };
}

function TitleBar() {
  const name = useWriter((state) => state.name);
  const dirty = useWriter(isDirty);
  return (
    <header className={styles.titleBar} {...useDragHandle()}>
      <div className={styles.title}>
        {name}
        {dirty && <span className={styles.edited}> — Edited</span>}
      </div>
    </header>
  );
}

export function Workspace() {
  return (
    <div className={styles.workspace}>
      <TitleBar />
      <PrintLayout />
    </div>
  );
}
