import { Eraser } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheetsStore } from '../../shared/store/store';

import { clearMenu } from './clear';

/** Home > Editing's Clear: a menu of what to take away from the selected cells. */
export function ClearButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Clear"
      icon={<Eraser size={14} />}
      showLabel
      tip="Delete everything in the cell, or remove just the formatting, contents, comments or hyperlinks."
      menu={() => clearMenu(store)}
    />
  );
}
