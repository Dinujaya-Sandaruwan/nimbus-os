import { EditorView } from '@codemirror/view';

/** Tests only. jsdom draws nothing, and CM measures ranges of text as it starts up. */
export function stubEditorLayout() {
  const empty = () => new DOMRect(0, 0, 0, 0);
  Range.prototype.getBoundingClientRect = empty;
  Range.prototype.getClientRects = () =>
    ({
      length: 0,
      item: () => null,
      [Symbol.iterator]: [][Symbol.iterator],
    });
}

/** Tests only. Replaces a note's text as if the user had typed it. */
export function typeInEditor(content: Element, text: string) {
  const view = EditorView.findFromDOM(content as HTMLElement);
  if (!view) throw new Error('Not an editor');
  // A view that's been destroyed takes the change and tells nobody, which looks like lost typing.
  if (!content.isConnected) throw new Error('That editor has gone: find it again');
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: text },
    userEvent: 'input.type',
  });
}
