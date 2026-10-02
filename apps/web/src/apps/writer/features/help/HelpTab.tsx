import { CircleHelp } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';

import { togglePane, useWriter } from '../../shared/editor/store';

import { HELP_KEY, HELP_PANE } from './help';

/** Help: the Help pane of shortcuts and tips. */
export function HelpTab() {
  const run = useWriter((state) => state.runBody);
  const open = useWriter((state) => state.pane === HELP_PANE);
  return (
    <RibbonGroup label="Help">
      <RibbonButton
        label="Help"
        icon={<CircleHelp size={26} />}
        size="large"
        keys={HELP_KEY}
        pressed={open}
        tip="Find the shortcut for a command, and tips on using Writer."
        onClick={() => run(togglePane(HELP_PANE), false)}
      />
    </RibbonGroup>
  );
}
