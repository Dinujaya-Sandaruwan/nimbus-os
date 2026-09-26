import type { ReactNode, PointerEvent as ReactPointerEvent } from 'react';

import { TrafficLights } from './TrafficLights';
import styles from './WindowChrome.module.css';

export interface WindowChromeProps {
  title: string;
  focused: boolean;
  children: ReactNode;
  /** Extra controls rendered in the title bar, e.g. a toolbar. */
  toolbar?: ReactNode;
  /**
   * "overlay" lets content extend under a transparent title bar; "none"
   * leaves the whole window to the content.
   */
  titlebar?: 'default' | 'overlay' | 'none';
  fullscreen?: boolean;
  canZoom?: boolean;
  onClose?: () => void;
  onMinimize?: () => void;
  onZoom?: () => void;
  onTitlebarPointerDown?: (event: ReactPointerEvent<HTMLElement>) => void;
  onTitlebarDoubleClick?: () => void;
  onControlsHover?: () => void;
}

/** The visual frame of a window: glass title bar, controls and content. */
export function WindowChrome({
  title,
  focused,
  children,
  toolbar,
  titlebar = 'default',
  fullscreen = false,
  canZoom = true,
  onClose,
  onMinimize,
  onZoom,
  onTitlebarPointerDown,
  onTitlebarDoubleClick,
  onControlsHover,
}: WindowChromeProps) {
  return (
    <div
      className={styles.window}
      data-focused={focused || undefined}
      data-fullscreen={fullscreen || undefined}
      data-titlebar={titlebar}
    >
      <header
        className={styles.titlebar}
        hidden={titlebar === 'none'}
        onPointerDown={onTitlebarPointerDown}
        onDoubleClick={onTitlebarDoubleClick}
      >
        <TrafficLights
          focused={focused}
          fullscreen={fullscreen}
          canZoom={canZoom}
          onClose={onClose}
          onMinimize={onMinimize}
          onZoom={onZoom}
          onHover={onControlsHover}
        />
        <div className={styles.title}>{title}</div>
        {toolbar && <div className={styles.toolbar}>{toolbar}</div>}
      </header>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
