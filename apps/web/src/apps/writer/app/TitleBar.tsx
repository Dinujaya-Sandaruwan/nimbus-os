import { Redo2, Save, Undo2 } from 'lucide-react';
import { redo, redoDepth, undo, undoDepth } from 'prosemirror-history';
import type { ReactNode } from 'react';

import { useDragHandle } from '@/components/office/dragHandle';
import { screenTip } from '@/components/office/keys';
import { keyTip } from '@/components/office/ribbonControls';

import { useFileContext } from '../features/file/context';
import { saveFile } from '../features/file/save';
import { isDirty, useWriter } from '../shared/editor/store';

import styles from './TitleBar.module.css';

interface QuickButtonProps {
  label: string;
  keys?: string;
  /** The number Alt shows on it, by its place in the toolbar. */
  tip: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}

function QuickButton({ label, keys, tip: letters, disabled, onClick, children }: QuickButtonProps) {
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

/** Save, Undo and Redo, as the Quick Access Toolbar has them. */
function QuickAccess() {
  const canUndo = useWriter((state) => (undoDepth(state.editor) as number) > 0);
  const canRedo = useWriter((state) => (redoDepth(state.editor) as number) > 0);
  const run = useWriter((state) => state.run);
  const file = useFileContext();
  return (
    <div className={styles.toolbar} role="toolbar" aria-label="Quick Access Toolbar">
      <QuickButton label="Save" keys="Mod-s" tip="1" onClick={() => void saveFile(file)}>
        <Save size={15} />
      </QuickButton>
      <QuickButton label="Undo" keys="Mod-z" tip="2" disabled={!canUndo} onClick={() => run(undo)}>
        <Undo2 size={16} />
      </QuickButton>
      <QuickButton label="Redo" keys="Mod-y" tip="3" disabled={!canRedo} onClick={() => run(redo)}>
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
