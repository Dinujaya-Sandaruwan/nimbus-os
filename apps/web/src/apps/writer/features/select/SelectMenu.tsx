import { MousePointer2, TextSelect } from 'lucide-react';
import { selectAll } from 'prosemirror-commands';

import { keyLabel } from '@/components/office/keys';
import { RibbonButton } from '@/components/office/RibbonButton';

import { activeEditor, useWriter } from '../../shared/editor/store';

import { selectSimilarText } from './similar';

/** Home ▸ Editing ▸ Select: the whole document, or all text formatted like the selection's. */
export function SelectMenu() {
  const run = useWriter((state) => state.run);
  const editor = useWriter(activeEditor);
  return (
    <RibbonButton
      label="Select"
      icon={<MousePointer2 size={16} />}
      showLabel
      tip="Select text or objects in your document."
      menu={() => [
        {
          label: 'Select All',
          icon: <TextSelect size={14} />,
          shortcut: keyLabel('Mod-a'),
          onSelect: () => run(selectAll),
        },
        {
          label: 'Select Text with Similar Formatting',
          disabled: !selectSimilarText(editor),
          onSelect: () => run(selectSimilarText),
        },
      ]}
    />
  );
}
