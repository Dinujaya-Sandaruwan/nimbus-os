import { X } from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';

import styles from './Dialog.module.css';

export interface DialogTab {
  id: string;
  label: string;
}

interface Props {
  title: string;
  children: ReactNode;
  onOk: () => void;
  onCancel: () => void;
  okLabel?: string;
  /** Tabs across the top, as the Font dialog's Font and Advanced. */
  tabs?: readonly DialogTab[];
  tab?: string;
  onTab?: (id: string) => void;
  /** Buttons at the left of the footer, e.g. Set As Default. */
  extra?: ReactNode;
  /** Buttons in place of OK and Cancel; `null` leaves the footer out. */
  buttons?: ReactNode;
  /**
   * Leaves the document free to click and type in while it shows, as
   * Find and Replace does; it sits at the top, out of the text's way.
   */
  modeless?: boolean;
  width?: number;
}

interface Offset {
  x: number;
  y: number;
}

/**
 * Moves a dialog by its title bar, as Office dialogs move, keeping the
 * title bar inside the window so it can always be caught again.
 */
function useDrag(dialog: RefObject<HTMLDivElement | null>) {
  const [offset, setOffset] = useState<Offset>({ x: 0, y: 0 });
  const start = useRef<{ pointer: Offset; offset: Offset; room: DOMRect } | null>(null);

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    const box = dialog.current;
    const backdrop = box?.parentElement;
    if (event.button !== 0 || !box || !backdrop || (event.target as HTMLElement).closest('button'))
      return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const frame = backdrop.getBoundingClientRect();
    const rect = box.getBoundingClientRect();
    // How far the dialog may go each way before its title bar leaves the window.
    const room = new DOMRect(
      frame.left - rect.left + 40 - rect.width,
      frame.top - rect.top,
      frame.width - 80 + rect.width,
      frame.height - 32,
    );
    start.current = { pointer: { x: event.clientX, y: event.clientY }, offset, room };
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const from = start.current;
    if (!from) return;
    const clamp = (value: number, low: number, size: number) =>
      Math.min(Math.max(value, low), low + size);
    setOffset({
      x: from.offset.x + clamp(event.clientX - from.pointer.x, from.room.x, from.room.width),
      y: from.offset.y + clamp(event.clientY - from.pointer.y, from.room.y, from.room.height),
    });
  };

  const onPointerUp = () => {
    start.current = null;
  };

  return { offset, handlers: { onPointerDown, onPointerMove, onPointerUp } };
}

/**
 * The frame the Office apps' dialogs share. It sits over the window, takes the
 * keyboard (Enter is OK, Escape Cancel) and keeps keys from the document.
 */
export function Dialog({
  title,
  children,
  onOk,
  onCancel,
  okLabel = 'OK',
  tabs,
  tab,
  onTab,
  extra,
  buttons,
  modeless = false,
  width = 420,
}: Props) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const { offset, handlers } = useDrag(ref);

  useEffect(() => {
    const first =
      ref.current?.querySelector<HTMLElement>('[data-autofocus]') ??
      ref.current?.querySelector<HTMLElement>('input, select, [tabindex="0"]');
    (first ?? ref.current)?.focus({ preventScroll: true });
  }, []);

  const onKeyDown = (event: KeyboardEvent) => {
    event.stopPropagation();
    const target = event.target as HTMLElement;
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    } else if (
      event.key === 'Enter' &&
      !(target instanceof HTMLTextAreaElement) &&
      !(target instanceof HTMLButtonElement)
    ) {
      event.preventDefault();
      onOk();
    }
  };

  return (
    <div
      className={styles.backdrop}
      data-modeless={modeless || undefined}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div
        ref={ref}
        className={styles.dialog}
        role="dialog"
        aria-modal={!modeless}
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        style={{ width, translate: `${offset.x}px ${offset.y}px` }}
        onKeyDown={onKeyDown}
      >
        <div className={styles.titleBar} {...handlers}>
          <span id={`${id}-title`}>{title}</span>
          <button type="button" className={styles.close} aria-label="Close" onClick={onCancel}>
            <X size={14} />
          </button>
        </div>
        {tabs && (
          <div className={styles.tabs} role="tablist">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                className={styles.tab}
                aria-selected={item.id === tab}
                onClick={() => onTab?.(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
        <div className={styles.body} role={tabs ? 'tabpanel' : undefined}>
          {children}
        </div>
        {buttons === undefined ? (
          <div className={styles.footer}>
            <div className={styles.left}>{extra}</div>
            <button type="button" className={styles.button} data-primary onClick={onOk}>
              {okLabel}
            </button>
            <button type="button" className={styles.button} onClick={onCancel}>
              Cancel
            </button>
          </div>
        ) : (
          buttons !== null && <div className={styles.footer}>{buttons}</div>
        )}
      </div>
    </div>
  );
}

/** A footer button beside OK and Cancel, for `extra`, or one of a dialog's own `buttons`. */
export function DialogButton({
  children,
  disabled,
  primary,
  onClick,
}: {
  children: ReactNode;
  disabled?: boolean;
  /** Drawn as the button Enter presses. */
  primary?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.button}
      data-primary={primary || undefined}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
