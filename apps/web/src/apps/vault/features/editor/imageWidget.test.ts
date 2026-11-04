import { EditorState, StateField, type Extension } from '@codemirror/state';
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { editorEnv, type EditorEnv } from './env';
import { VaultImageWidget } from './widgets';

const TEXT = 'Before.\n\n![[pic.png]]\n\nAfter.\n';
const EMBED = '![[pic.png]]';

/** A real editor drawing the embed as live preview does, so it watches its own DOM for typing. */
function editorWith(env: Partial<EditorEnv>, widget: VaultImageWidget, extra: Extension = []) {
  const from = TEXT.indexOf(EMBED);
  const shown = StateField.define<DecorationSet>({
    create: () => Decoration.set(Decoration.replace({ widget }).range(from, from + EMBED.length)),
    update: (value, tr) => value.map(tr.changes),
    provide: (field) => EditorView.decorations.from(field),
  });
  const state = EditorState.create({
    doc: TEXT,
    extensions: [editorEnv.of({ current: { root: '/v', ...env } as EditorEnv }), shown, extra],
  });
  return new EditorView({ state, parent: document.body });
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

// The test DOM has no image decoding.
HTMLImageElement.prototype.decode = () => Promise.resolve();

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('VaultImageWidget', () => {
  // An image's first draw swapped the widget's own root, which the editor reads as the text being
  // deleted, and autosave then wrote that to the file.
  it.each([
    ['loads', () => Promise.resolve(new Uint8Array([1, 2, 3]))],
    ['can’t be read', () => Promise.reject(new Error('gone'))],
  ])('leaves the note’s text alone when the image %s', async (_, read) => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:pic');
    const view = editorWith(
      { io: { read } },
      new VaultImageWidget('pic.png', '', null, null),
    );
    await settle();
    expect(view.state.doc.toString()).toBe(TEXT);
    view.destroy();
  });

  it('keeps one root and swaps what’s inside it', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:pic');
    const view = editorWith(
      { io: { read: () => Promise.resolve(new Uint8Array([1])) } },
      new VaultImageWidget('pic.png', 'A picture', null, null),
    );
    const root = view.contentDOM.querySelector('.cm-vImageFrame');
    expect(root?.querySelector('[role="status"]')?.getAttribute('aria-label')).toBe(
      'Loading A picture',
    );
    await settle();
    expect(view.contentDOM.querySelector('.cm-vImageFrame')).toBe(root);
    expect(root?.querySelector('img')?.getAttribute('src')).toBe('blob:pic');
    view.destroy();
  });
});
