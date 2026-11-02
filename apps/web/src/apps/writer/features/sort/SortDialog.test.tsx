import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { EditorState, TextSelection } from 'prosemirror-state';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createWriterStore, WriterContext } from '../../shared/editor/store';
import { createDocument, paragraph } from '../../shared/model/document';
import { plainText } from '../../shared/model/schema';

import { SortDialog } from './SortDialog';

afterEach(cleanup);

function setup(lines: string[]) {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(
    blank.attrs,
    lines.map((line) => paragraph(line)),
  );
  const store = createWriterStore(doc, [], null, 'Test');
  store
    .getState()
    .set({ editor: EditorState.create({ doc, selection: TextSelection.create(doc, 1) }) });
  const onClose = vi.fn();
  render(
    <WriterContext.Provider value={store}>
      <SortDialog onClose={onClose} />
    </WriterContext.Provider>,
  );
  const text = () => store.getState().editor.doc.content.content.map((block) => plainText(block));
  return { onClose, text };
}

const group = (name: string) => screen.getAllByRole('group', { name });
const ok = () => fireEvent.click(screen.getByRole('button', { name: 'OK' }));

describe('SortDialog', () => {
  it('sorts paragraphs as text, down when asked', () => {
    const { onClose, text } = setup(['beta', 'alpha', 'gamma']);
    const [sortBy] = group('Sort by');
    if (!sortBy) throw new Error('no Sort by');
    expect(within(sortBy).getByLabelText<HTMLSelectElement>('Sort by:').value).toBe('0');
    fireEvent.click(within(sortBy).getByLabelText('Descending'));
    // Then by has no fields to sort paragraphs by.
    expect(group('Then by')[0]?.querySelector('select')?.disabled).toBe(true);
    ok();
    expect(text()).toEqual(['gamma', 'beta', 'alpha']);
    expect(onClose).toHaveBeenCalled();
  });

  it('splits at commas into fields named by the header, guessing numbers', () => {
    const { text } = setup(['Name,Age', 'Kim,30', 'Bo,4', 'Ann,30']);
    fireEvent.click(screen.getByLabelText('Commas'));
    fireEvent.click(screen.getByLabelText('Header row'));
    const [sortBy] = group('Sort by');
    const [thenBy] = group('Then by');
    if (!sortBy || !thenBy) throw new Error('no keys');
    const by = within(sortBy).getByLabelText<HTMLSelectElement>('Sort by:');
    expect([...by.options].map((option) => option.text)).toEqual(['Paragraphs', 'Name', 'Age']);
    fireEvent.change(by, { target: { value: '2' } });
    expect(within(sortBy).getByLabelText<HTMLSelectElement>('Type:').value).toBe('number');
    fireEvent.change(within(thenBy).getByLabelText('Then by:'), { target: { value: '1' } });
    ok();
    expect(text()).toEqual(['Name,Age', 'Bo,4', 'Ann,30', 'Kim,30']);
  });
});
