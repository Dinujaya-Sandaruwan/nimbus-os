import { Blocks } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import type { MenuEntry } from '@/shell/menu/types';

import { openDialog, useWriter } from '../../shared/editor/store';

import { PROPERTY_FIELDS } from './catalog';
import { FIELD_DIALOG } from './FieldDialog';
import { insertField } from './fields';

/** Insert ▸ Text ▸ Quick Parts: a document property, or any field. */
export function QuickPartsButton() {
  const run = useWriter((state) => state.run);
  const fileName = useWriter((state) => state.name);

  const menu = (): MenuEntry[] => [
    {
      label: 'Document Property',
      submenu: PROPERTY_FIELDS.map(({ label, code }) => ({
        label,
        onSelect: () => run(insertField(code, { now: new Date(), fileName }, `[${label}]`)),
      })),
    },
    { label: 'Field…', onSelect: () => run(openDialog(FIELD_DIALOG), false) },
  ];

  return (
    <RibbonButton
      label="Quick Parts"
      icon={<Blocks size={16} />}
      tip="Insert a document property or a field."
      menu={menu}
    />
  );
}
