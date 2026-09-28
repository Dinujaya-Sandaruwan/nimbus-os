import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EditorState, TextSelection } from 'prosemirror-state';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createWriterStore, WriterContext } from '../../shared/editor/store';
import { createDocument, docAttrs, paragraph } from '../../shared/model/document';
import type { ParaProps } from '../../shared/model/types';

import { TabsDialog } from './TabsDialog';

afterEach(cleanup);
// jsdom lays nothing out, so has nothing to scroll the stop list with.
Element.prototype.scrollIntoView = () => undefined;

function setup(props: ParaProps = {}) {
  const blank = createDocument({ locale: 'en-US' });
  const one = paragraph('One');
  const doc = blank.type.create(blank.attrs, [
    one.type.create({ ...one.attrs, props }, one.content),
  ]);
  const store = createWriterStore(doc, [], null, 'Test');
  store
    .getState()
    .set({ editor: EditorState.create({ doc, selection: TextSelection.create(doc, 1) }) });
  const onClose = vi.fn();
  render(
    <WriterContext.Provider value={store}>
      <TabsDialog onClose={onClose} />
    </WriterContext.Provider>,
  );
  const editor = () => store.getState().editor;
  return { onClose, editor, props: () => editor().doc.child(0).attrs.props as ParaProps };
}

const click = (role: string, name: string) => fireEvent.click(screen.getByRole(role, { name }));
const position = () => screen.getByRole('combobox', { name: 'Tab stop position:' });

describe('TabsDialog', () => {
  it('sets a right stop with a dot leader', () => {
    const { onClose, props } = setup();
    fireEvent.change(position(), { target: { value: '2' } });
    click('radio', 'Right');
    click('radio', '2 .......');
    click('button', 'Set');
    expect(screen.getByRole('option', { name: '2"' })).toBeTruthy();
    click('button', 'OK');
    expect(props().tabs).toEqual([{ pos: 144, align: 'right', leader: 'dot' }]);
    expect(onClose).toHaveBeenCalled();
  });

  it('sets a position typed but not Set when OK is pressed', () => {
    const { props } = setup();
    fireEvent.change(position(), { target: { value: '1.5' } });
    click('radio', 'Decimal');
    click('button', 'OK');
    expect(props().tabs).toEqual([{ pos: 108, align: 'decimal', leader: 'none' }]);
  });

  it('clears a stop and changes the default stops', () => {
    const { editor, props } = setup({
      tabs: [
        { pos: 72, align: 'center', leader: 'none' },
        { pos: 144, align: 'left', leader: 'none' },
      ],
    });
    // The first stop shows, with how it is set.
    expect((position() as HTMLInputElement).value).toBe('1"');
    expect(screen.getByRole('radio', { name: 'Center' })).toHaveProperty('checked', true);
    click('button', 'Clear');
    expect(screen.getByText('1"', { selector: 'output' })).toBeTruthy();
    const spin = screen.getByRole('textbox', { name: 'Default tab stops:' });
    fireEvent.change(spin, { target: { value: '1' } });
    click('button', 'OK');
    expect(props().tabs).toEqual([{ pos: 144, align: 'left', leader: 'none' }]);
    expect(docAttrs(editor().doc).settings.defaultTab).toBe(72);
  });

  it('changes nothing when nothing is changed', () => {
    const { editor } = setup();
    const before = editor().doc;
    click('button', 'OK');
    expect(editor().doc).toBe(before);
  });
});
