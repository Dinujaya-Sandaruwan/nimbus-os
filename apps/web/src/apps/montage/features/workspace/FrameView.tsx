/** A frame of the dock: its panel tabs and the panel in front. */
import { GripVertical } from 'lucide-react';

import { openContextMenu } from '@/shell/menu/context-menu';

import { PANEL_NAMES, STRIP_PANELS, type PanelId } from '../../shared/panels';
import { useDock } from './context';
import styles from './Dock.module.css';
import { activate, removePanel, type Frame } from './layout';

export function FrameView({ frame }: { frame: Frame }) {
  const { layout, onChange, renderPanel, focused, onFocus, maximized, onMaximize, startTabDrag } =
    useDock();
  const strip = frame.panels.length === 1 && STRIP_PANELS.has(frame.active);
  const isMaximized = maximized === frame.id;
  const toggleMaximized = () => {
    onMaximize(isMaximized ? null : frame.id);
  };

  const menu = (event: React.MouseEvent, panel: PanelId) => {
    openContextMenu(event, [
      { label: 'Close Panel', onSelect: () => onChange(removePanel(layout, panel)) },
      {
        label: 'Close Other Panels in Group',
        disabled: frame.panels.length === 1,
        onSelect: () =>
          onChange(
            frame.panels
              .filter((p) => p !== panel)
              .reduce((node, p) => removePanel(node, p), layout),
          ),
      },
      { type: 'separator' },
      {
        label: isMaximized ? 'Restore Frame Size' : 'Maximize Frame',
        shortcut: '`',
        onSelect: toggleMaximized,
      },
    ]);
  };

  return (
    <section
      className={styles.frame}
      data-frame-id={frame.id}
      data-focused={(focused !== null && frame.panels.includes(focused)) || undefined}
      aria-label={PANEL_NAMES[frame.active]}
      onPointerDownCapture={() => {
        onFocus(frame.active);
      }}
    >
      <div
        className={styles.tabs}
        role="tablist"
        data-strip={strip || undefined}
        onDoubleClick={(event) => {
          if (event.target === event.currentTarget) toggleMaximized();
        }}
      >
        {strip ? (
          <button
            type="button"
            className={styles.grip}
            aria-label={`Move ${PANEL_NAMES[frame.active]}`}
            onPointerDown={(event) => {
              startTabDrag(event, frame.active);
            }}
            onContextMenu={(event) => {
              menu(event, frame.active);
            }}
          >
            <GripVertical size={12} />
          </button>
        ) : (
          frame.panels.map((panel) => (
            <button
              key={panel}
              type="button"
              role="tab"
              className={styles.tab}
              aria-selected={panel === frame.active}
              onPointerDown={(event) => {
                startTabDrag(event, panel);
              }}
              onClick={() => {
                onChange(activate(layout, panel));
                onFocus(panel);
              }}
              onDoubleClick={toggleMaximized}
              onContextMenu={(event) => {
                menu(event, panel);
              }}
            >
              {PANEL_NAMES[panel]}
            </button>
          ))
        )}
      </div>
      <div className={styles.body} role="tabpanel">
        {renderPanel(frame.active)}
      </div>
    </section>
  );
}
