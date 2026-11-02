/** Arrange: order, group, align and turn, for Home and the shape and picture tabs. */
import { Group, Layers, Move3d, RotateCw } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import type { MenuEntry } from '@/shell/menu/types';

import { useSelected } from '../../shared/store/hooks';
import {
  alignSelected,
  distributeSelected,
  flipSelected,
  groupSelected,
  orderSelected,
  rotateSelected,
  ungroupSelected,
  type Store,
} from '../../shared/store/ops';
import { useSlidesApi } from '../../shared/store/store';

function orderMenu(store: Store): MenuEntry[] {
  return [
    { label: 'Bring to Front', onSelect: () => orderSelected(store, 'front', 'Bring to Front') },
    { label: 'Bring Forward', onSelect: () => orderSelected(store, 'forward', 'Bring Forward') },
    { label: 'Send Backward', onSelect: () => orderSelected(store, 'backward', 'Send Backward') },
    { label: 'Send to Back', onSelect: () => orderSelected(store, 'back', 'Send to Back') },
  ];
}

function alignMenu(store: Store, count: number): MenuEntry[] {
  return [
    { type: 'header', label: count > 1 ? 'To each other' : 'To the slide' },
    { label: 'Align Left', onSelect: () => alignSelected(store, 'left') },
    { label: 'Align Center', onSelect: () => alignSelected(store, 'center') },
    { label: 'Align Right', onSelect: () => alignSelected(store, 'right') },
    { type: 'separator' },
    { label: 'Align Top', onSelect: () => alignSelected(store, 'top') },
    { label: 'Align Middle', onSelect: () => alignSelected(store, 'middle') },
    { label: 'Align Bottom', onSelect: () => alignSelected(store, 'bottom') },
    { type: 'separator' },
    {
      label: 'Distribute Horizontally',
      disabled: count < 3,
      onSelect: () => distributeSelected(store, 'x'),
    },
    {
      label: 'Distribute Vertically',
      disabled: count < 3,
      onSelect: () => distributeSelected(store, 'y'),
    },
  ];
}

function rotateMenu(store: Store): MenuEntry[] {
  return [
    { label: 'Rotate Right 90°', onSelect: () => rotateSelected(store, 90) },
    { label: 'Rotate Left 90°', onSelect: () => rotateSelected(store, -90) },
    { type: 'separator' },
    { label: 'Flip Vertical', onSelect: () => flipSelected(store, 'flipV') },
    { label: 'Flip Horizontal', onSelect: () => flipSelected(store, 'flipH') },
  ];
}

export function ArrangeButtons() {
  const store = useSlidesApi();
  const selected = useSelected();
  const none = selected.length === 0;
  const canUngroup = selected.some((each) => each.kind === 'group');
  return (
    <>
      <RibbonButton
        label="Order"
        showLabel
        icon={<Layers size={16} />}
        disabled={none}
        menu={() => orderMenu(store)}
      />
      <RibbonButton
        label="Align"
        showLabel
        icon={<Move3d size={16} />}
        disabled={none}
        menu={() => alignMenu(store, selected.length)}
      />
      <RibbonButton
        label="Group"
        showLabel
        icon={<Group size={16} />}
        disabled={selected.length < 2 && !canUngroup}
        menu={() => [
          {
            label: 'Group',
            shortcut: 'Ctrl+G',
            disabled: selected.length < 2,
            onSelect: () => groupSelected(store),
          },
          {
            label: 'Ungroup',
            shortcut: 'Ctrl+Shift+G',
            disabled: !canUngroup,
            onSelect: () => ungroupSelected(store),
          },
        ]}
      />
      <RibbonButton
        label="Rotate"
        showLabel
        icon={<RotateCw size={16} />}
        disabled={none}
        menu={() => rotateMenu(store)}
      />
    </>
  );
}
