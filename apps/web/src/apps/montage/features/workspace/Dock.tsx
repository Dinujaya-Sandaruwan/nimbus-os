/**
 * The panel dock: lays out a workspace's frames, with dividers to resize
 * them, tabs to switch and drag panels between frames, and a maximized
 * frame that fills the dock on its own.
 */
import { Fragment, useRef, useState } from 'react';

import type { PanelId } from '../../shared/panels';
import { DockContext, type DockApi, type DockProps } from './context';
import { Divider } from './Divider';
import styles from './Dock.module.css';
import { FrameView } from './FrameView';
import { dockPanel, findFrame, type DockZone, type LayoutNode } from './layout';
import { zoneAt, zoneBox, type Box } from './zones';

interface Drag {
  panel: PanelId;
  target: { frameId: string; zone: DockZone } | null;
  highlight: Box | null;
}

/** How far the pointer moves before a tab press becomes a drag. */
const DRAG_START = 5;

function NodeView({ node }: { node: LayoutNode }) {
  if (node.kind === 'frame') return <FrameView frame={node} />;
  return (
    <div className={styles.split} data-direction={node.direction}>
      {node.children.map((child, index) => (
        <Fragment key={child.id}>
          {index > 0 && <Divider split={node} index={index - 1} />}
          <div
            className={styles.cell}
            data-index={index}
            style={{
              flex:
                child.fixed === undefined
                  ? `${String(child.size)} 1 0`
                  : `0 0 ${String(child.fixed)}px`,
            }}
          >
            <NodeView node={child} />
          </div>
        </Fragment>
      ))}
    </div>
  );
}

export function Dock(props: DockProps) {
  const { layout, onChange, maximized } = props;
  const root = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  const startTabDrag = (event: React.PointerEvent, panel: PanelId) => {
    if (event.button !== 0) return;
    const startX = event.clientX;
    const startY = event.clientY;
    let current: Drag | null = null;

    const move = (e: PointerEvent) => {
      if (!current && Math.hypot(e.clientX - startX, e.clientY - startY) < DRAG_START) return;
      const dock = root.current;
      if (!dock) return;
      const origin = dock.getBoundingClientRect();
      const element = document
        .elementsFromPoint(e.clientX, e.clientY)
        .find((el) => el instanceof HTMLElement && el.dataset.frameId && dock.contains(el));
      const frameId = element instanceof HTMLElement ? element.dataset.frameId : undefined;
      if (!element || !frameId) {
        current = { panel, target: null, highlight: null };
      } else {
        const rect = element.getBoundingClientRect();
        const zone = zoneAt(rect, e.clientX, e.clientY);
        const box = zoneBox(rect, zone);
        current = {
          panel,
          target: { frameId, zone },
          highlight: { ...box, left: box.left - origin.left, top: box.top - origin.top },
        };
      }
      setDrag(current);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (current?.target) {
        onChange(dockPanel(layout, current.panel, current.target.frameId, current.target.zone));
      }
      setDrag(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  const api: DockApi = { ...props, startTabDrag };
  const alone = maximized ? findFrame(layout, maximized) : null;

  return (
    <DockContext.Provider value={api}>
      <div ref={root} className={styles.dock} data-dragging={drag ? '' : undefined}>
        {alone ? <FrameView frame={alone} /> : <NodeView node={layout} />}
        {drag?.highlight && (
          <div
            className={styles.dropZone}
            style={{
              left: drag.highlight.left,
              top: drag.highlight.top,
              width: drag.highlight.width,
              height: drag.highlight.height,
            }}
          />
        )}
      </div>
    </DockContext.Provider>
  );
}
