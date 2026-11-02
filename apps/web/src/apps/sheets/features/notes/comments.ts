import { createStore, useStore, type StoreApi } from 'zustand';

import type { CellRef } from '../../shared/model/address';
import {
  commentAt,
  commentsInOrder,
  newPostId,
  type CommentPost,
  type CommentThread,
} from '../../shared/model/comment';
import { noteAt } from '../../shared/model/note';
import { sheetForbids } from '../../shared/model/protection';
import { rangesContain } from '../../shared/model/rangeList';
import { clearComments, clearNotes } from '../../shared/store/clearing';
import { authorName } from '../../shared/store/options';
import { cellSelection } from '../../shared/store/selection';
import { activeSheetOf, type Sheets, type SheetsStore } from '../../shared/store/store';
import { sheetOf } from '../../shared/store/tx';

import { notesLocked, notesView, type NotePlace } from './notes';

/** The name Review > Show Comments docks its pane by. */
export const COMMENTS_PANE = 'comments';

/**
 * What the comments show beside a window's grid, kept beside its store:
 * the cell the pointer rests on, and the thread open for typing in.
 */
interface CommentsView {
  hover: NotePlace | null;
  open: NotePlace | null;
}

const views = new WeakMap<SheetsStore, StoreApi<CommentsView>>();

export function commentsView(store: SheetsStore): StoreApi<CommentsView> {
  let found = views.get(store);
  if (!found) {
    found = createStore<CommentsView>()(() => ({ hover: null, open: null }));
    views.set(store, found);
  }
  return found;
}

export function useCommentsView<T>(store: SheetsStore, pick: (view: CommentsView) => T): T {
  return useStore(commentsView(store), pick);
}

export const samePlace = (a: NotePlace | null, b: NotePlace | null): boolean =>
  a === b || (!!a && !!b && a.sheetId === b.sheetId && a.row === b.row && a.col === b.col);

/** The thread on the active cell. */
export function activeComment(state: Sheets): CommentThread | undefined {
  const { row, col } = state.selection.active;
  return commentAt(activeSheetOf(state).comments, row, col);
}

/** Whether New Comment can start a thread on the active cell: not locked, and no note there. */
export function canComment(state: Sheets): boolean {
  const { row, col } = state.selection.active;
  return !notesLocked(state) && !noteAt(activeSheetOf(state).notes, row, col);
}

/** Whether any selected cell has a thread or a note, for Review's Delete. */
export function selectionHasAnnotations(state: Sheets): boolean {
  const sheet = activeSheetOf(state);
  const on = ({ row, col }: CellRef) => rangesContain(state.selection.ranges, row, col);
  return (sheet.comments ?? []).some(on) || (sheet.notes ?? []).some(on);
}

/** The thread at `place`, wherever it is. */
export function threadAt(state: Sheets, place: NotePlace): CommentThread | undefined {
  const sheet = state.engine.workbook.sheets.find((each) => each.id === place.sheetId);
  return sheet && commentAt(sheet.comments, place.row, place.col);
}

/** Changes the thread at `place` in one undoable step; `change` returning null deletes it. */
function changeThread(
  state: Sheets,
  label: string,
  { sheetId, row, col }: NotePlace,
  change: (thread: CommentThread) => CommentThread | null,
): void {
  state.transact(label, (tx) => {
    const threads = sheetOf(tx.workbook, sheetId).comments ?? [];
    tx.updateSheet(sheetId, {
      comments: threads.flatMap((thread) => {
        if (thread.row !== row || thread.col !== col) return [thread];
        const changed = change(thread);
        return changed ? [changed] : [];
      }),
    });
  });
}

const post = (text: string): CommentPost => ({
  id: newPostId(),
  author: authorName(),
  text,
  date: new Date().toISOString(),
});

/**
 * New Comment (Ctrl+Shift+F2): opens a card on the active cell to start a
 * thread, or to reply to the one there. Cells with a note take none.
 */
export function newComment(store: SheetsStore): void {
  const state = store.getState();
  if (state.edit || !canComment(state)) return;
  const { row, col } = state.selection.active;
  notesView(store).setState({ editing: null });
  commentsView(store).setState({ open: { sheetId: state.activeSheet, row, col } });
}

/** Closes the open card, keeping nothing typed in it. */
export function closeComment(store: SheetsStore): void {
  commentsView(store).setState({ open: null });
}

/** Posts `text` at `place`: the comment that starts a thread there, or a reply, which reopens it. */
export function postComment(store: SheetsStore, place: NotePlace, text: string): void {
  const body = text.trim();
  const state = store.getState();
  if (!body || sheetLocked(state, place.sheetId)) return;
  if (threadAt(state, place))
    changeThread(state, 'Reply', place, ({ resolved: _, ...thread }) => ({
      ...thread,
      posts: [...thread.posts, post(body)],
    }));
  else
    state.transact('New Comment', (tx) => {
      const threads = sheetOf(tx.workbook, place.sheetId).comments ?? [];
      tx.updateSheet(place.sheetId, {
        comments: [...threads, { row: place.row, col: place.col, posts: [post(body)] }],
      });
    });
}

/** Changes a post's text; empty text leaves it as it was. */
export function editPost(store: SheetsStore, place: NotePlace, id: string, text: string): void {
  const body = text.trim();
  const state = store.getState();
  const old = threadAt(state, place)?.posts.find((each) => each.id === id);
  if (!body || !old || old.text === body || sheetLocked(state, place.sheetId)) return;
  changeThread(state, 'Edit Comment', place, (thread) => ({
    ...thread,
    posts: thread.posts.map((each) => (each.id === id ? { ...each, text: body } : each)),
  }));
}

/** Deletes a reply, or the whole thread when `id` is its first post's. */
export function deletePost(store: SheetsStore, place: NotePlace, id: string): void {
  const state = store.getState();
  const thread = threadAt(state, place);
  if (!thread || sheetLocked(state, place.sheetId)) return;
  const first = thread.posts[0]?.id === id;
  if (first && samePlace(commentsView(store).getState().open, place)) closeComment(store);
  changeThread(state, first ? 'Delete Comment' : 'Delete Reply', place, (old) =>
    first ? null : { ...old, posts: old.posts.filter((each) => each.id !== id) },
  );
}

/** Resolve thread, and Reopen thread. */
export function resolveThread(store: SheetsStore, place: NotePlace, resolved: boolean): void {
  const state = store.getState();
  if (sheetLocked(state, place.sheetId)) return;
  changeThread(state, resolved ? 'Resolve Thread' : 'Reopen Thread', place, (thread) => {
    const { resolved: _, ...rest } = thread;
    return resolved ? { ...rest, resolved: true } : rest;
  });
}

/** Review > Comments' Delete: deletes the selected cells' threads and notes. */
export function deleteAnnotations(store: SheetsStore): void {
  const state = store.getState();
  if (state.edit || notesLocked(state) || !selectionHasAnnotations(state)) return;
  const { activeSheet: sheetId, selection } = state;
  closeComment(store);
  notesView(store).setState({ editing: null });
  state.transact('Delete Comment', (tx) => {
    clearComments(tx, sheetId, selection.ranges);
    clearNotes(tx, sheetId, selection.ranges);
  });
}

/**
 * Previous Comment and Next Comment: selects the cell of the thread
 * before or after the active cell, across rows then down, coming round at
 * the ends, and opens it.
 */
export function stepComment(store: SheetsStore, direction: 1 | -1): void {
  const state = store.getState();
  if (state.edit) return;
  const threads = commentsInOrder(activeSheetOf(state).comments ?? []);
  if (!threads.length) return;
  const { row, col } = state.selection.active;
  const after = (thread: CommentThread) =>
    thread.row > row || (thread.row === row && thread.col > col);
  const before = (thread: CommentThread) =>
    thread.row < row || (thread.row === row && thread.col < col);
  const next =
    direction === 1
      ? (threads.find(after) ?? threads[0])
      : (threads.findLast(before) ?? threads[threads.length - 1]);
  if (!next) return;
  state.select(cellSelection(next.row, next.col));
  commentsView(store).setState({
    open: { sheetId: state.activeSheet, row: next.row, col: next.col },
  });
}

/** The thread the pointer rests on: shown while it stays over the cell. */
export function commentHover(store: SheetsStore, cell: CellRef | null): void {
  const sheet = activeSheetOf(store.getState());
  const over = cell && commentAt(sheet.comments, cell.row, cell.col);
  const hover = over ? { sheetId: sheet.id, row: over.row, col: over.col } : null;
  const view = commentsView(store);
  if (!samePlace(view.getState().hover, hover)) view.setState({ hover });
}

/** Ctrl+Shift+F2 starts a thread on the active cell or opens its thread, as in Excel. */
export function commentsKeyDown(
  store: SheetsStore,
  event: { key: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean },
): boolean {
  if (event.key !== 'F2' || !event.shiftKey || !(event.ctrlKey || event.metaKey) || event.altKey)
    return false;
  const state = store.getState();
  if (state.edit || !canComment(state)) return false;
  newComment(store);
  return true;
}

function sheetLocked(state: Sheets, sheetId: number): boolean {
  const sheet = state.engine.workbook.sheets.find((each) => each.id === sheetId);
  return !sheet || sheetForbids(sheet, 'objects');
}
