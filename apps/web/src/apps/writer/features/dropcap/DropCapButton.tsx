import { CaseSensitive } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import type { MenuEntry } from '@/shell/menu/types';

import { activeEditor, openDialog, useWriter } from '../../shared/editor/store';

import { currentDropCap, DEFAULT_DROP_CAP, setDropCap } from './dropCap';
import { DROP_CAP_DIALOG } from './DropCapDialog';

/** Insert ▸ Text ▸ Drop Cap: the paragraph's first letter dropped, in the margin, or not. */
export function DropCapButton() {
  const run = useWriter((state) => state.run);
  const current = useWriter((state) => currentDropCap(activeEditor(state)));

  const menu = (): MenuEntry[] => {
    const keep = current ?? DEFAULT_DROP_CAP;
    return [
      { label: 'None', checked: current === null, onSelect: () => run(setDropCap(null)) },
      {
        label: 'Dropped',
        checked: current?.mode === 'drop',
        onSelect: () => run(setDropCap({ ...keep, mode: 'drop' })),
      },
      {
        label: 'In margin',
        checked: current?.mode === 'margin',
        onSelect: () => run(setDropCap({ ...keep, mode: 'margin' })),
      },
      { type: 'separator' },
      { label: 'Drop Cap Options…', onSelect: () => run(openDialog(DROP_CAP_DIALOG), false) },
    ];
  };

  return (
    <RibbonButton
      label="Drop Cap"
      icon={<CaseSensitive size={16} />}
      disabled={current === undefined}
      tip="Create a large capital letter at the beginning of a paragraph."
      menu={menu}
    />
  );
}
