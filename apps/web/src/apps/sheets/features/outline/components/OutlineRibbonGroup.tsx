import { Group, Minus, Plus, Sigma, Ungroup } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup, Rows } from '@/components/office/RibbonGroup';

import { useSheetsStore } from '../../../shared/store/store';
import {
  OUTLINE_SETTINGS,
  autoOutlineSelection,
  clearSheetOutline,
  groupSelection,
  openSubtotal,
  setDetail,
} from '../outlineCommands';

/**
 * Data > Outline: Group with Auto Outline under its arrow, Ungroup with
 * Clear Outline, Subtotal, Show and Hide Detail, and the Settings launcher.
 */
export function OutlineRibbonGroup() {
  const store = useSheetsStore();
  return (
    <RibbonGroup
      label="Outline"
      launcher={{
        label: 'Outline Settings',
        onClick: () => store.getState().openDialog(OUTLINE_SETTINGS),
      }}
    >
      <RibbonButton
        label="Group"
        icon={<Group size={22} />}
        size="large"
        split
        tip="Tie a range of cells together so that they can be collapsed or expanded."
        onClick={() => groupSelection(store)}
        menu={() => [
          { label: 'Group...', onSelect: () => groupSelection(store) },
          { label: 'Auto Outline', onSelect: () => autoOutlineSelection(store) },
        ]}
      />
      <RibbonButton
        label="Ungroup"
        icon={<Ungroup size={22} />}
        size="large"
        split
        tip="Ungroup a range of cells that were previously grouped."
        onClick={() => groupSelection(store, true)}
        menu={() => [
          { label: 'Ungroup...', onSelect: () => groupSelection(store, true) },
          { label: 'Clear Outline', onSelect: () => clearSheetOutline(store) },
        ]}
      />
      <RibbonButton
        label="Subtotal"
        icon={<Sigma size={22} />}
        size="large"
        tip="Total several rows of related data together by automatically inserting subtotals and totals for the selected cells."
        onClick={() => openSubtotal(store)}
      />
      <Rows>
        <RibbonButton
          label="Show Detail"
          icon={<Plus size={14} />}
          tip="Expand a collapsed group of cells."
          onClick={() => setDetail(store, true)}
        />
        <RibbonButton
          label="Hide Detail"
          icon={<Minus size={14} />}
          tip="Collapse a group of cells."
          onClick={() => setDetail(store, false)}
        />
      </Rows>
    </RibbonGroup>
  );
}
