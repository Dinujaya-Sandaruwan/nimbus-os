import { EditorState } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument } from '../../shared/model/document';

import { hyphenationOn, setHyphenation } from './hyphenation';

describe('hyphenation', () => {
  it('turns automatic hyphenation on and off', () => {
    let state = EditorState.create({ doc: createDocument({ locale: 'en-US' }) });
    expect(hyphenationOn(state)).toBe(false);
    expect(setHyphenation(false)(state)).toBe(false);
    setHyphenation(true)(state, (tr) => (state = state.apply(tr)));
    expect(hyphenationOn(state)).toBe(true);
    setHyphenation(false)(state, (tr) => (state = state.apply(tr)));
    expect(hyphenationOn(state)).toBe(false);
  });
});
