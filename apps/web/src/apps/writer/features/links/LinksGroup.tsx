import { Link } from 'lucide-react';

import { openDialog, useWriter } from '../../shared/editor/store';
import { RibbonButton } from '../../shared/ui/RibbonButton';
import { RibbonGroup } from '../../shared/ui/RibbonGroup';

import { LINK_KEY } from './keymap';
import { LINK_DIALOG, linkAt } from './link';

/** Insert ▸ Links: links to web pages, files, e-mail and places in the document. */
export function LinksGroup() {
  const run = useWriter((state) => state.run);
  const editor = useWriter((state) => state.editor);
  const { $from } = editor.selection;

  return (
    <RibbonGroup label="Links">
      <RibbonButton
        label="Link"
        icon={<Link size={26} />}
        size="large"
        keys={LINK_KEY}
        tip="Create a link in your document for quick access to webpages and files. Links can also take you to places in your document."
        disabled={!$from.parent.inlineContent && !linkAt(editor)}
        onClick={() => run(openDialog(LINK_DIALOG), false)}
      />
    </RibbonGroup>
  );
}
