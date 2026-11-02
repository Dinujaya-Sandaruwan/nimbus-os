import { PluginKey, type EditorState } from 'prosemirror-state';

/** Where a page after the first starts, as Print Layout last drew it. */
export interface PageStart {
  /** Before the block for `block` or the table row for `row`, or where the line starts for `line`. */
  pos: number;
  kind: 'block' | 'line' | 'row';
}

/**
 * Print Layout's pagination plugin's key. The plugin lives with the pages
 * feature, which types its state; its `breaks` let any feature find a page.
 */
export const pagesKey = new PluginKey<unknown>('writerPagination');

/** The page breaks Print Layout drew, none outside it. */
const pageBreaks = (state: EditorState): readonly PageStart[] =>
  (pagesKey.getState(state) as { breaks: readonly PageStart[] } | undefined)?.breaks ?? [];

/** Where the selection's head is, as a page number from 1. */
export function pageAt(state: EditorState, pos = state.selection.head): number {
  return 1 + pageBreaks(state).filter((cut) => cut.pos <= pos).length;
}

export function pageCount(state: EditorState): number {
  return 1 + pageBreaks(state).length;
}

/** Where each page starts, the first at the document's start. */
export function pageStarts(state: EditorState): PageStart[] {
  return [{ pos: 0, kind: 'block' }, ...pageBreaks(state)];
}

/**
 * How far down the last page the text ends, in CSS pixels at 100% from the
 * top of its text, as Print Layout last drew it: where the endnotes go.
 */
export function textEnd(state: EditorState): number {
  return (pagesKey.getState(state) as { end?: number } | undefined)?.end ?? 0;
}
