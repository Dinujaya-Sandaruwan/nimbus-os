import { useMemo } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';
import type { MenuEntry } from '@/shell/menu/types';

import { selectionPara } from '../../shared/editor/paragraph';
import { activeEditor, openDialog, useSwatch, useWriter } from '../../shared/editor/store';

import { BorderIcon } from './BorderIcon';
import { BORDERS_DIALOG } from './bordersShading';
import {
  applyBorders,
  BORDER_CHOICES,
  hasBorders,
  isBorderChoice,
  type BorderChoice,
} from './borders';

const MENU: (BorderChoice | 'separator')[] = [
  'bottom',
  'top',
  'left',
  'right',
  'separator',
  'none',
  'all',
  'outside',
  'inside',
];

/** Home ▸ Paragraph ▸ Borders: the button draws the last choice made in its menu. */
export function BordersButton() {
  const editor = useWriter(activeEditor);
  const run = useWriter((state) => state.run);
  // Remembered with the colour buttons' swatches, as the split button's last pick.
  const [last, setLast] = useSwatch('borders', 'bottom');
  const choice: BorderChoice = isBorderChoice(last) ? last : 'bottom';
  const current = useMemo(() => selectionPara(editor), [editor]);

  const menu = (): MenuEntry[] => [
    ...MENU.map((entry): MenuEntry =>
      entry === 'separator'
        ? { type: 'separator' }
        : {
            label: BORDER_CHOICES[entry].label,
            icon: <BorderIcon choice={entry} />,
            checked: entry !== 'none' && hasBorders(current, entry),
            onSelect: () => {
              setLast(entry);
              run(applyBorders(entry));
            },
          },
    ),
    { type: 'separator' },
    { label: 'Borders and Shading…', onSelect: () => run(openDialog(BORDERS_DIALOG), false) },
  ];

  return (
    <RibbonButton
      label={BORDER_CHOICES[choice].label}
      icon={<BorderIcon choice={choice} />}
      tip="Add or remove borders from your selection."
      split
      onClick={() => run(applyBorders(choice))}
      menu={menu}
    />
  );
}
