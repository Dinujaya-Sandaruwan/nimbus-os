import { Link } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { sheetForbids } from '../../shared/model/protection';
import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import { openLinkDialog } from './links';

/** Insert > Link. */
export function LinkButton() {
  const store = useSheetsStore();
  const locked = useSheets((state) => sheetForbids(activeSheetOf(state), 'insertHyperlinks'));
  return (
    <RibbonButton
      label="Link"
      icon={<Link size={22} />}
      size="large"
      tip="Link (Ctrl+K): create a link in your document for quick access to web pages and files, or to a place in the workbook."
      disabled={locked}
      onClick={() => openLinkDialog(store)}
    />
  );
}
