import { Search } from 'lucide-react';
import type { ReactNode } from 'react';

import { useWriter } from '../../shared/editor/store';
import { RibbonGroup, Row, Rows } from '../../shared/ui/RibbonGroup';
import { RibbonButton } from '../../shared/ui/RibbonButton';

import { findInPane } from './commands';
import { FIND_KEY } from './keymap';

/** Home ▸ Editing: Find, then the Select menu another feature brings. */
export function EditingGroup({ select }: { select?: ReactNode }) {
  const run = useWriter((state) => state.run);
  return (
    <RibbonGroup label="Editing">
      <Rows>
        <Row>
          <RibbonButton
            label="Find"
            icon={<Search size={16} />}
            showLabel
            keys={FIND_KEY}
            tip="Find text or other content in the document."
            onClick={() => run(findInPane, false)}
          />
        </Row>
        {select && <Row>{select}</Row>}
      </Rows>
    </RibbonGroup>
  );
}
