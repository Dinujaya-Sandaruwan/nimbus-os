import { Redo2, Save, Undo2 } from 'lucide-react';

import { OfficeTitleBar, QuickButton } from '@/components/office/OfficeTitleBar';

import { useFileContext } from '../features/file/context';
import { saveFile } from '../features/file/save';
import { Spinner } from '../features/file/Spinner';
import { usePending } from '../features/file/usePending';
import { isDirty, useSlides, useSlidesApi } from '../shared/store/store';

/** Save, Undo and Redo, as the Quick Access Toolbar has them. */
function QuickAccess() {
  const store = useSlidesApi();
  const canUndo = useSlides((state) => state.history.past.length > 0 || !!state.editor?.canUndo());
  const canRedo = useSlides(
    (state) => state.history.future.length > 0 || !!state.editor?.canRedo(),
  );
  const file = useFileContext();
  const saving = usePending();
  return (
    <>
      <QuickButton
        label="Save"
        keys="Mod-s"
        tip="1"
        disabled={saving.busy}
        onClick={() => saving.run(() => saveFile(file))}
      >
        {saving.spinning ? <Spinner size={13} label="Saving" /> : <Save size={15} />}
      </QuickButton>
      <QuickButton
        label="Undo"
        keys="Mod-z"
        tip="2"
        disabled={!canUndo}
        onClick={() => store.getState().undo()}
      >
        <Undo2 size={16} />
      </QuickButton>
      <QuickButton
        label="Redo"
        keys="Mod-y"
        tip="3"
        disabled={!canRedo}
        onClick={() => store.getState().redo()}
      >
        <Redo2 size={16} />
      </QuickButton>
    </>
  );
}

export function TitleBar() {
  const name = useSlides((state) => state.name);
  const edited = useSlides(isDirty);
  return <OfficeTitleBar quickAccess={<QuickAccess />} name={name} edited={edited} />;
}
