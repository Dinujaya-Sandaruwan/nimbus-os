import { SeparatorHorizontal, WrapText } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { insertLineBreak, insertPageBreak } from '../../shared/editor/base';
import { activeEditor, useWriter } from '../../shared/editor/store';

/**
 * Layout ▸ Breaks: where a page or line ends early. Column and section
 * breaks aren't offered, as pages have one column and one section.
 */
export function BreaksButton() {
  const run = useWriter((state) => state.run);
  const editor = useWriter(activeEditor);
  return (
    <RibbonButton
      label="Breaks"
      showLabel
      icon={<SeparatorHorizontal size={16} />}
      tip="Add page breaks and text wrapping breaks to your document."
      menu={() => [
        { type: 'header', label: 'Page Breaks' },
        {
          label: 'Page — Mark the point at which one page ends and the next page begins.',
          icon: <SeparatorHorizontal size={14} />,
          disabled: !insertPageBreak(editor),
          onSelect: () => run(insertPageBreak),
        },
        {
          label: 'Text Wrapping — Separate text around objects on web pages.',
          icon: <WrapText size={14} />,
          onSelect: () => run(insertLineBreak),
        },
      ]}
    />
  );
}
