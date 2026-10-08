import { Zap } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheetsStore } from '../../shared/store/store';

import { runFlashFill } from './dataToolCommands';

/** Data > Flash Fill: fills the active cell's column from the examples typed in it. */
export function FlashFillButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Flash Fill"
      icon={<Zap size={14} />}
      keys="Mod-E"
      tip="Flash Fill: automatically fill in values. Enter a couple of examples you want as output and keep the active cell in the column you want filled in."
      onClick={() => runFlashFill(store)}
    />
  );
}
