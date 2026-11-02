/**
 * The Montage window: title bar, the panel dock and the keyboard.
 */
import { Redo2, Undo2 } from 'lucide-react';
import { useMemo, useState } from 'react';

import { useAppMenus } from '@/shell/menubar/app-menus';
import { useWindow } from '@/shell/window/WindowContext';

import { StatusPill } from '../features/status/StatusPill';
import { Dock } from '../features/workspace/Dock';
import { frameOf } from '../features/workspace/layout';
import { layoutOf, useWorkspaceStore } from '../features/workspace/store';
import { WorkspaceBar } from '../features/workspace/WorkspaceBar';
import { canRedo, canUndo } from '../shared/history';
import { findShortcut, ownsShortcut, toMenuBar, typing } from '../shared/commands/shortcuts';
import { isDirty, useMontage, useMontageStore } from '../shared/store/store';
import { DialogHost } from './DialogHost';
import { buildMenus, menuKey } from './menus';
import { PanelContent } from './panels';
import styles from './Workspace.module.css';

function TitleBar() {
  const window = useWindow();
  const name = useMontage((s) => s.name);
  const dirty = useMontage(isDirty);
  const undoable = useMontage((s) => canUndo(s.history));
  const redoable = useMontage((s) => canRedo(s.history));
  const undo = useMontage((s) => s.undo);
  const redo = useMontage((s) => s.redo);
  const outside = (event: React.PointerEvent | React.MouseEvent) =>
    !(event.target as HTMLElement).closest('button, input');
  return (
    <div
      className={styles.titleBar}
      onPointerDown={(event) => {
        if (outside(event)) window.startDrag(event);
      }}
      onDoubleClick={(event) => {
        if (outside(event)) window.toggleMaximize();
      }}
    >
      <div className={styles.titleBlock}>
        <div className={styles.title}>
          {name}
          {dirty && <span className={styles.edited}> — Edited</span>}
        </div>
      </div>
      <WorkspaceBar />
      <div className={styles.group}>
        <button
          type="button"
          className={styles.button}
          aria-label="Undo"
          title="Undo (⌃Z)"
          disabled={!undoable}
          onClick={undo}
        >
          <Undo2 size={16} />
        </button>
        <button
          type="button"
          className={styles.button}
          aria-label="Redo"
          title="Redo (⌃⇧Z)"
          disabled={!redoable}
          onClick={redo}
        >
          <Redo2 size={16} />
        </button>
      </div>
    </div>
  );
}

export function Workspace() {
  const window = useWindow();
  const store = useMontageStore();
  const workspace = useWorkspaceStore();
  const layout = layoutOf(workspace, workspace.workspace);
  const focused = useMontage((s) => s.focusedPanel);
  const key = useMontage(menuKey);
  const [maximized, setMaximized] = useState<string | null>(null);

  const context = useMemo(() => {
    const frame = focused ? frameOf(layout, focused) : null;
    return {
      focused,
      maximized: maximized !== null,
      toggleMaximized: () => {
        setMaximized((current) => (current ? null : (frame?.id ?? null)));
      },
    };
  }, [focused, layout, maximized]);

  // Rebuilt when what the menus show changes; `key` stands for the project state.
  const menus = useMemo(
    () => buildMenus(store, window.id, workspace, context),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, window.id, workspace, context, key],
  );
  const bar = useMemo(() => toMenuBar(menus), [menus]);
  useAppMenus(window.id, bar);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (typing(event.target) || event.defaultPrevented) return;
    const action = findShortcut(menus, event.nativeEvent);
    if (!action?.onSelect) {
      // Keys of an entry that's off still mustn't reach the browser, e.g. Ctrl+R.
      if (ownsShortcut(menus, event.nativeEvent)) event.preventDefault();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    action.onSelect();
  };

  return (
    <div className={styles.workspace} onKeyDown={onKeyDown} tabIndex={-1}>
      <TitleBar />
      <Dock
        layout={layout}
        onChange={workspace.setLayout}
        renderPanel={(panel) => <PanelContent panel={panel} />}
        focused={focused}
        onFocus={(panel) => {
          if (store.getState().focusedPanel !== panel)
            store.getState().set({ focusedPanel: panel });
        }}
        maximized={maximized}
        onMaximize={setMaximized}
      />
      <StatusPill />
      <DialogHost windowId={window.id} menus={menus} />
    </div>
  );
}
