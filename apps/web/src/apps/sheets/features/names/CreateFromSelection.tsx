import { useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Check } from '@/components/office/DialogFields';

import { activeSheetOf, useSheetsStore } from '../../shared/store/store';

import { guessSides, namesFromSelection, type NameSides } from './nameRules';
import styles from './Names.module.css';

const SIDES: readonly [keyof NameSides, string][] = [
  ['top', 'Top row'],
  ['left', 'Left column'],
  ['bottom', 'Bottom row'],
  ['right', 'Right column'],
];

/**
 * Create Names from Selection (Ctrl+Shift+F3): names each row or column of
 * the selection after the labels along the sides ticked, which start as
 * Excel guesses them from where the text is.
 */
export function CreateFromSelection({ onClose }: { onClose: () => void }) {
  const store = useSheetsStore();
  const [sides, setSides] = useState<NameSides>(() => {
    const state = store.getState();
    const range = state.selection.ranges[0];
    return range
      ? guessSides(activeSheetOf(state), range)
      : { top: false, left: false, bottom: false, right: false };
  });

  const ok = () => {
    onClose();
    const state = store.getState();
    const sheet = activeSheetOf(state);
    const names = state.selection.ranges.flatMap((range) =>
      namesFromSelection(sheet, range, sides),
    );
    if (names.length === 0) return;
    state.transact('Create Names', (tx) => {
      for (const entry of names) tx.defineName(entry);
    });
  };

  return (
    <Dialog title="Create Names from Selection" onOk={ok} onCancel={onClose} width={300}>
      <p>Create names from values in the:</p>
      <div className={styles.checks}>
        {SIDES.map(([side, label]) => (
          <Check
            key={side}
            label={label}
            checked={sides[side]}
            onChange={(checked) => setSides((current) => ({ ...current, [side]: checked }))}
          />
        ))}
      </div>
    </Dialog>
  );
}
