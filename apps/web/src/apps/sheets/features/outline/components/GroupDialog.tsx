import { useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Radio, Section } from '@/components/office/DialogFields';

import type { Axis } from '../logic/group';

/**
 * Group or Ungroup with a selection that isn't whole rows or columns:
 * Excel asks which to group, rows first.
 */
export function GroupDialog({
  ungroup = false,
  initial = 'rows',
  onOk,
  onCancel,
}: {
  ungroup?: boolean;
  initial?: Axis;
  onOk: (axis: Axis) => void;
  onCancel: () => void;
}) {
  const name = useId();
  const [axis, setAxis] = useState<Axis>(initial);
  return (
    <Dialog
      title={ungroup ? 'Ungroup' : 'Group'}
      width={220}
      onOk={() => onOk(axis)}
      onCancel={onCancel}
    >
      <Section title={ungroup ? 'Ungroup' : 'Group'}>
        <Radio
          label="Rows"
          name={name}
          checked={axis === 'rows'}
          onChange={() => setAxis('rows')}
        />
        <Radio
          label="Columns"
          name={name}
          checked={axis === 'cols'}
          onChange={() => setAxis('cols')}
        />
      </Section>
    </Dialog>
  );
}
