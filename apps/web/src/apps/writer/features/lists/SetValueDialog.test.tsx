import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { applyList } from '../../shared/editor/lists';
import { createWriterStore, WriterContext } from '../../shared/editor/store';
import { createDocument } from '../../shared/model/document';
import { numberLevels } from '../../shared/model/numbering';
import { schema } from '../../shared/model/schema';

import { listMarkers } from './listMarkers';
import { restartNumbering } from './renumber';
import { SetValueDialog } from './SetValueDialog';

afterEach(cleanup);

function apply(state: EditorState, command: Command): EditorState {
  let next = state;
  command(state, (tr) => (next = state.apply(tr)));
  return next;
}

/** Four numbered paragraphs, restarted at the third, with the cursor in it. */
function setup() {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(
    blank.attrs,
    ['p0', 'p1', 'p2', 'p3'].map((text) => schema.nodes.paragraph.create(null, schema.text(text))),
  );
  let state = EditorState.create({ doc, selection: TextSelection.create(doc, 1, 13) });
  state = apply(state, applyList(numberLevels()));
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 9)));
  state = apply(state, restartNumbering());
  const store = createWriterStore(state.doc, [], null, 'Test');
  store.getState().set({ editor: state });
  const onClose = vi.fn();
  render(
    <WriterContext.Provider value={store}>
      <SetValueDialog onClose={onClose} />
    </WriterContext.Provider>,
  );
  const markers = () => listMarkers(store.getState().editor.doc).map((marker) => marker.text);
  return { onClose, markers };
}

const value = () => screen.getByLabelText<HTMLInputElement>('Set value to:');
const preview = () => screen.getByLabelText('Preview').textContent;

describe('SetValueDialog', () => {
  it('starts a new list at the value set', () => {
    const { onClose, markers } = setup();
    expect(value().value).toBe('1');
    fireEvent.change(value(), { target: { value: '5' } });
    expect(preview()).toBe('5.');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(markers()).toEqual(['1.', '2.', '5.', '6.']);
    expect(onClose).toHaveBeenCalled();
  });

  it('continues the list before, skipping ahead when asked', () => {
    const { markers } = setup();
    const advance = screen.getByLabelText<HTMLInputElement>('Advance value (skip numbers)');
    expect(advance.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Continue from previous list'));
    expect(value().disabled).toBe(true);
    expect(preview()).toBe('3.');
    fireEvent.click(advance);
    fireEvent.change(value(), { target: { value: '8' } });
    expect(preview()).toBe('8.');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(markers()).toEqual(['1.', '2.', '8.', '9.']);
  });
});
