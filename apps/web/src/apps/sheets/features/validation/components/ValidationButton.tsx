import { ShieldCheck } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { activeSheetOf, useSheetsStore } from '../../../shared/store/store';
import { circleInvalidData, circled, clearValidationCircles } from '../circles';
import { openDataValidation } from '../validationCommands';

/** Data > Data Validation: the dialog, and a menu with the circles for invalid data. */
export function DataValidationButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Data Validation"
      icon={<ShieldCheck size={14} />}
      split
      tip="Data Validation: pick from a list of rules to limit the type of data that can be entered in a cell."
      onClick={() => openDataValidation(store)}
      menu={() => [
        { label: 'Data Validation...', onSelect: () => openDataValidation(store) },
        { label: 'Circle Invalid Data', onSelect: () => circleInvalidData(store) },
        {
          label: 'Clear Validation Circles',
          disabled: !circled(store, activeSheetOf(store.getState()).id),
          onSelect: () => clearValidationCircles(store),
        },
      ]}
    />
  );
}
