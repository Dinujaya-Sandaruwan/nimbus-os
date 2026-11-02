import { X } from 'lucide-react';
import type { ReactNode } from 'react';

import styles from './TaskPane.module.css';

/**
 * The frame the Office apps' task panes share, docked at the window's right: a
 * title, a close button, the pane itself and anything along its foot.
 */
export function TaskPane({
  title,
  onClose,
  children,
  footer,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <aside
      className={styles.pane}
      aria-label={title}
      onKeyDown={(event) => {
        // Keys typed in a pane are the pane's, not the document's shortcuts.
        event.stopPropagation();
        if (event.key === 'Escape') onClose();
      }}
    >
      <div className={styles.header}>
        <span className={styles.title}>{title}</span>
        <button type="button" className={styles.close} aria-label="Close" onClick={onClose}>
          <X size={14} />
        </button>
      </div>
      <div className={styles.body}>{children}</div>
      {footer && <div className={styles.footer}>{footer}</div>}
    </aside>
  );
}
