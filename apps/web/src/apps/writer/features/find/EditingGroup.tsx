import { ArrowRight, Replace, Search } from 'lucide-react';
import type { ReactNode } from 'react';

import { keyLabel } from '@/components/office/keys';
import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';

import { openDialog, useWriter } from '../../shared/editor/store';

import { findInPane } from './commands';
import { FIND_DIALOG } from './findDialog';
import { FIND_KEY, GO_TO_KEY, REPLACE_KEY } from './keymap';

/** Home ▸ Editing: Find and Replace, then the Select menu another feature brings. */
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
            split
            keys={FIND_KEY}
            tip="Find text or other content in the document."
            onClick={() => run(findInPane, false)}
            menu={() => [
              {
                label: 'Find',
                icon: <Search size={14} />,
                shortcut: keyLabel(FIND_KEY),
                onSelect: () => run(findInPane, false),
              },
              {
                label: 'Advanced Find…',
                onSelect: () => run(openDialog(FIND_DIALOG, 'find'), false),
              },
              {
                label: 'Go To…',
                icon: <ArrowRight size={14} />,
                shortcut: keyLabel(GO_TO_KEY),
                onSelect: () => run(openDialog(FIND_DIALOG, 'goto'), false),
              },
            ]}
          />
        </Row>
        <Row>
          <RibbonButton
            label="Replace"
            icon={<Replace size={16} />}
            showLabel
            keys={REPLACE_KEY}
            tip="Search for text you'd like to change and replace it with something else."
            onClick={() => run(openDialog(FIND_DIALOG, 'replace'), false)}
          />
        </Row>
        {select && <Row>{select}</Row>}
      </Rows>
    </RibbonGroup>
  );
}
