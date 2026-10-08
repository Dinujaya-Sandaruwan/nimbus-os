import { Sigma } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheetsStore } from '../../shared/store/store';

import { AUTO_FUNCTIONS, autoSum } from './autoSum';

/** Home > Editing's AutoSum split button: Sum on a click, the other functions on its arrow. */
export function AutoSumButton() {
  const store = useSheetsStore();
  const after = () => store.getState().focus();
  return (
    <RibbonButton
      label="AutoSum"
      icon={<Sigma size={14} />}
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
