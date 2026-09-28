import { DOMParser as PMDOMParser } from 'prosemirror-model';
import { EditorState, TextSelection } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import { afterEach, describe, expect, it } from 'vitest';

import { schema } from '../../shared/model/schema';

import { mergeSlice, pasteClipboard, pastePlugin } from './paste';

const { italic, font, size } = schema.marks;
let view: EditorView | null = null;

afterEach(() => {
  view?.destroy();
  view = null;
});

/** A heading-styled paragraph in Georgia, with the cursor after "Ab". */
function setup() {
  const georgia = font.create({ family: 'Georgia' });
  const target = schema.nodes.paragraph.create({ style: 'Heading1', props: { align: 'center' } }, [
    schema.text('Ab', [georgia]),
  ]);
  const doc = schema.nodes.doc.create(null, [target]);
  const state = EditorState.create({
    doc,
    selection: TextSelection.create(doc, 3),
    plugins: [pastePlugin()],
  });
  view = new EditorView(document.createElement('div'), { state });
  return { view, georgia };
}

describe('pasting', () => {
  it('pastes plain text a paragraph a line, with tabs, in the formatting where it lands', () => {
    const { view, georgia } = setup();
    // jsdom has no ClipboardEvent to make one of.
    view.pasteText('x\ty\nz', new Event('paste') as ClipboardEvent);
    const [first, second] = [view.state.doc.child(0), view.state.doc.child(1)];
    expect(first.textContent).toBe('Abx\ty');
    expect(first.child(1).type).toBe(schema.nodes.tab);
    expect(first.child(2).marks).toEqual([georgia]);
    expect(second.textContent).toBe('z');
    expect(second.attrs.style).toBe('Heading1');
    expect(second.firstChild?.marks).toEqual([georgia]);
  });

  it('keeps only emphasis when merging formatting', () => {
    const { view, georgia } = setup();
    const dom = document.createElement('div');
    dom.innerHTML =
      '<p><strong style="font-family: Arial; font-size: 20pt">B</strong><em>i</em></p><p>two</p>';
    const slice = PMDOMParser.fromSchema(schema).parseSlice(dom);
    expect(
      slice.content
        .child(0)
        .child(0)
        .marks.some((mark) => mark.type === size),
    ).toBe(true);
    const merged = mergeSlice(slice, view.state.selection.$from);
    const [strong, em] = [merged.content.child(0).child(0), merged.content.child(0).child(1)];
    // Arial and 20 pt give way to the Georgia where it lands; bold stays.
    expect(strong.marks.map((mark) => mark.type.name).sort()).toEqual(['bold', 'font']);
    expect(strong.marks).toContainEqual(georgia);
    expect(em.marks.map((mark) => mark.type)).toContain(italic);
    expect(merged.content.child(1).attrs.style).toBe('Heading1');
    expect(merged.content.child(1).attrs.props).toEqual({ align: 'center' });
  });

  it('reports a page with no clipboard to read rather than failing', async () => {
    const { view } = setup();
    // jsdom, like a page outside a secure context, has no navigator.clipboard.
    await expect(pasteClipboard(view, 'keep')).resolves.toBe(false);
  });
});
