import { Redo2, Save, Undo2 } from 'lucide-react';
import type { ReactNode } from 'react';

import { OfficeTitleBar, QuickButton } from '@/components/office/OfficeTitleBar';

import { isDirty, useSheets } from '../shared/store/store';

/** Save, Undo and Redo, as the Quick Access Toolbar has them. */
function QuickAccess() {
  const undoLabel = useSheets((state) => state.undoLabel);
  const redoLabel = useSheets((state) => state.redoLabel);
  const undo = useSheets((state) => state.undo);
  const redo = useSheets((state) => state.redo);
  const focus = useSheets((state) => state.focus);
  return (
    <>
      <QuickButton
        label="Save (arrives with file support)"
        keys="Mod-s"
        tip="1"
        disabled
        onClick={() => undefined}
      >
        <Save size={15} />
      </QuickButton>
      <QuickButton
        label={undoLabel ? `Undo ${undoLabel}` : 'Undo'}
        keys="Mod-z"
        tip="2"
        disabled={!undoLabel}
        onClick={() => {
          undo();
          focus();
        }}
      >
        <Undo2 size={16} />
      </QuickButton>
      <QuickButton
        label={redoLabel ? `Redo ${redoLabel}` : 'Redo'}
        keys="Mod-y"
        tip="3"
        disabled={!redoLabel}
        onClick={() => {
          redo();
          focus();
        }}
      >
        <Redo2 size={16} />
      </QuickButton>
    </>
  );
}

/** Excel's green title bar: the Quick Access Toolbar and the workbook's name. */
export function TitleBar({ children }: { children?: ReactNode }) {
  const name = useSheets((state) => state.name);
  const dirty = useSheets(isDirty);
  return (
    <OfficeTitleBar quickAccess={<QuickAccess />} name={name} edited={dirty}>
      {children}
    </OfficeTitleBar>
  );
}
