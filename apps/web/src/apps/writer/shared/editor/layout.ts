import type { Transaction } from 'prosemirror-state';

/**
 * Marks a transaction that changes how the document lays out without
 * changing the document, as showing formatting marks does, so the pages
 * are measured again.
 */
export const RELAYOUT = 'writer-relayout';

export const relayout = (tr: Transaction): Transaction => tr.setMeta(RELAYOUT, true);
