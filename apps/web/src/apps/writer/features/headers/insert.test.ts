import type { Command } from 'prosemirror-state';
import { EditorState } from 'prosemirror-state';
import { describe, expect, it } from 'vitest';

import { createDocument, docAttrs } from '../../shared/model/document';

import {
  currentKind,
  designContent,
  formatPageNumbers,
  numberContent,
  removePageNumbers,
  removeStories,
  setStory,
} from './insert';
import { storyContent } from './stories';

const blank = () => EditorState.create({ doc: createDocument({ locale: 'en-US' }) });

function apply(state: EditorState, command: Command) {
  let next = state;
  return command(state, (tr) => (next = state.apply(tr))) ? next : null;
}

describe('gallery designs', () => {
  it('lays three placeholders on the style’s tabs', () => {
    const content = designContent('headers', 'threeColumns');
    expect(content.childCount).toBe(1);
    expect(content.firstChild?.attrs.style).toBe('Header');
    expect(content.firstChild?.childCount).toBe(5);
    expect(designContent('footers', 'blank').firstChild?.attrs.style).toBe('Footer');
  });

  it('numbers pages plainly or as Page X of Y', () => {
    const right = numberContent('footers', 'right').firstChild;
    expect(right?.attrs.props).toEqual({ align: 'right' });
    expect(right?.firstChild?.attrs.type).toBe('PAGE');
    const both = numberContent('footers', 'pageOfPages').firstChild;
    expect(both?.textContent).toBe('Page 1 of 1');
    expect(both?.attrs.props).toEqual({ align: 'center' });
  });
});

describe('putting in and taking out', () => {
  it('sets a header, then removes page numbers and every header', () => {
    const numbered = apply(
      blank(),
      setStory('footers', 'default', numberContent('footers', 'center')),
    );
    const titled =
      numbered && apply(numbered, setStory('headers', 'first', designContent('headers', 'blank')));
    if (!titled) throw new Error('not set');
    expect(storyContent(docAttrs(titled.doc), 'footers', 'default')?.firstChild?.textContent).toBe(
      '1',
    );

    const unnumbered = apply(titled, removePageNumbers());
    expect(unnumbered && docAttrs(unnumbered.doc).footers).toEqual({});
    expect(unnumbered && storyContent(docAttrs(unnumbered.doc), 'headers', 'first')).not.toBeNull();
    expect(unnumbered && apply(unnumbered, removePageNumbers())).toBeNull();

    const bare = apply(titled, removeStories('headers'));
    expect(bare && docAttrs(bare.doc).headers).toEqual({});
    expect(bare && apply(bare, removeStories('headers'))).toBeNull();
  });

  it('formats page numbers and knows which header a page shows', () => {
    const state = apply(blank(), formatPageNumbers('upperRoman', 5));
    expect(state && docAttrs(state.doc).page.pageNumbers).toEqual({
      format: 'upperRoman',
      start: 5,
    });
    expect(currentKind(blank(), 2)).toBe('default');
  });
});
