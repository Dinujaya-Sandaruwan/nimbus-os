import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EditorState, TextSelection } from 'prosemirror-state';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { selectionList } from '../../shared/editor/lists';
import { createWriterStore, WriterContext } from '../../shared/editor/store';
import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { listMarkers } from './listMarkers';
import { NumberFormatDialog } from './NumberFormatDialog';

afterEach(cleanup);

function setup() {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(
    blank.attrs,
    ['one', 'two'].map((text) => schema.nodes.paragraph.create(null, schema.text(text))),
  );
  const store = createWriterStore(doc, [], null, 'Test');
  const editor = EditorState.create({ doc, selection: TextSelection.create(doc, 1, 8) });
  store.getState().set({ editor });
  const onClose = vi.fn();
  render(
    <WriterContext.Provider value={store}>
      <NumberFormatDialog onClose={onClose} />
    </WriterContext.Provider>,
  );
  return { store, onClose };
}

const preview = () =>
  [...screen.getByLabelText('Preview of the list').querySelectorAll('[data-align]')].map(
    (marker) => marker.textContent,
  );

describe('NumberFormatDialog', () => {
  it('numbers the selection with a style and the text around the number', () => {
    const { store, onClose } = setup();
    expect(preview()).toEqual(['1.', '2.', '3.']);
    fireEvent.change(screen.getByLabelText('Number style:'), { target: { value: 'upperLetter' } });
    fireEvent.change(screen.getByLabelText('Text before the number'), {
      target: { value: 'Step ' },
    });
    fireEvent.change(screen.getByLabelText('Text after the number'), { target: { value: ':' } });
    fireEvent.change(screen.getByLabelText('Alignment:'), { target: { value: 'right' } });
    expect(preview()).toEqual(['Step A:', 'Step B:', 'Step C:']);
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    const { editor } = store.getState();
    expect(listMarkers(editor.doc).map((marker) => marker.text)).toEqual(['Step A:', 'Step B:']);
    expect(selectionList(editor)?.levels[0]?.align).toBe('right');
    expect(onClose).toHaveBeenCalled();
  });
});
