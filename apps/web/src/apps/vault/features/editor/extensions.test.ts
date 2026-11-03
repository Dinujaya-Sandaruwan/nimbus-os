import { openSearchPanel, SearchQuery, setSearchQuery } from '@codemirror/search';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { createNoteState, isSourceMode } from './extensions';
import { stubEditorLayout } from './testing';

beforeAll(stubEditorLayout);

describe('isSourceMode', () => {
  it('reads a session kept from before a hot update as not in Source', () => {
    expect(isSourceMode(EditorState.create({ doc: 'text' }))).toBe(false);
  });
});

describe('Find in Live Preview', () => {
  let view: EditorView | null = null;

  afterEach(() => {
    view?.destroy();
    view = null;
  });

  it('keeps a tag whole when a match falls inside it', () => {
    const parent = document.createElement('div');
    document.body.append(parent);
    view = new EditorView({
      state: createNoteState('first line\n\nsee #tag here', { current: null }),
      parent,
    });
    openSearchPanel(view);
    view.dispatch({ effects: setSearchQuery.of(new SearchQuery({ search: 'a' })) });

    const tags = view.contentDOM.querySelectorAll('.cm-vTag');
    expect(tags).toHaveLength(1);
    expect(tags[0]?.textContent).toBe('#tag');
    expect(tags[0]?.querySelector('.cm-searchMatch')?.textContent).toBe('a');
    parent.remove();
  });
});
