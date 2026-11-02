/**
 * The Studio window: title bar, tool options, tools, canvas, panels and
 * status bar, and the keyboard.
 */
import { Redo2, Undo2, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useMemo, useRef } from 'react';

import { useWindow } from '@/shell/window/WindowContext';

import { handleToolKey } from '../commands/keys';
import { zoomStep, zoomTo } from '../commands/view';
import { canRedo, canUndo } from '../engine/history';
import { isDirty, useStudio, useStudioStore } from '../state/store';
import type { Size } from '../state/view';
import type { ToolApi } from '../tools/types';
import { useStudioCommands } from './commands';
import { DialogHost } from './dialogs/DialogHost';
import { OptionsBar } from './options/OptionsBar';
import { PanelDock } from './panels/PanelDock';
import { RulerFrame } from './Rulers';
import { StatusBar } from './StatusBar';
import { Toolbox } from './Toolbox';
import { Viewport } from './Viewport';
import styles from './Workspace.module.css';

const typing = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** A strip across the top of the canvas while the window is waiting on something. */
function BusyStrip() {
  const busy = useStudio((s) => s.busy !== null);
  return busy ? <div className={styles.busyStrip} /> : null;
}

function TitleBar({ api }: { api: ToolApi }) {
  const window = useWindow();
  const name = useStudio((s) => s.name);
  const dirty = useStudio(isDirty);
  const undoable = useStudio((s) => canUndo(s.history));
  const redoable = useStudio((s) => canRedo(s.history));
  const undo = useStudio((s) => s.undo);
  const redo = useStudio((s) => s.redo);
  const layers = useStudio((s) => s.doc.layers.length);
  return (
    <div
      className={styles.titleBar}
      onPointerDown={(event) => {
        if (!(event.target as HTMLElement).closest('button, input')) window.startDrag(event);
      }}
      onDoubleClick={(event) => {
        if (!(event.target as HTMLElement).closest('button, input')) window.toggleMaximize();
      }}
    >
      <div className={styles.titleBlock}>
        <div className={styles.title}>
          {name}
          {dirty && <span className={styles.edited}> — Edited</span>}
        </div>
        <div className={styles.subtitle}>
          {layers} {layers === 1 ? 'layer' : 'layers'}
        </div>
      </div>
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
      <div className={styles.group}>
        <button
          type="button"
          className={styles.button}
          aria-label="Zoom out"
          title="Zoom out (⌃−)"
          onClick={() => zoomStep(api, -1)}
        >
          <ZoomOut size={16} />
        </button>
        <button
          type="button"
          className={styles.button}
          aria-label="Zoom in"
          title="Zoom in (⌃=)"
          onClick={() => zoomStep(api, 1)}
        >
          <ZoomIn size={16} />
        </button>
      </div>
    </div>
  );
}

export function Workspace() {
  const store = useStudioStore();
  const window = useWindow();
  const size = useRef<Size>({ width: 0, height: 0 });
  const api = useMemo<ToolApi>(
    () => ({ store, windowId: window.id, viewport: () => size.current }),
    [store, window.id],
  );
  const commands = useStudioCommands(api);
  const onResize = useCallback((next: Size) => {
    size.current = next;
  }, []);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (typing(event.target) || event.defaultPrevented) return;
    const native = event.nativeEvent;
    if (commands.handleShortcut(native) || handleToolKey(api, native)) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  return (
    <div className={styles.workspace} onKeyDown={onKeyDown} tabIndex={-1}>
      <TitleBar api={api} />
      <OptionsBar api={api} />
      <div className={styles.body}>
        <BusyStrip />
        <Toolbox
          onEditColor={(target) => store.getState().set({ dialog: { kind: 'color', target } })}
        />
        <RulerFrame>
          <Viewport api={api} onResize={onResize} />
        </RulerFrame>
        <PanelDock api={api} />
      </div>
      <StatusBar onZoom={(zoom) => zoomTo(api, zoom)} />
      <DialogHost api={api} />
    </div>
  );
}
