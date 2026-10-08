import { Eye, FileText, LayoutGrid, Sheet } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import type { SheetViewMode } from '../../shared/model/sheet';
import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';
import { setWorkbookView, workbookViewOf } from '../../shared/store/view';

const VIEWS: { view: SheetViewMode; label: string; icon: typeof Sheet; tip: string }[] = [
  { view: 'normal', label: 'Normal', icon: Sheet, tip: 'View the document in Normal view.' },
  {
    view: 'pageBreakPreview',
    label: 'Page Break Preview',
    icon: LayoutGrid,
    tip: 'See where page breaks will appear when the document is printed.',
  },
  {
    view: 'pageLayout',
    label: 'Page Layout',
    icon: FileText,
    tip: 'See how the printed document will look, and where pages begin and end.',
  },
];

/** View > Workbook Views: Normal, Page Break Preview and Page Layout. */
export function ViewsGroup() {
  const store = useSheetsStore();
  const current = useSheets((state) => workbookViewOf(activeSheetOf(state)));
  return (
    <>
      {VIEWS.map(({ view, label, icon: Icon, tip }) => (
        <RibbonButton
          key={view}
          label={label}
          icon={<Icon size={22} />}
          size="large"
          pressed={current === view}
          tip={tip}
          onClick={() => {
            setWorkbookView(store, view);
            store.getState().focus();
          }}
        />
      ))}
      <RibbonButton label="Custom Views" icon={<Eye size={22} />} size="large" disabled />
    </>
  );
}
