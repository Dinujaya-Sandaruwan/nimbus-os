import { WholeWord } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';

import { openDialog, useWriter } from '../../shared/editor/store';

import { WORD_COUNT_KEY } from './keymap';
import { WORD_COUNT_DIALOG } from './wordCount';

/** Review ▸ Proofing: how long the document or the selection is. */
export function ProofingGroup() {
  const run = useWriter((state) => state.runBody);
  return (
    <RibbonGroup label="Proofing">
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
