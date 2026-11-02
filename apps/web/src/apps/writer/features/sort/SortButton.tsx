import { ArrowDownAZ } from 'lucide-react';
import { useMemo } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { activeEditor, openDialog, useWriter } from '../../shared/editor/store';

import { SORT_DIALOG, sortTarget } from './sort';

/** Home ▸ Paragraph ▸ Sort: open the Sort dialog, when there's something it can sort. */
export function SortButton() {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  const sortable = useMemo(() => sortTarget(editor) !== null, [editor]);
  return (
    <RibbonButton
      label="Sort"
      icon={<ArrowDownAZ size={16} />}
      tip="Arrange the current selection in alphabetical or numerical order."
      disabled={!sortable}
      onClick={() => run(openDialog(SORT_DIALOG), false)}
    />
  );
}
