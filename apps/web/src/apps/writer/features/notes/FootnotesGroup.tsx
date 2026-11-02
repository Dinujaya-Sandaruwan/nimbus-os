import { ArrowDownToLine, NotebookText, Superscript, TextSearch } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup, Row, Rows } from '@/components/office/RibbonGroup';

import { useWriter } from '../../shared/editor/store';

import { goToNote, insertNote, nearestNote, noteStoryName } from './notes';

/**
 * References ▸ Footnotes: put in a footnote or endnote and type its text,
 * go from one note's reference to the next, and open a note to read.
 */
export function FootnotesGroup() {
  const run = useWriter((state) => state.runBody);
  const set = useWriter((state) => state.set);
  const inStory = useWriter((state) => state.story !== null);
  const nearest = useWriter((state) => nearestNote(state.editor)?.pos ?? null);

  return (
    <RibbonGroup label="Footnotes">
      <RibbonButton
        label="Insert Footnote"
        size="large"
        icon={<Superscript size={26} />}
        disabled={inStory}
        tip="Add a note at the bottom of the page, to comment on or cite something in the text."
        onClick={() => run(insertNote('foot'), false)}
      />
      <Rows>
        <Row>
          <RibbonButton
            label="Insert Endnote"
            showLabel
            icon={<ArrowDownToLine size={16} />}
            disabled={inStory}
            keys="Mod-Alt-d"
            tip="Add a note at the end of the document."
            onClick={() => run(insertNote('end'), false)}
          />
        </Row>
        <Row>
          <RibbonButton
            label="Next Footnote"
            showLabel
            split
            icon={<TextSearch size={16} />}
            disabled={inStory}
            tip="Go to the next footnote in the document."
            onClick={() => run(goToNote('foot'))}
            menu={() => [
              { label: 'Next Footnote', onSelect: () => run(goToNote('foot')) },
              { label: 'Previous Footnote', onSelect: () => run(goToNote('foot', true)) },
              { label: 'Next Endnote', onSelect: () => run(goToNote('end')) },
              { label: 'Previous Endnote', onSelect: () => run(goToNote('end', true)) },
            ]}
          />
        </Row>
        <Row>
          <RibbonButton
            label="Show Notes"
            showLabel
            icon={<NotebookText size={16} />}
            disabled={inStory || nearest === null}
            tip="Open the note nearest the cursor, to read or edit its text."
            onClick={() => {
              if (nearest !== null) set({ storyName: noteStoryName(nearest) });
            }}
          />
        </Row>
      </Rows>
    </RibbonGroup>
  );
}
