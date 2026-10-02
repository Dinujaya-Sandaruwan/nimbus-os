import type { ReactNode } from 'react';

import { useDragHandle } from './dragHandle';
import { screenTip } from './keys';
import styles from './OfficeTitleBar.module.css';
import { keyTip } from './ribbonControls';

export interface QuickButtonProps {
  label: string;
  /** Key spec, as "Mod-s", shown in the ScreenTip. */
  keys?: string;
  /** The number Alt shows on it, by its place in the toolbar. */
  tip: string;
  disabled?: boolean;
  onClick: () => void;
  /** The button's icon. */
  children: ReactNode;
}

/** A Quick Access Toolbar button, as Save, Undo and Redo. */
export function QuickButton({
  label,
  keys,
  tip: letters,
  disabled,
  onClick,
  children,
}: QuickButtonProps) {
  const tip = screenTip(label, keys);
  return (
    <button
      type="button"
      className={styles.quick}
      aria-label={label}
      title={tip}
      disabled={disabled}
      {...keyTip(letters)}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export interface OfficeTitleBarProps {
  /** The Quick Access Toolbar's buttons, as QuickButtons. */
  quickAccess?: ReactNode;
  /** The document's or workbook's name, centred on the window. */
  name: string;
  /** Whether there are unsaved changes, shown as "Edited" after the name. */
  edited?: boolean;
  /** At the right, e.g. Search. */
  children?: ReactNode;
}

/**
 * The Office apps' title bar in the app's brand colour: the Quick Access
 * Toolbar, the file's name and anything at the right. Empty space in it
 * moves the window.
 */
export function OfficeTitleBar({ quickAccess, name, edited, children }: OfficeTitleBarProps) {
  return (
    <header className={styles.bar} {...useDragHandle()}>
      <div className={styles.toolbar} role="toolbar" aria-label="Quick Access Toolbar">
        {quickAccess}
      </div>
      <div className={styles.title}>
        <span className={styles.name}>{name}</span>
        <span className={styles.status}>{edited ? ' — Edited' : ''}</span>
      </div>
      <div className={styles.end}>{children}</div>
    </header>
  );
}
