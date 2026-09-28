import { SquareDashedText } from 'lucide-react';

import type { MenuEntry } from '@/shell/menu/types';

import { activeEditor, useWriter } from '../../shared/editor/store';
import { RibbonButton } from '../../shared/ui/RibbonButton';

import { anchorPos, DESIGNS, insertTextBox, type TextBoxDesign } from './textBox';

/** Insert ▸ Text ▸ Text Box: one of Word's built-in boxes, placeholder text and all. */
export function TextBoxButton() {
  const run = useWriter((state) => state.run);
  const disabled = useWriter((state) => anchorPos(activeEditor(state)) === null);

  const menu = (): MenuEntry[] => [
    { type: 'header', label: 'Built-in' },
    ...(Object.keys(DESIGNS) as TextBoxDesign[]).map((design) => ({
      label: DESIGNS[design].label,
      onSelect: () => run(insertTextBox(design)),
    })),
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
