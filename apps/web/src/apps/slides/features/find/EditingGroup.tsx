/** Home's Editing group: finding, replacing and selecting everything. */
import { MousePointerSquareDashed, Replace, Search } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';
import { Rows } from '@/components/office/RibbonGroup';

import { selectAll } from '../../shared/store/ops';
import { useSlidesApi } from '../../shared/store/store';

export function EditingGroup() {
  const store = useSlidesApi();
  const open = () => store.getState().set({ dialog: 'find' });
  return (
    <RibbonGroup label="Editing">
      <Rows>
        <RibbonButton
          label="Find"
          showLabel
          icon={<Search size={16} />}
          keys="Mod-f"
          onClick={open}
        />
        <RibbonButton
          label="Replace"
          showLabel
          icon={<Replace size={16} />}
          keys="Mod-h"
          onClick={open}
        />
        <RibbonButton
          label="Select All"
          showLabel
          icon={<MousePointerSquareDashed size={16} />}
          keys="Mod-a"
          onClick={() => selectAll(store)}
        />
      </Rows>
    </RibbonGroup>
  );
}
