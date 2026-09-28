import { Redo2, Undo2 } from 'lucide-react';
import { redo, redoDepth, undo, undoDepth } from 'prosemirror-history';
import type { ReactNode } from 'react';

import { keyLabel } from '../shared/editor/keys';
import { isDirty, useWriter } from '../shared/editor/store';

import { useDragHandle } from './drag';
import styles from './TitleBar.module.css';

interface QuickButtonProps {
  label: string;
  keys?: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}

function QuickButton({ label, keys, disabled, onClick, children }: QuickButtonProps) {
  const tip = keys ? `${label} (${keyLabel(keys)})` : label;
  return (
    <button
      type="button"
      className={styles.quick}
      aria-label={label}
      title={tip}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** Undo and Redo, as the Quick Access Toolbar has them. */
function QuickAccess() {
  const canUndo = useWriter((state) => (undoDepth(state.editor) as number) > 0);
  const canRedo = useWriter((state) => (redoDepth(state.editor) as number) > 0);
  const run = useWriter((state) => state.run);
  return (
    <div className={styles.toolbar} role="toolbar" aria-label="Quick Access Toolbar">
      <QuickButton label="Undo" keys="Mod-z" disabled={!canUndo} onClick={() => run(undo)}>
        <Undo2 size={16} />
      </QuickButton>
      <QuickButton label="Redo" keys="Mod-y" disabled={!canRedo} onClick={() => run(redo)}>
        <Redo2 size={16} />
      </QuickButton>
    </div>
  );
}

/** Word's blue title bar: the Quick Access Toolbar and the document's name. */
export function TitleBar({ children }: { children?: ReactNode }) {
  const name = useWriter((state) => state.name);
  const dirty = useWriter(isDirty);
  return (
    <header className={styles.bar} {...useDragHandle()}>
      <QuickAccess />
      <div className={styles.title}>
        <span className={styles.name}>{name}</span>
        <span className={styles.status}>{dirty ? ' — Edited' : ''}</span>
      </div>
      <div className={styles.end}>{children}</div>
    </header>
  );
}
