import { Search } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { useSheetsStore } from '../../shared/store/store';

import { findMenu } from './findMenu';

/** Home > Editing's Find & Select: Find, Replace, Go To and quick ways to select kinds of cell. */
export function FindSelectButton() {
  const store = useSheetsStore();
  return (
    <RibbonButton
      label="Find & Select"
      icon={<Search size={22} />}
      size="large"
      tip="Find and select specific text, formatting or type of information within the workbook. You can also replace the information with new text or formatting."
      menu={() => findMenu(store)}
    />
  );
}
