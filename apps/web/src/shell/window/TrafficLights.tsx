import styles from './TrafficLights.module.css';

interface TrafficLightsProps {
  focused: boolean;
  onClose?: () => void;
  onMinimize?: () => void;
  onZoom?: () => void;
  /** Whether the window can be resized; disables the green button if not. */
  canZoom?: boolean;
  fullscreen?: boolean;
  /** Called when the pointer moves over the buttons (used to pre-render). */
  onHover?: () => void;
}

/**
 * Close, minimise and zoom buttons. Symbols appear when the pointer is over
 * the group, and the buttons turn grey in inactive windows.
 */
export function TrafficLights({
  focused,
  onClose,
  onMinimize,
  onZoom,
  canZoom = true,
  fullscreen = false,
  onHover,
}: TrafficLightsProps) {
  return (
    <div
      className={styles.group}
      data-focused={focused || undefined}
      onPointerEnter={onHover}
      onPointerDown={(event) => event.stopPropagation()}
      // Pressing one leaves the keyboard with the app, or Space would press it again.
      onMouseDown={(event) => event.preventDefault()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
        <svg viewBox="0 0 12 12" aria-hidden>
          <path d="M3.5 3.5l5 5M8.5 3.5l-5 5" />
        </svg>
      </button>
      <button
        type="button"
        className={styles.minimize}
        onClick={onMinimize}
        aria-label="Minimize"
        disabled={fullscreen}
      >
        <svg viewBox="0 0 12 12" aria-hidden>
          <path d="M2.8 6h6.4" />
        </svg>
      </button>
      <button
        type="button"
        className={styles.zoom}
        onClick={onZoom}
        aria-label={fullscreen ? 'Exit Full Screen' : 'Enter Full Screen'}
        disabled={!canZoom}
      >
        <svg viewBox="0 0 12 12" aria-hidden>
          {fullscreen ? (
            <path className={styles.fill} d="M6.6 5.4V2.6l2.8 2.8zM5.4 6.6v2.8L2.6 6.6z" />
          ) : (
            <path className={styles.fill} d="M3.3 8.7V4.5l4.2 4.2zM8.7 3.3v4.2L4.5 3.3z" />
          )}
        </svg>
      </button>
    </div>
  );
}
