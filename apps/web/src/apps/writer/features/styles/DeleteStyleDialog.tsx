import { useEffect } from 'react';

import { Dialog } from '@/components/office/Dialog';

import { activeEditor, useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import { displayName } from '../../shared/model/resolve';

import { deleteStyle, owner } from './edit';

/** The delete question's name in the store; its target is the style's id. */
export const DELETE_STYLE_DIALOG = 'delete-style';

/** The Styles pane's Delete…: Word asks first, as the style's text changes with it. */
export function DeleteStyleDialog({ onClose }: { onClose: () => void }) {
  const editor = useWriter(activeEditor);
  const target = useWriter((state) => state.dialogTarget);
  const run = useWriter((state) => state.run);
  const style = target ? owner(docAttrs(editor.doc).styles, target) : undefined;

  useEffect(() => {
    if (!style) onClose();
  }, [style, onClose]);

  if (!style) return null;

  return (
    <Dialog
      title="Writer"
      width={340}
      okLabel="Yes"
      onOk={() => {
        onClose();
        run(deleteStyle(style.id));
      }}
      onCancel={onClose}
    >
      <p style={{ margin: 0 }}>Do you want to delete style {displayName(style)}?</p>
    </Dialog>
  );
}
