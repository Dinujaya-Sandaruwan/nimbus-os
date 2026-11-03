import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import type { WidgetType } from '@codemirror/view';
import { describe, expect, it } from 'vitest';

import { buildLiveDecorations } from './livePreview';
import { revealField } from './reveal';
import { noteLanguage } from './syntax';

function stateOf(doc: string) {
  const state = EditorState.create({ doc, extensions: [noteLanguage, revealField] });
  ensureSyntaxTree(state, doc.length, 5000);
  return state;
}

function drawn(state: EditorState) {
  const out: {
    text: string;
    tagName: string;
    className: string;
    style: string;
    widget: WidgetType | null;
    href: string;
  }[] = [];
  buildLiveDecorations(state, 0, state.doc.length).between(0, state.doc.length, (from, to, d) => {
    const spec = d.spec as {
      class?: string;
      tagName?: string;
      widget?: WidgetType;
      attributes?: { style?: string; 'data-href'?: string };
    };
    out.push({
      text: state.doc.sliceString(from, to),
      tagName: spec.tagName ?? '',
      className: spec.class ?? '',
      style: spec.attributes?.style ?? '',
      widget: spec.widget ?? null,
      href: spec.attributes?.['data-href'] ?? '',
    });
  });
  return out;
}

const hidden = (state: EditorState) =>
  drawn(state)
    .filter((item) => item.text && !item.className && !item.widget && !item.tagName)
    .map((item) => item.text);

describe('raw HTML in a line', () => {
  it('draws kbd and hides its tags', () => {
    const items = drawn(stateOf('Press <kbd>Esc</kbd> now'));
    expect(items.find((item) => item.tagName === 'kbd')).toMatchObject({
      text: 'Esc',
      className: 'cm-vKbd',
    });
    expect(hidden(stateOf('Press <kbd>Esc</kbd> now'))).toEqual(['<kbd>', '</kbd>']);
  });

  it('draws a span with its safe style, and drops the rest', () => {
    const items = drawn(stateOf('<span style="color: red; position: fixed">red</span>'));
    const span = items.find((item) => item.tagName === 'span');
    expect(span?.text).toBe('red');
    expect(span?.style).toBe('color: red');
  });

  it('shows the tags when the caret is in the span', () => {
    const doc = 'Use <mark>this</mark>';
    const state = stateOf(doc).update({
      selection: { anchor: doc.indexOf('this') },
      userEvent: 'input',
    }).state;
    expect(hidden(state)).toEqual([]);
    expect(drawn(state).some((item) => item.tagName === 'mark')).toBe(true);
  });

  it('pairs nested tags of a kind', () => {
    const doc = 'a <b>one <b>two</b> three</b> c';
    expect(drawn(stateOf(doc)).filter((item) => item.tagName === 'b')).toHaveLength(2);
    const state = stateOf(doc).update({
      selection: { anchor: doc.indexOf('three') },
      userEvent: 'input',
    }).state;
    expect(hidden(state)).toEqual(['<b>', '</b>']);
  });

  it('runs to the end of the line if unclosed', () => {
    const item = drawn(stateOf('a <mark>rest of it')).find((one) => one.tagName === 'mark');
    expect(item?.text).toBe('rest of it');
  });

  it('hides a stray closing tag', () => {
    expect(hidden(stateOf('a </mark> b'))).toEqual(['</mark>']);
  });

  it('draws <br> as a break', () => {
    const items = drawn(stateOf('one<br>two'));
    expect(items.some((item) => item.text === '<br>' && item.widget)).toBe(true);
  });

  it('makes an anchor a link', () => {
    const items = drawn(stateOf('<a href="https://example.com">site</a>'));
    expect(items.find((item) => item.className === 'cm-vLink')).toMatchObject({
      text: 'site',
      href: 'https://example.com',
    });
  });

  it('leaves tags the reader does not take as text', () => {
    const doc = 'a List<String> b';
    expect(hidden(stateOf(doc))).toEqual([]);
    expect(hidden(stateOf('a <unknown>b</unknown> c'))).toEqual([]);
  });
});
