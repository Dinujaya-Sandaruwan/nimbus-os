/** The ribbon's tabs, gathered from the features that own their controls. */
import type { TabDef } from '@/components/office/OfficeRibbon';

import { HomeTab } from './HomeTab';

export function useRibbonTabs(): TabDef[] {
  return [{ id: 'home', label: 'Home', content: <HomeTab />, keyTip: 'H' }];
}
