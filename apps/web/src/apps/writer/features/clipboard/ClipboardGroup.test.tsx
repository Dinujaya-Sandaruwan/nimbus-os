import { act, cleanup, render, screen } from '@testing-library/react';
import { EditorState, TextSelection } from 'prosemirror-state';
import { afterEach, describe, expect, it } from 'vitest';

import { createWriterStore, WriterContext } from '../../shared/editor/store';
import { createDocument, paragraph } from '../../shared/model/document';

import { ClipboardGroup } from './ClipboardGroup';

afterEach(cleanup);

function setup() {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [paragraph('One')]);
  const store = createWriterStore(doc, [], null, 'Test');
  const select = (from: number, to: number) =>
    act(() =>
      store.getState().set({
        editor: EditorState.create({ doc, selection: TextSelection.create(doc, from, to) }),
      }),
    );
  select(1, 1);
  render(
    <WriterContext.Provider value={store}>
      <ClipboardGroup />
    </WriterContext.Provider>,
  );
  return { select };
}

const button = (name: string) => screen.getByRole('button', { name });

describe('ClipboardGroup', () => {
  it('offers Cut and Copy only when something is selected', () => {
    const { select } = setup();
    expect(button('Cut')).toHaveProperty('disabled', true);
    expect(button('Copy')).toHaveProperty('disabled', true);
    expect(button('Paste')).toHaveProperty('disabled', false);
    select(1, 3);
    expect(button('Cut')).toHaveProperty('disabled', false);
    expect(button('Copy')).toHaveProperty('disabled', false);
  });
});
