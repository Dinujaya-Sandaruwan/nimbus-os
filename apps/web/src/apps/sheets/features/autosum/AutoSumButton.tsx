import { Sigma } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheetsStore } from '../../shared/store/store';

import { AUTO_FUNCTIONS, autoSum } from './autoSum';

/**
 * AutoSum's split button, small in Home > Editing and `large` in Formulas >
 * Function Library: Sum on a click, the other functions on its arrow.
 */
export function AutoSumButton({ large }: { large?: boolean }) {
  const store = useSheetsStore();
  const after = () => store.getState().focus();
  return (
    <RibbonButton
      label="AutoSum"
      icon={<Sigma size={large ? 22 : 14} />}
      size={large ? 'large' : undefined}
      showLabel
      split
      keys="Alt-="
      tip="Automatically add it up. Your total will appear after the selected cells."
      onClick={() => {
        autoSum(store);
        after();
      }}
      menu={() =>
        AUTO_FUNCTIONS.map(([fn, label]) => ({
          label,
          onSelect: () => {
            autoSum(store, fn);
            after();
          },
        }))
      }
    />
  );
}
