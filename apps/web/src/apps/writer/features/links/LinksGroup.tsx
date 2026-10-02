import { Bookmark, Link, SquareArrowOutUpRight } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';

import { activeEditor, openDialog, useWriter } from '../../shared/editor/store';

import { BOOKMARK_DIALOG } from './bookmark';
import { CROSS_REFERENCE_DIALOG } from './crossReference';
import { LINK_KEY } from './keymap';
import { LINK_DIALOG, linkAt } from './link';

/** Insert ▸ Links: links to web pages, files, e-mail and places in the document. */
export function LinksGroup() {
  const run = useWriter((state) => state.run);
  const editor = useWriter(activeEditor);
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
      <RibbonButton
        label="Bookmark"
        icon={<Bookmark size={26} />}
        size="large"
        tip="Add a bookmark to give a name to this point in your document. You can use it to link to or to go to this place."
        disabled={!$from.parent.inlineContent}
        onClick={() => run(openDialog(BOOKMARK_DIALOG), false)}
      />
      <RibbonButton
        label="Cross-reference"
        icon={<SquareArrowOutUpRight size={26} />}
        size="large"
        tip="Refer to specific places in your document, such as headings. A cross-reference is a link, so you can jump to what it refers to."
        disabled={!$from.parent.inlineContent}
        onClick={() => run(openDialog(CROSS_REFERENCE_DIALOG), false)}
      />
    </RibbonGroup>
  );
}
