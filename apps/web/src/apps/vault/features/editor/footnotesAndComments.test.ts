import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import type { WidgetType } from '@codemirror/view';
import { describe, expect, it } from 'vitest';

import { footnoteDefinitionAt, footnoteNumbersOf, FootnoteRefWidget } from './footnotes';
import { buildLiveDecorations } from './livePreview';
import { caretPastMarkers, revealField } from './reveal';
import { noteLanguage } from './syntax';

function stateOf(doc: string) {
  const state = EditorState.create({
    doc,
    extensions: [noteLanguage, revealField, caretPastMarkers],
  });
  ensureSyntaxTree(state, doc.length, 5000);
  return state;
}

const atCaret = (doc: string, caret: number) =>
  stateOf(doc).update({ selection: { anchor: caret }, userEvent: 'select' }).state;

function drawn(state: EditorState) {
  const out: { text: string; className: string; widget: WidgetType | null }[] = [];
  buildLiveDecorations(state, 0, state.doc.length).between(0, state.doc.length, (from, to, d) => {
    const spec = d.spec as { class?: string; widget?: WidgetType };
    out.push({
      text: state.doc.sliceString(from, to),
      className: spec.class ?? '',
      widget: spec.widget ?? null,
    });
  });
  return out;
}

const hidden = (state: EditorState) =>
  drawn(state)
    .filter((item) => item.text && !item.className && !item.widget)
    .map((item) => item.text);

const nodeNames = (state: EditorState) => {
  const names: string[] = [];
  syntaxTree(state).iterate({
    enter(node) {
      names.push(node.name);
    },
  });
  return names;
};

describe('comments', () => {
  const doc = 'before %%secret%% after';

  it('hides a comment in a line', () => {
    expect(hidden(stateOf(doc))).toEqual(['%%secret%%']);
  });

  it('shows it, muted, as the caret reaches it', () => {
    const state = atCaret(doc, doc.indexOf('secret'));
    expect(hidden(state)).toEqual([]);
    expect(drawn(state).map((item) => item.className)).toContain('cm-vComment');
  });

  it('leaves it alone in code', () => {
    expect(hidden(stateOf('`%%kept%%`'))).not.toContain('%%kept%%');
  });

  it('leaves a lone %% as text', () => {
    expect(hidden(stateOf('100%% sure'))).toEqual([]);
  });

  it('hides an HTML comment in a line, as the reader does', () => {
    expect(hidden(stateOf('one <!-- gone --> two'))).toEqual(['<!-- gone -->']);
  });
});

describe('footnotes', () => {
  const doc = 'See this[^a] and that[^b].\n\n[^b]: Second first\n[^a]: Then this';

  it('numbers them in the order their definitions are written, as the reader does', () => {
    expect([...footnoteNumbersOf(stateOf(doc).doc)]).toEqual([
      ['b', 1],
      ['a', 2],
    ]);
  });

  it('ignores a definition written in code', () => {
    const fenced = '```\n[^x]: not one\n```\n[^y]: one';
    expect([...footnoteNumbersOf(stateOf(fenced).doc).keys()]).toEqual(['y']);
  });

  it('draws a reference as its number, not as a link', () => {
    const items = drawn(stateOf(doc));
    const widgets = items.filter((item) => item.widget instanceof FootnoteRefWidget);
    expect(widgets.map((item) => item.text)).toEqual(['[^a]', '[^b]']);
    expect(items.map((item) => item.className)).not.toContain('cm-vLink');
  });

  it('shows a reference the caret reaches', () => {
    const state = atCaret(doc, doc.indexOf('[^a]') + 2);
    expect(drawn(state).some((item) => item.className === 'cm-vFootnoteSource')).toBe(true);
  });

  it('parses a definition, even one that cuts a paragraph short', () => {
    const names = nodeNames(stateOf('Text\n[^a]: note with **bold**'));
    expect(names).toContain('FootnoteDef');
    expect(names).toContain('StrongEmphasis');
    expect(names).not.toContain('LinkReference');
  });

  it('takes indented lines into a definition, not into a code block', () => {
    const names = nodeNames(stateOf('[^a]: first\n    second\n\nafter'));
    expect(names).not.toContain('CodeBlock');
    const state = stateOf('[^a]: first\n    second\n\nafter');
    const classes = drawn(state)
      .map((item) => item.className)
      .filter((name) => name.includes('cm-vFootnoteDef'));
    expect(classes).toHaveLength(2);
  });

  it('draws a definition with its number instead of its label', () => {
    const items = drawn(stateOf('[^a]: Note'));
    expect(items.some((item) => item.text === '[^a]: ' && item.widget)).toBe(true);
  });

  it('lands past the label, with the caret at the text', () => {
    const state = stateOf('one\n[^a]: Note');
    const next = state.update({
      selection: { anchor: 4 },
      userEvent: 'select.search',
    }).state;
    expect(next.selection.main.head).toBe(4 + '[^a]: '.length);
  });

  it('finds where a definition is', () => {
    expect(footnoteDefinitionAt(stateOf(doc).doc, 'a')).toBe(doc.indexOf('[^a]:'));
    expect(footnoteDefinitionAt(stateOf(doc).doc, 'nope')).toBeNull();
  });
});

describe('brackets that lead nowhere', () => {
  it('are not links', () => {
    expect(drawn(stateOf('> [!note] Title')).map((i) => i.className)).not.toContain('cm-vLink');
    expect(drawn(stateOf('a [word] b')).map((i) => i.className)).not.toContain('cm-vLink');
  });

  it('leaves real links alone', () => {
    const classes = (doc: string) => drawn(stateOf(doc)).map((i) => i.className);
    expect(classes('[a](https://example.com)')).toContain('cm-vLink');
    expect(classes('[a][ref]')).toContain('cm-vLink');
  });
});
