import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EditorState, TextSelection } from 'prosemirror-state';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { selectionList } from '../../shared/editor/lists';
import { createWriterStore, WriterContext } from '../../shared/editor/store';
import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { BulletFormatDialog } from './BulletFormatDialog';
import { listMarkers } from './listMarkers';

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
      <BulletFormatDialog onClose={onClose} />
    </WriterContext.Provider>,
  );
  return { store, onClose };
}

const code = () => screen.getByLabelText<HTMLInputElement>('Character code:');
const preview = () =>
  [...screen.getByLabelText('Preview of the list').querySelectorAll('[data-align]')].map(
    (marker) => marker.textContent,
  );

describe('BulletFormatDialog', () => {
  it('bullets the selection with a symbol picked from the grid', () => {
    const { store, onClose } = setup();
    expect(code().value).toBe('2022');
    fireEvent.click(screen.getByRole('button', { name: 'U+2605' }));
    expect(code().value).toBe('2605');
    expect(preview()).toEqual(['★', '★', '★']);
    fireEvent.change(screen.getByLabelText('Alignment:'), { target: { value: 'center' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    const { editor } = store.getState();
    expect(listMarkers(editor.doc).map((marker) => marker.text)).toEqual(['★', '★']);
    expect(selectionList(editor)?.levels[0]?.align).toBe('center');
    expect(onClose).toHaveBeenCalled();
  });

  it('takes any character by its code', () => {
    setup();
    fireEvent.change(code(), { target: { value: '27A' } });
    expect(preview()).toEqual(['ɺ', 'ɺ', 'ɺ']);
    fireEvent.change(code(), { target: { value: '27A2' } });
    expect(preview()).toEqual(['➢', '➢', '➢']);
    expect(screen.getByRole('button', { name: 'U+27A2' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.change(code(), { target: { value: 'zz' } });
    fireEvent.blur(code());
    expect(code().value).toBe('27A2');
  });
});
