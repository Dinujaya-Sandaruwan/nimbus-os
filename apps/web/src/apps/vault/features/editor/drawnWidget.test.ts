import { history, undo } from '@codemirror/commands';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { BlockDrawer, DrawnPart } from '../../shared/blockDrawer';

import { blockWidgets, buildBlockDecorations } from './blockWidgets';
import { DrawnWidget, propertyChange } from './drawnWidget';
import { editorEnv, type EditorEnv } from './env';
import { revealField } from './reveal';
import { noteLanguage } from './syntax';

const views: EditorView[] = [];
afterEach(() => {
  while (views.length) views.pop()?.destroy();
});

function viewOf(doc: string, draw: BlockDrawer, caret?: number) {
  const env = { current: { draw, listed: true, previews: null } as unknown as EditorEnv };
  const view = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc,
      extensions: [history(), noteLanguage, revealField, editorEnv.of(env), blockWidgets],
    }),
  });
  views.push(view);
  if (caret !== undefined) view.dispatch({ selection: { anchor: caret } });
  return view;
}

function drawing() {
  const parts: DrawnPart[] = [];
  const destroy = vi.fn();
  const draw: BlockDrawer = (_host, part) => {
    parts.push(part);
    return {
      update: (next) => parts.push(next),
      destroy,
    };
  };
  return { draw, parts, destroy };
}

const sourcesDrawn = (state: EditorState) => {
  const found: string[] = [];
  buildBlockDecorations(state).between(0, state.doc.length, (_from, _to, deco) => {
    const { widget } = deco.spec as { widget?: unknown };
    if (widget instanceof DrawnWidget) found.push(widget.source);
  });
  return found;
};

describe('blocks the reader draws in the editor', () => {
  const callout = '> [!warning]- Careful\n> Inside';

  it('draws a callout through the reader, not as a quote', () => {
    const { draw } = drawing();
    const view = viewOf(`before\n\n${callout}\n\nafter`, draw);
    expect(sourcesDrawn(view.state)).toEqual([callout]);
  });

  it('draws a math block through the reader, until the caret goes in', () => {
    const { draw } = drawing();
    const math = '$$\nx^2\n$$';
    const doc = `before\n\n${math}\n\nafter`;
    expect(sourcesDrawn(viewOf(doc, draw).state)).toEqual([math]);
    expect(sourcesDrawn(viewOf(doc, draw, doc.indexOf('x^2')).state)).toEqual([]);
  });

  it('draws a Mermaid block through the reader, and leaves other code alone', () => {
    const { draw } = drawing();
    const diagram = '```mermaid\ngraph TD; A-->B\n```';
    expect(sourcesDrawn(viewOf(diagram, draw).state)).toEqual([diagram]);
    expect(sourcesDrawn(viewOf('```js\nlet a;\n```', draw).state)).toEqual([]);
  });

  it('leaves a plain quote to the live preview', () => {
    const { draw } = drawing();
    expect(sourcesDrawn(viewOf('> just a quote', draw).state)).toEqual([]);
  });

  it('shows the source with the caret inside', () => {
    const { draw } = drawing();
    const doc = `before\n\n${callout}\n\nafter`;
    const view = viewOf(doc, draw, doc.indexOf('Inside'));
    expect(sourcesDrawn(view.state)).toEqual([]);
  });

  it('draws raw HTML blocks', () => {
    const { draw } = drawing();
    const html = '<div style="color: red">\nHello\n</div>';
    expect(sourcesDrawn(viewOf(`${html}\n\nafter`, draw).state)).toEqual([html]);
  });

  it('draws the properties', () => {
    const { draw, parts } = drawing();
    const view = viewOf('---\ndone: true\n---\ntext', draw);
    expect(view.dom.querySelector('.cm-vDrawn-properties')).not.toBeNull();
    expect(parts[0]).toMatchObject({
      kind: 'properties',
      frontmatter: { properties: [{ key: 'done', value: 'true' }], endLine: 2 },
    });
  });

  it('writes a changed property into the note, as one step to undo', () => {
    const { draw, parts } = drawing();
    const view = viewOf('---\ntitle: Old\ndone: true\n---\ntext', draw);
    const part = parts[0];
    if (part?.kind !== 'properties') throw new Error('expected properties');
    part.onChange(0, 'New');
    expect(view.state.doc.toString()).toBe('---\ntitle: New\ndone: true\n---\ntext');
    undo(view);
    expect(view.state.doc.toString()).toBe('---\ntitle: Old\ndone: true\n---\ntext');
  });

  it('changes only what differs, so that the caret stays where it was', () => {
    const state = EditorState.create({ doc: '---\nnum: 12\nb: 2\n---\ntext' });
    expect(propertyChange(state, 0, '13')).toMatchObject({
      changes: { from: 10, to: 11, insert: '3' },
    });
    expect(propertyChange(state, 0, '12')).toBeNull();
    expect(propertyChange(EditorState.create({ doc: 'none' }), 0, '13')).toBeNull();
  });

  it('ticks a box drawn in a callout, in the note itself', () => {
    const { draw, parts } = drawing();
    const doc = `before\n\n> [!todo]\n> - [ ] one\n> - [ ] two\n\nafter`;
    const view = viewOf(doc, draw);
    const part = parts[0];
    if (part?.kind !== 'blocks') throw new Error('expected blocks');
    part.onToggleTask(2);
    expect(view.state.doc.toString()).toContain('> - [ ] one\n> - [x] two');
  });

  it('gives the reader back its element, and hands over clicks on what is in it', () => {
    const { draw, destroy } = drawing();
    const doc = `${callout}\n\nafter`;
    const view = viewOf(doc, draw);
    const widget = new DrawnWidget('blocks', callout, true, '');
    const summary = document.createElement('summary');
    const text = document.createElement('p');
    expect(widget.ignoreEvent({ target: summary } as unknown as Event)).toBe(true);
    expect(widget.ignoreEvent({ target: text } as unknown as Event)).toBe(false);
    view.dispatch({ selection: { anchor: 3 } });
    expect(destroy).toHaveBeenCalled();
  });
});

describe('a wide drawing in the editor', () => {
  const wideBox = () => {
    const box = document.createElement('div');
    box.style.overflowX = 'auto';
    document.body.append(box);
    Object.defineProperty(box, 'scrollWidth', { value: 760, configurable: true });
    Object.defineProperty(box, 'clientWidth', { value: 550 });
    box.getBoundingClientRect = () => new DOMRect(0, 100, 550, 200);
    return box;
  };
  const pressAt = (box: Element, clientY: number) => {
    const press = new MouseEvent('mousedown', { bubbles: true, clientY });
    box.dispatchEvent(press);
    return press;
  };
  const widget = new DrawnWidget('blocks', 'source', true, '');

  it('leaves a press on its scrollbar to the scrollbar, not the caret', () => {
    const box = wideBox();
    expect(widget.ignoreEvent(pressAt(box, 295))).toBe(true);
    box.remove();
  });

  it('still takes a press on the drawing itself as a place for the caret', () => {
    const box = wideBox();
    expect(widget.ignoreEvent(pressAt(box, 150))).toBe(false);
    Object.defineProperty(box, 'scrollWidth', { value: 550 });
    expect(widget.ignoreEvent(pressAt(box, 295))).toBe(false);
    box.remove();
  });
});

describe('comments', () => {
  const hiddenRanges = (state: EditorState) => {
    const found: string[] = [];
    buildBlockDecorations(state).between(0, state.doc.length, (from, to) => {
      found.push(state.doc.sliceString(from, to));
    });
    return found;
  };
  const { draw } = drawing();

  it('hides a comment of whole lines, across blank lines', () => {
    const doc = 'one\n\n%%\nhidden\n\nstill hidden\n%%\n\ntwo';
    expect(hiddenRanges(viewOf(doc, draw).state)).toEqual(['%%\nhidden\n\nstill hidden\n%%']);
  });

  it('hides a line that is only a comment', () => {
    expect(hiddenRanges(viewOf('one\n\n%%gone%%\n\ntwo', draw).state)).toEqual(['%%gone%%']);
  });

  it('shows it with the caret inside', () => {
    const doc = 'one\n\n%%gone%%\n\ntwo';
    expect(hiddenRanges(viewOf(doc, draw, doc.indexOf('gone')).state)).toEqual([]);
  });
});
