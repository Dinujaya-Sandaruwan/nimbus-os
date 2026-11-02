import { ImagePlay } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';

import { useWriter } from '../../shared/editor/store';

import { CAPTION_LABELS, insertCaption } from './caption';

/** References ▸ Captions: a numbered caption under a figure or over a table. */
export function CaptionGroup() {
  const run = useWriter((state) => state.runBody);
  const inStory = useWriter((state) => state.story !== null);
  return (
    <RibbonGroup label="Captions">
      <RibbonButton
        label="Insert Caption"
        size="large"
        icon={<ImagePlay size={26} />}
        disabled={inStory}
        tip="Number a figure, table or equation with a caption that counts up by itself. Update the numbers with F9."
        menu={() =>
          CAPTION_LABELS.map((label) => ({ label, onSelect: () => run(insertCaption(label)) }))
        }
      />
    </RibbonGroup>
  );
}
