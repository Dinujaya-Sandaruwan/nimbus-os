import { ArrowLeft, ArrowRight, MessageSquare, MessageSquarePlus, Trash2 } from 'lucide-react';

import { RibbonButton } from '@/components/office/RibbonButton';

import { activeSheetOf, useSheets, useSheetsStore } from '../../shared/store/store';

import {
  activeComment,
  canComment,
  COMMENTS_PANE,
  deleteAnnotations,
  newComment,
  selectionHasAnnotations,
  stepComment,
} from './comments';
import { notesLocked } from './notes';

/** Review > New Comment: starts a thread on the active cell, or replies to the one there. */
export function NewCommentButton() {
  const store = useSheetsStore();
  const enabled = useSheets(canComment);
  const reply = useSheets((state) => !!activeComment(state));
  return (
    <RibbonButton
      label={reply ? 'Reply to Comment' : 'New Comment'}
      icon={<MessageSquarePlus size={22} />}
      size="large"
      keys="Mod-Shift-F2"
      tip="Start a conversation about the selected cell, or reply to its thread."
      disabled={!enabled}
      onClick={() => newComment(store)}
    />
  );
}

/** Review > Comments' Delete: deletes the selected cells' threads and notes. */
export function DeleteCommentsButton() {
  const store = useSheetsStore();
  const enabled = useSheets((state) => selectionHasAnnotations(state) && !notesLocked(state));
  return (
    <RibbonButton
      label="Delete"
      icon={<Trash2 size={14} />}
      showLabel
      tip="Delete the comments and notes on the selected cells."
      disabled={!enabled}
      onClick={() => deleteAnnotations(store)}
    />
  );
}

/** Review > Previous Comment and Next Comment. */
export function StepCommentButton({ direction }: { direction: 1 | -1 }) {
  const store = useSheetsStore();
  const any = useSheets((state) => (activeSheetOf(state).comments ?? []).length > 0);
  return (
    <RibbonButton
      label={direction === 1 ? 'Next Comment' : 'Previous Comment'}
      icon={direction === 1 ? <ArrowRight size={14} /> : <ArrowLeft size={14} />}
      showLabel
      tip={`Go to the ${direction === 1 ? 'next' : 'previous'} comment on the sheet.`}
      disabled={!any}
      onClick={() => stepComment(store, direction)}
    />
  );
}

/** Review > Show Comments: docks the Comments pane, listing every thread on the sheet. */
export function ShowCommentsButton() {
  const store = useSheetsStore();
  const shown = useSheets((state) => state.pane === COMMENTS_PANE);
  return (
    <RibbonButton
      label="Show Comments"
      icon={<MessageSquare size={22} />}
      size="large"
      pressed={shown}
      tip="See every comment on the sheet in the Comments pane."
      onClick={() => store.getState().togglePane(COMMENTS_PANE)}
    />
  );
}
