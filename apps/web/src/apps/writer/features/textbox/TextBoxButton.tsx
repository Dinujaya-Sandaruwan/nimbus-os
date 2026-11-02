import { SquareDashedText } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import type { MenuEntry } from '@/shell/menu/types';

import { activeEditor, useWriter } from '../../shared/editor/store';

import { startDrawing } from './draw';
import { anchorPos, DESIGNS, insertTextBox, type TextBoxDesign } from './textBox';

/** Insert ▸ Text ▸ Text Box: one of Word's built-in boxes, placeholder text and all, or one drawn. */
export function TextBoxButton() {
  const run = useWriter((state) => state.run);
  const set = useWriter((state) => state.set);
  const disabled = useWriter((state) => anchorPos(activeEditor(state)) === null);

  const menu = (): MenuEntry[] => [
    { type: 'header', label: 'Built-in' },
    ...(Object.keys(DESIGNS) as TextBoxDesign[]).map((design) => ({
      label: DESIGNS[design].label,
      onSelect: () => {
        if (run(insertTextBox(design))) set({ tab: 'shape-format' });
      },
    })),
    { type: 'separator' },
    { label: 'Draw Text Box', onSelect: () => run(startDrawing) },
  ];

  return (
    <RibbonButton
      label="Text Box"
      size="large"
      icon={<SquareDashedText size={28} />}
      disabled={disabled}
      tip="Choose from a gallery of preformatted text boxes."
      menu={menu}
    />
  );
}
