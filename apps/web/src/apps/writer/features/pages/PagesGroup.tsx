import { BookOpen, FilePlus2, SeparatorHorizontal } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';

import { insertPageBreak } from '../../shared/editor/base';
import { activeEditor, useWriter } from '../../shared/editor/store';

import { insertBlankPage } from './blankPage';
import { COVER_PAGES, insertCoverPage } from './coverPage';

/** Insert ▸ Pages: a cover page, a blank page, or a break to start the next page. */
export function PagesGroup() {
  const run = useWriter((state) => state.run);
  const editor = useWriter(activeEditor);
  const canBreak = insertPageBreak(editor);
  return (
    <RibbonGroup label="Pages">
      <Rows>
        <Row>
          <RibbonButton
            label="Cover Page"
            icon={<BookOpen size={16} />}
            showLabel
            tip="Start the document with a page for its title, subtitle, author and date."
            disabled={!canBreak}
            menu={() =>
              COVER_PAGES.map(({ id, label }) => ({
                label,
                onSelect: () => run(insertCoverPage(id)),
              }))
            }
          />
        </Row>
        <Row>
          <RibbonButton
            label="Blank Page"
            icon={<FilePlus2 size={16} />}
            showLabel
            tip="Add a new blank page at the cursor."
            disabled={!canBreak}
            onClick={() => run(insertBlankPage)}
          />
        </Row>
        <Row>
          <RibbonButton
            label="Page Break"
            icon={<SeparatorHorizontal size={16} />}
            showLabel
            keys="Mod-Enter"
            tip="End the page here and move to the next page."
            disabled={!canBreak}
            onClick={() => run(insertPageBreak)}
          />
        </Row>
      </Rows>
    </RibbonGroup>
  );
}
