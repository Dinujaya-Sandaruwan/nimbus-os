import { EditorState, TextSelection } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { describe, expect, it } from 'vitest';

import { createWriterStore } from '../../shared/editor/store';
import { createDocument } from '../../shared/model/document';
import { schema } from '../../shared/model/schema';

import { styleKeymap } from './keymap';
import { STYLES_PANE } from './pane';

/** Presses a key on "Some text" through the style keymap; returns the paragraph's style. */
function press(init: KeyboardEventInit, style = 'Normal'): string {
  const blank = createDocument({ locale: 'en-US' });
  const doc = blank.type.create(blank.attrs, [
    schema.nodes.paragraph.create({ style }, schema.text('Some text')),
  ]);
  let state = EditorState.create({ doc, selection: TextSelection.create(doc, 3) });
  const view = {
    get state() {
      return state;
    },
    dispatch: (tr: EditorState['tr']) => (state = state.apply(tr)),
  } as unknown as EditorView;
  const plugin = styleKeymap();
  plugin.props.handleKeyDown?.call(plugin, view, new KeyboardEvent('keydown', init));
  return String(state.doc.child(0).attrs.style);
}

describe('style shortcuts', () => {
  it('applies the headings with Ctrl+Alt+1 to 3', () => {
    expect(press({ key: '1', code: 'Digit1', ctrlKey: true, altKey: true })).toBe('Heading1');
    expect(press({ key: '2', code: 'Digit2', ctrlKey: true, altKey: true })).toBe('Heading2');
    expect(press({ key: '3', code: 'Digit3', ctrlKey: true, altKey: true })).toBe('Heading3');
  });

  it('goes back to Normal with Ctrl+Shift+N', () => {
    expect(
      press({ key: 'N', code: 'KeyN', keyCode: 78, ctrlKey: true, shiftKey: true }, 'Heading2'),
    ).toBe('Normal');
  });
});

describe('the Styles pane shortcut', () => {
  it('shows and hides the pane with Ctrl+Alt+Shift+S', () => {
    const store = createWriterStore(createDocument({ locale: 'en-US' }), [], null, 'Document1');
    const view = {
      get state() {
        return store.getState().editor;
      },
      dispatch: (tr: EditorState['tr']) => store.getState().apply(tr),
    } as unknown as EditorView;
    const plugin = styleKeymap();
    const init = {
      key: 'S',
      code: 'KeyS',
      keyCode: 83,
      ctrlKey: true,
      altKey: true,
      shiftKey: true,
    };
    plugin.props.handleKeyDown?.call(plugin, view, new KeyboardEvent('keydown', init));
    expect(store.getState().pane).toBe(STYLES_PANE);
    plugin.props.handleKeyDown?.call(plugin, view, new KeyboardEvent('keydown', init));
    expect(store.getState().pane).toBeNull();
  });
});
