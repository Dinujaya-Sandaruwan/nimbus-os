import { ArrowDownToLine } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheetsStore } from '../../shared/store/store';

import { fillMenu } from './fillMenu';

/** Home > Editing's Fill: a menu of ways to fill the selection from its edge, or with a series. */
export function FillButton({ flashFill }: { flashFill?: () => void }) {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Fill"
      icon={<ArrowDownToLine size={14} />}
      showLabel
      tip="Continue a pattern into one or more adjacent cells. You can fill cells in any direction and into any range of adjacent cells."
      menu={() => fillMenu(store, flashFill)}
    />
  );
}
