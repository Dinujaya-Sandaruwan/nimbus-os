import { SpellCheck, WholeWord } from 'lucide-react';
import { useReducer } from 'react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';

import { openDialog, showPane, useWriter } from '../../shared/editor/store';

import { WORD_COUNT_KEY } from './keymap';
import { checksAsYouType, setChecksAsYouType } from './personal';
import { SPELLING_KEY, SPELLING_PANE } from './spellingKeys';
import { WORD_COUNT_DIALOG } from './wordCount';

/** Review ▸ Proofing: the spelling, and how long the document or the selection is. */
export function ProofingGroup() {
  const run = useWriter((state) => state.runBody);
  const [, refresh] = useReducer((turn: number) => turn + 1, 0);
  return (
    <RibbonGroup label="Proofing">
      <RibbonButton
        label="Spelling"
        icon={<SpellCheck size={26} />}
        size="large"
        split
        keys={SPELLING_KEY}
        tip="Go through the words that aren't in the dictionary, one by one."
        onClick={() => run(showPane(SPELLING_PANE), false)}
        menu={() => [
          { label: 'Check Spelling', onSelect: () => run(showPane(SPELLING_PANE), false) },
          {
            label: 'Underline Errors as I Type',
            checked: checksAsYouType(),
            onSelect: () => {
              setChecksAsYouType(!checksAsYouType());
              refresh();
            },
          },
        ]}
      />
      <RibbonButton
        label="Word Count"
        icon={<WholeWord size={26} />}
        size="large"
        keys={WORD_COUNT_KEY}
        tip="Find out how many words, characters, paragraphs and lines are in the document."
        onClick={() => run(openDialog(WORD_COUNT_DIALOG), false)}
      />
    </RibbonGroup>
  );
}
