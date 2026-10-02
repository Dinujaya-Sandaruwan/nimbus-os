import { useId, useState } from 'react';

import { Dialog } from '@/components/office/Dialog';
import { Radio } from '@/components/office/DialogFields';

import { useWriter } from '../../shared/editor/store';

import { updateToc } from './toc';

/**
 * References ▸ Update Table: renumbers the entries' pages, keeping any
 * typed over by hand, or lists the headings afresh.
 */
export function UpdateTocDialog({ onClose }: { onClose: () => void }) {
  const run = useWriter((state) => state.runBody);
  const [pagesOnly, setPagesOnly] = useState(true);
  const name = useId();

  return (
    <Dialog
      title="Update Table of Contents"
      width={340}
      onCancel={onClose}
      onOk={() => {
        onClose();
        run(updateToc(pagesOnly));
      }}
    >
      <p>Writer is updating the table of contents. Select one of the following options:</p>
      <Radio
        label="Update page numbers only"
        name={name}
        checked={pagesOnly}
        onChange={() => setPagesOnly(true)}
      />
      <Radio
        label="Update entire table"
        name={name}
        checked={!pagesOnly}
        onChange={() => setPagesOnly(false)}
      />
    </Dialog>
  );
}
