import { EditorState } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../model/document';

import { pageOf, setPageSetup } from './pageSetup';

const blank = () => EditorState.create({ doc: createDocument({ locale: 'en-US' }) });

describe('page setup', () => {
  it('refuses margins that leave no room for text', () => {
    const state = blank();
    const margins = { ...pageOf(state).margins, left: 300, right: 300 };
    expect(setPageSetup({ margins })(state)).toBe(false);
  });

  it('changes the margins', () => {
    const state = blank();
    const margins = { ...pageOf(state).margins, left: 36 };
    let next = state;
    expect(setPageSetup({ margins })(state, (tr) => (next = state.apply(tr)))).toBe(true);
    expect(pageOf(next).margins.left).toBe(36);
  });
});
