import { useMemo } from 'react';

import type { MenuEntry } from '@/shell/menu/types';

import { selectionPara } from '../../shared/editor/paragraph';
import { useSwatch, useWriter } from '../../shared/editor/store';
import { RibbonButton } from '../../shared/ui/RibbonButton';

import {
  applyBorders,
  BORDER_CHOICES,
  hasBorders,
  isBorderChoice,
  type BorderChoice,
  type BorderSide,
} from './borders';

/** Where each side's line runs in the 16px icon. */
const LINES: Record<BorderSide, string> = {
  top: 'M2.5 2.5h11',
  bottom: 'M2.5 13.5h11',
  left: 'M2.5 2.5v11',
  right: 'M13.5 2.5v11',
  between: 'M2.5 8h11',
};

/** Word's border glyph: a dotted grid with the chosen sides drawn solid. */
function BorderIcon({ choice }: { choice: BorderChoice }) {
  const { sides } = BORDER_CHOICES[choice];
  return (
    <svg width={16} height={16} viewBox="0 0 16 16" fill="none" aria-hidden>
      <path
        d="M2.5 2.5h11v11h-11zM2.5 8h11M8 2.5v11"
        stroke="currentColor"
        strokeOpacity={0.45}
        strokeDasharray="1 1.5"
      />
      {sides.map((side) => (
        <path key={side} d={LINES[side]} stroke="currentColor" strokeWidth={1.5} />
      ))}
    </svg>
  );
}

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
  const editor = useWriter((state) => state.editor);
  const run = useWriter((state) => state.run);
  // Remembered with the colour buttons' swatches, as the split button's last pick.
  const [last, setLast] = useSwatch('borders', 'bottom');
  const choice: BorderChoice = isBorderChoice(last) ? last : 'bottom';
  const current = useMemo(() => selectionPara(editor), [editor]);

  const menu = (): MenuEntry[] =>
    MENU.map((entry) =>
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
    );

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
