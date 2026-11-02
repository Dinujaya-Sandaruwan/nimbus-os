import { Redo2, Save, Undo2 } from 'lucide-react';
import { redo, redoDepth, undo, undoDepth } from 'prosemirror-history';
import type { ReactNode } from 'react';

import { OfficeTitleBar, QuickButton } from '@/components/office/OfficeTitleBar';

import { AutoSaveSwitch } from '../features/file/AutoSaveSwitch';
import { useFileContext } from '../features/file/context';
import { saveFile } from '../features/file/save';
import { BusyIcon } from '../shared/editor/Spinner';
import { isDirty, useWriter } from '../shared/editor/store';

/** AutoSave, Save, Undo and Redo, as the Quick Access Toolbar has them. */
function QuickAccess() {
  const canUndo = useWriter((state) => (undoDepth(state.editor) as number) > 0);
  const canRedo = useWriter((state) => (redoDepth(state.editor) as number) > 0);
  const run = useWriter((state) => state.run);
  const file = useFileContext();
  const busy = useWriter((state) => state.busy !== null);
  return (
    <>
      <AutoSaveSwitch />
      <QuickButton label="Save" keys="Mod-s" tip="1" onClick={() => void saveFile(file)}>
        <BusyIcon busy={busy} size={15}>
          <Save size={15} />
        </BusyIcon>
      </QuickButton>
      <QuickButton label="Undo" keys="Mod-z" tip="2" disabled={!canUndo} onClick={() => run(undo)}>
        <Undo2 size={16} />
      </QuickButton>
      <QuickButton label="Redo" keys="Mod-y" tip="3" disabled={!canRedo} onClick={() => run(redo)}>
        <Redo2 size={16} />
      </QuickButton>
    </>
  );
}

/** Word's blue title bar: the Quick Access Toolbar and the document's name. */
export function TitleBar({ children }: { children?: ReactNode }) {
  const name = useWriter((state) => state.name);
  const dirty = useWriter(isDirty);
  return (
    <OfficeTitleBar quickAccess={<QuickAccess />} name={name} edited={dirty}>
      {children}
    </OfficeTitleBar>
  );
}
