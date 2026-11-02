import { MessageSquarePlus } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';
import { RibbonGroup } from '@/components/office/RibbonGroup';

import { useWriter } from '../../shared/editor/store';

import { newComment } from './comments';
import { COMMENT_KEY, currentAuthor, insertComment } from './plugin';

/** Insert ▸ Comments: a note on the selection, for the writer or the people they share with. */
export function CommentsGroup() {
  const run = useWriter((state) => state.run);
  const editor = useWriter((state) => state.editor);
  // Comments are on the body; Word has none in headers and footers.
  const story = useWriter((state) => state.story !== null);

  return (
    <RibbonGroup label="Comments">
      <RibbonButton
        label="Comment"
        icon={<MessageSquarePlus size={26} />}
        size="large"
        keys={COMMENT_KEY}
        tip="Add a note about this part of the document."
        disabled={story || !newComment(currentAuthor())(editor)}
        onClick={() => run(insertComment, false)}
      />
    </RibbonGroup>
  );
}
