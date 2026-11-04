import { ensureSyntaxTree } from '@codemirror/language';
import { EditorSelection, EditorState } from '@codemirror/state';
import { type WidgetType } from '@codemirror/view';
import { describe, expect, it } from 'vitest';

import type { VaultIndex } from '../../shared/data/VaultIndex';

import { buildBlockDecorations } from './blockWidgets';
import { editorEnv, type EditorEnv } from './env';
import { buildLiveDecorations } from './livePreview';
import { MathWidget } from './mathWidget';
import { revealField, setPointerDown } from './reveal';
import { noteLanguage } from './syntax';
import { CheckboxWidget, fencedTextAt, toggleTaskAt } from './widgets';

function stateOf(doc: string, env: Partial<EditorEnv> | null = null) {
  const state = EditorState.create({
    doc,
    extensions: [noteLanguage, revealField, editorEnv.of({ current: env as EditorEnv | null })],
  });
  ensureSyntaxTree(state, doc.length, 5000);
  return state;
}

/** A note with the caret placed, as if the user had clicked there. */
function withCaret(doc: string, caret: number, env: Partial<EditorEnv> | null = null) {
  const state = stateOf(doc, env);
  return state.update({ selection: { anchor: caret } }).state;
}

interface Drawn {
  from: number;
  to: number;
  text: string;
  className: string;
  widget: WidgetType | null;
  style: string;
}

function drawn(state: EditorState): Drawn[] {
  const out: Drawn[] = [];
  buildLiveDecorations(state, 0, state.doc.length).between(
    0,
    state.doc.length,
    (from, to, deco) => {
      const spec = deco.spec as {
        class?: string;
        widget?: WidgetType;
        attributes?: { style?: string };
      };
      out.push({
        from,
        to,
        text: state.doc.sliceString(from, to),
        className: spec.class ?? '',
        widget: spec.widget ?? null,
        style: spec.attributes?.style ?? '',
      });
    },
  );
  return out;
}

/** What's gone from view, in order. */
const hidden = (state: EditorState) =>
  drawn(state)
    .filter((item) => item.to > item.from && !item.className && !item.widget)
    .map((item) => item.text);

const classesOnLine = (state: EditorState, line: number) => {
  const { from } = state.doc.line(line);
  return drawn(state)
    .filter((item) => item.from === from && item.to === from)
    .map((item) => item.className)
    .join(' ');
};

describe('math in live preview', () => {
  const doc = 'So $x^2$ holds';

  it('draws a formula away from the caret, and shows its source under it', () => {
    const away = drawn(withCaret(doc, 0)).filter((piece) => piece.widget);
    expect(away).toHaveLength(1);
    expect(away[0]?.text).toBe('$x^2$');
    expect(away[0]?.widget).toBeInstanceOf(MathWidget);
    const under = drawn(withCaret(doc, 5));
    expect(under.some((piece) => piece.widget instanceof MathWidget)).toBe(false);
    expect(under.find((piece) => piece.text === '$x^2$')?.className).toContain('cm-vMathSource');
  });

  it('leaves money as it is', () => {
    expect(drawn(withCaret('From $5 to $6', 0)).some((piece) => piece.widget)).toBe(false);
  });
});

describe('which markup is hidden', () => {
  const doc = '**one**\n**two**\n**three**';

  it('hides every line of a note just opened, even with the caret at the top', () => {
    expect(hidden(stateOf(doc))).toEqual(['**', '**', '**', '**', '**', '**']);
  });

  it('shows only the span with the caret', () => {
    expect(hidden(withCaret(doc, doc.indexOf('two')))).toEqual(['**', '**', '**', '**']);
    const state = withCaret(doc, doc.indexOf('two'));
    const shown = drawn(state).filter((item) => !item.className && item.from < 16 && item.from > 7);
    expect(shown).toEqual([]);
  });

  it('shows the spans at each end of a selection', () => {
    const state = stateOf(doc).update({
      selection: EditorSelection.single(2, doc.indexOf('two') + 1),
    }).state;
    expect(hidden(state)).toEqual(['**', '**']);
  });

  it('shows the span at each cursor', () => {
    const state = EditorState.create({
      doc,
      extensions: [noteLanguage, revealField, EditorState.allowMultipleSelections.of(true)],
    }).update({
      selection: EditorSelection.create([
        EditorSelection.cursor(1),
        EditorSelection.cursor(doc.indexOf('three')),
      ]),
    }).state;
    expect(hidden(state)).toEqual(['**', '**']);
  });

  it('shows one span of several on a line, not the others', () => {
    const line = 'a **bold** b *em* c ==mark== d `code` e ~~gone~~';
    const state = withCaret(line, line.indexOf('bold') + 1);
    expect(hidden(state)).toEqual(['*', '*', '==', '==', '`', '`', '~~', '~~']);
  });

  it('leaves a span alone when the caret is next to it but not touching', () => {
    const line = 'word **bold** word';
    expect(hidden(withCaret(line, 2))).toEqual(['**', '**']);
    expect(hidden(withCaret(line, line.indexOf('**')))).toEqual([]);
  });

  it('moves no text on a click, then opens the span at the first key', () => {
    const line = 'a **bold** b';
    const clicked = stateOf(line).update({
      selection: { anchor: 5 },
      userEvent: 'select.pointer',
    }).state;
    expect(hidden(clicked)).toEqual(['**', '**']);
    const key = clicked.update({ selection: { anchor: 6 }, userEvent: 'select' }).state;
    expect(hidden(key)).toEqual([]);
    const typed = clicked.update({
      changes: { from: 5, insert: 'x' },
      selection: { anchor: 6 },
      userEvent: 'input.type',
    }).state;
    expect(hidden(typed)).toEqual([]);
  });

  it('keeps a span closed through the mouse going down and up on it', () => {
    const line = 'a **bold** b';
    const down = stateOf(line).update({ effects: setPointerDown.of(true) }).state;
    const clicked = down.update({ selection: { anchor: 5 }, userEvent: 'select.pointer' }).state;
    const up = clicked.update({ effects: setPointerDown.of(false) }).state;
    expect(hidden(up)).toEqual(['**', '**']);
  });

  it('shows no markup for a Find match in the text of a span or task', () => {
    const found = (doc: string, word: string) =>
      stateOf(doc).update({
        selection: { anchor: doc.indexOf(word), head: doc.indexOf(word) + word.length },
        userEvent: 'select.search',
      }).state;
    expect(hidden(found('a **bold** b', 'bold'))).toEqual(['**', '**']);
    const task = found('- [ ] buy milk', 'milk');
    expect(drawn(task).some((item) => item.widget instanceof CheckboxWidget)).toBe(true);
  });

  it('shows the markup a Find match is itself part of', () => {
    const doc = 'a **bold** b';
    const state = stateOf(doc).update({
      selection: { anchor: 2, head: 4 },
      userEvent: 'select.search',
    }).state;
    expect(hidden(state)).toEqual(['**']);
  });

  it('holds still while the mouse is down, then reveals where it landed', () => {
    const opened = stateOf(doc);
    const down = opened.update({ effects: setPointerDown.of(true) }).state;
    const clicked = down.update({ selection: { anchor: 1 } }).state;
    expect(hidden(clicked)).toHaveLength(6);
    const up = clicked.update({ effects: setPointerDown.of(false) }).state;
    expect(hidden(up)).toHaveLength(4);
  });

  it('keeps the same lines when the caret moves within a line', () => {
    const state = withCaret(doc, 1);
    const moved = state.update({ selection: { anchor: 3 } }).state;
    expect(moved.field(revealField).lines).toBe(state.field(revealField).lines);
  });

  it('follows the text through an edit', () => {
    const state = withCaret(doc, 1);
    const typed = state.update({
      changes: { from: 0, insert: 'x' },
      selection: { anchor: 2 },
    }).state;
    expect(typed.field(revealField).lines).toEqual([{ from: 0, to: 8 }]);
  });
});

describe('inline markup', () => {
  it.each([
    ['*em*', 'cm-vEm', ['*', '*']],
    ['**bold**', 'cm-vStrong', ['**', '**']],
    ['~~gone~~', 'cm-vStrike', ['~~', '~~']],
    ['==mark==', 'cm-vMark', ['==', '==']],
    ['`code`', 'cm-vInlineCode', ['`', '`']],
  ])('%s keeps its style and loses its markers', (doc, className, markers) => {
    const state = stateOf(doc);
    expect(drawn(state).some((item) => item.className === className)).toBe(true);
    expect(hidden(state)).toEqual(markers);
  });

  it('keeps the style on a revealed line, markers showing', () => {
    const state = withCaret('**bold**', 2);
    expect(drawn(state).some((item) => item.className === 'cm-vStrong')).toBe(true);
    expect(hidden(state)).toEqual([]);
  });

  it('shows a Markdown link as its text', () => {
    expect(hidden(stateOf('[text](http://a.example "t")'))).toEqual([
      '[',
      '](http://a.example "t")',
    ]);
  });

  it('leaves a reference link readable', () => {
    expect(hidden(stateOf('[text][ref]'))).toEqual([]);
  });

  it('marks bare and bracketed addresses as links', () => {
    const state = stateOf('go to http://a.example and <http://b.example>');
    const links = drawn(state).filter((item) => item.className === 'cm-vLink');
    expect(links.map((item) => item.text)).toEqual(['http://a.example', 'http://b.example']);
    expect(hidden(state)).toEqual(['<', '>']);
  });

  it.each([
    ['[[Plain]]', ['[[', ']]']],
    ['[[Target|Shown]]', ['[[Target|', ']]']],
    ['[[Target#Part]]', ['[[', ']]']],
    ['[[#Part]]', ['[[#', ']]']],
  ])('%s shows only what the reader shows', (doc, gone) => {
    expect(hidden(stateOf(doc)).filter((text) => text !== '')).toEqual(gone);
  });

  it('marks a link to nothing, but only once the note list is known', () => {
    const env = { listed: true, resolve: (target: string) => (target === 'Yes' ? 'Yes.md' : null) };
    const classes = (doc: string, using: Partial<EditorEnv>) =>
      drawn(stateOf(doc, using)).map((item) => item.className);
    expect(classes('[[No]]', env)).toContain('cm-vWiki cm-vUnresolved');
    expect(classes('[[Yes]]', env)).toContain('cm-vWiki');
    expect(classes('[[No]]', { ...env, listed: false })).toContain('cm-vWiki');
  });

  it('draws a tag', () => {
    const items = drawn(stateOf('a #plan'));
    expect(items.find((item) => item.className === 'cm-vTag')?.text).toBe('#plan');
  });

  it('hides an escaping backslash', () => {
    expect(hidden(stateOf('\\*plain\\*'))).toEqual(['\\', '\\']);
  });

  it('never hides across lines', () => {
    expect(() => drawn(stateOf('![two\nlines](a.png) and [link](a\nb)'))).not.toThrow();
  });

  it('keeps Sinhala text whole around its markup', () => {
    const doc = '**සිංහල** අකුරු';
    const state = stateOf(doc);
    expect(hidden(state)).toEqual(['**', '**']);
    expect(state.doc.toString()).toBe(doc);
  });
});

describe('headings', () => {
  it('sizes the line and hides the #', () => {
    const state = stateOf('text\n\n## Title');
    expect(hidden(state)).toEqual(['## ']);
    expect(classesOnLine(state, 3)).toContain('cm-vh2');
  });

  it('keeps the size when revealed, so the line does not jump', () => {
    const doc = 'text\n\n## Title';
    const state = withCaret(doc, doc.indexOf('# Title'));
    expect(hidden(state)).toEqual([]);
    expect(classesOnLine(state, 3)).toContain('cm-vh2');
  });

  it('hides closing hashes too', () => {
    expect(hidden(stateOf('# Title ##'))).toEqual(['# ', ' ##']);
  });

  it('tells the first line of a note, which needs no gap above', () => {
    const state = stateOf('\n# One\n\n# Two');
    expect(classesOnLine(state, 2)).toContain('cm-vFirst');
    expect(classesOnLine(state, 4)).not.toContain('cm-vFirst');
  });

  it('quietens a first heading that only repeats the note’s name', () => {
    const env = { rel: 'Plans/Big trip.md', listed: false };
    expect(classesOnLine(stateOf('# Big Trip\n\n# Big Trip', env), 1)).toContain('cm-vTitleEcho');
    expect(classesOnLine(stateOf('# Big Trip\n\n# Big Trip', env), 3)).not.toContain(
      'cm-vTitleEcho',
    );
    expect(classesOnLine(stateOf('# Other\n\nwords', env), 1)).not.toContain('cm-vTitleEcho');
    expect(classesOnLine(stateOf('## Big Trip', env), 1)).not.toContain('cm-vTitleEcho');
  });

  it('collapses a setext underline until touched', () => {
    const state = stateOf('Title\n===\n\nnext');
    expect(classesOnLine(state, 1)).toContain('cm-vh1');
    expect(classesOnLine(state, 2)).toContain('cm-vCollapsed');
    const on = withCaret('Title\n===\n\nnext', 7);
    expect(classesOnLine(on, 2)).not.toContain('cm-vCollapsed');
  });
});

describe('lists', () => {
  it('draws a bullet in place of the marker', () => {
    const state = stateOf('- one');
    const bullet = drawn(state).find((item) => item.text === '- ');
    expect(bullet?.widget).not.toBeNull();
    expect(classesOnLine(state, 1)).toContain('cm-vBulleted');
  });

  it('keeps the bullet while typing in its text, and shows the marker with the caret in it', () => {
    const doc = '- one\n- two';
    expect(drawn(withCaret(doc, 3)).filter((item) => item.text === '- ')).toHaveLength(2);
    expect(drawn(withCaret(doc, 1)).filter((item) => item.text === '- ')).toHaveLength(1);
  });

  it('keeps ordered markers showing everywhere', () => {
    const state = stateOf('1. one');
    expect(drawn(state).find((item) => item.text === '1.')?.className).toBe('cm-vOrderedMark');
    expect(hidden(state)).toEqual([]);
  });

  it('turns source indent into depth, on revealed lines as well', () => {
    const doc = '- one\n  - two\n\tcontinued';
    const state = withCaret(doc, doc.indexOf('two'));
    const on = (line: number) =>
      drawn(state).find((item) => item.from === state.doc.line(line).from && item.to === item.from);
    expect(on(1)?.style).toBe('--d:1');
    expect(on(2)?.style).toBe('--d:2');
    expect(hidden(state)).toContain('  ');
    expect(hidden(state)).toContain('\t');
  });

  it('marks the lines after an item as its continuation', () => {
    const state = stateOf('- one\n  more\n- two');
    expect(classesOnLine(state, 2)).toContain('cm-vCont');
    expect(classesOnLine(state, 3)).not.toContain('cm-vCont');
  });

  it('doesn’t style text run on after an item as if it were indented under it', () => {
    const state = stateOf('- item\nrun on\n  under it');
    expect(classesOnLine(state, 1)).toContain('cm-vBulleted');
    expect(classesOnLine(state, 2)).not.toContain('cm-vCont');
    expect(classesOnLine(state, 3)).toContain('cm-vCont');
  });

  it('leaves the indent of code in a list alone', () => {
    const doc = '- one\n\n  ```\n    kept\n  ```';
    const state = stateOf(doc);
    expect(classesOnLine(state, 4)).toContain('cm-vCode');
    expect(hidden(state)).not.toContain('    ');
  });
});

describe('tasks', () => {
  it('only strikes through a task that’s finished', () => {
    const state = stateOf('- [/] going\n- [X] done');
    const boxes = drawn(state).filter((item) => item.widget instanceof CheckboxWidget);
    expect(boxes.map((item) => (item.widget as CheckboxWidget).mark)).toEqual(['/', 'X']);
    expect(classesOnLine(state, 1)).not.toContain('cm-vTaskDone');
    expect(classesOnLine(state, 2)).toContain('cm-vTaskDone');
  });

  it('draws a real checkbox in place of the marker', () => {
    const state = stateOf('- [ ] todo\n- [x] done');
    const boxes = drawn(state).filter((item) => item.widget instanceof CheckboxWidget);
    expect(boxes.map((item) => item.text)).toEqual(['- [ ] ', '- [x] ']);
    expect(boxes.map((item) => (item.widget as CheckboxWidget).mark)).toEqual([' ', 'x']);
    expect(classesOnLine(state, 1)).not.toContain('cm-vTaskDone');
    expect(classesOnLine(state, 2)).toContain('cm-vTaskDone');
  });

  it('keeps the box while typing in the text, and shows the marker with the caret in it', () => {
    const doc = '- [ ] todo';
    const hasBox = (caret: number) =>
      drawn(withCaret(doc, caret)).some((item) => item.widget instanceof CheckboxWidget);
    expect(hasBox(7)).toBe(true);
    expect(hasBox(6)).toBe(true);
    expect(hasBox(4)).toBe(false);
  });

  it.each([
    ['- [ ] a', '- [x] a'],
    ['- [x] a', '- [ ] a'],
    ['- [X] a', '- [ ] a'],
    ['  * [ ] a', '  * [x] a'],
    ['1. [ ] a', '1. [x] a'],
    ['> - [ ] a', '> - [x] a'],
  ])('toggling %j edits the text to %j', (before, after) => {
    const state = stateOf(before);
    const change = toggleTaskAt(state, 0);
    expect(change).not.toBeNull();
    expect(state.update(change ?? {}).state.doc.toString()).toBe(after);
  });

  it('touches only its own line', () => {
    const state = stateOf('- [ ] a\n- [ ] b');
    const change = toggleTaskAt(state, state.doc.line(2).from + 2);
    expect(state.update(change ?? {}).state.doc.toString()).toBe('- [ ] a\n- [x] b');
  });

  it('leaves other lines alone', () => {
    expect(toggleTaskAt(stateOf('plain'), 0)).toBeNull();
  });
});

describe('quotes and rules', () => {
  it('draws a bar for each level and hides the marks', () => {
    const state = stateOf('> one\n> > two');
    expect(hidden(state)).toEqual(['> ', '> ', '> ']);
    const lines = drawn(state).filter((item) => item.className.includes('cm-vQuote'));
    expect(lines.map((item) => item.style)).toEqual(['--q:1', '--q:2']);
  });

  it('draws a rule until the line is touched', () => {
    const state = stateOf('a\n\n---\n\nb');
    expect(classesOnLine(state, 3)).toContain('cm-vRule');
    expect(hidden(state)).toEqual(['---']);
    const on = withCaret('a\n\n---\n\nb', 4);
    expect(classesOnLine(on, 3)).not.toContain('cm-vRule');
  });
});

describe('fenced code', () => {
  const doc = 'a\n\n```js\nconst *a* = 1;\n```\n\nb';

  it('gives each line the block style and replaces the fences', () => {
    const state = stateOf(doc);
    expect(classesOnLine(state, 3)).toContain('cm-vCodeOpen');
    expect(classesOnLine(state, 4)).toContain('cm-vCode');
    expect(classesOnLine(state, 5)).toContain('cm-vCodeClose');
    expect(hidden(state)).toEqual(['```']);
    expect(drawn(state).find((item) => item.text === '```js')?.widget).not.toBeNull();
  });

  it('never reads Markdown inside the block', () => {
    expect(drawn(stateOf(doc)).some((item) => item.className === 'cm-vEm')).toBe(false);
  });

  it('shows the fences on all lines when any is touched', () => {
    const state = withCaret(doc, doc.indexOf('const'));
    expect(drawn(state).some((item) => item.text === '```js')).toBe(false);
    expect(hidden(state)).toEqual([]);
    expect(classesOnLine(state, 5)).toContain('cm-vCode');
  });

  it('copes with a block never closed', () => {
    const state = stateOf('```js\nconst a = 1;');
    expect(classesOnLine(state, 2)).toContain('cm-vCodeClose');
    expect(hidden(state)).toEqual([]);
  });

  it('reads back the code for copying', () => {
    expect(fencedTextAt(stateOf(doc), doc.indexOf('```js'))).toBe('const *a* = 1;');
    expect(fencedTextAt(stateOf('plain'), 0)).toBeNull();
    expect(fencedTextAt(stateOf('```\n```'), 0)).toBe('');
  });

  it('styles indented code without bars', () => {
    const state = stateOf('    code');
    expect(classesOnLine(state, 1)).toContain('cm-vCodeIndented');
  });
});

describe('images and embeds', () => {
  const env = {
    listed: true,
    resolve: (target: string) =>
      ({ 'a.png': 'pics/a.png', Other: 'Other.md', 'b.pdf': 'b.pdf' })[target] ?? null,
    index: {
      subscribe: () => () => undefined,
      textOf: () => '# Head\nbody',
      getSnapshot: () => ({}) as ReturnType<VaultIndex['getSnapshot']>,
    },
  };
  const widgetOn = (state: EditorState) => drawn(state).find((item) => item.widget)?.widget;

  it.each([
    ['![[a.png]]', 'VaultImageWidget'],
    ['![[Other]]', 'NoteEmbedWidget'],
    ['![[b.pdf]]', 'AttachmentWidget'],
    ['![[Nothing]]', 'NoteTextWidget'],
    ['![alt](a.png)', 'VaultImageWidget'],
    ['![alt](https://a.example/b.png)', 'WebImageWidget'],
    ['![alt](missing.png)', 'NoteTextWidget'],
  ])('%s draws %s', (doc, name) => {
    expect(widgetOn(stateOf(doc, env))?.constructor.name).toBe(name);
  });

  it('replaces the markup, or sits after it on a revealed line', () => {
    const closed = drawn(stateOf('![[a.png]]', env)).find((item) => item.widget);
    expect(closed?.text).toBe('![[a.png]]');
    const open = drawn(withCaret('![[a.png]]', 3, env)).find((item) => item.widget);
    expect(open?.from).toBe(open?.to);
    expect(open?.from).toBe('![[a.png]]'.length);
  });
});

describe('blank lines', () => {
  it('makes one blank line the gap between blocks', () => {
    expect(classesOnLine(stateOf('one\n\ntwo'), 2)).toBe('cm-vGap');
  });

  it('leaves less under a heading, whose padding gave most of it', () => {
    expect(classesOnLine(stateOf('# Head\n\ntext'), 2)).toBe('cm-vGapTight');
  });

  it('leaves several blank lines as written', () => {
    const state = stateOf('one\n\n\ntwo');
    expect(classesOnLine(state, 2)).toBe('');
    expect(classesOnLine(state, 3)).toBe('');
  });

  it('leaves blank lines in code alone', () => {
    expect(classesOnLine(stateOf('```\na\n\nb\n```'), 3)).not.toContain('cm-vGap');
  });

  it('leaves the last empty line at full height, to type on', () => {
    expect(classesOnLine(stateOf('one\n'), 2)).toBe('');
  });
});

describe('frontmatter', () => {
  const doc = '---\ntitle: One\n---\n\n# Head';

  it('draws nothing inside it, whatever Markdown thinks it is', () => {
    const state = stateOf(doc);
    expect(hidden(state)).toEqual(['# ']);
    expect(classesOnLine(state, 3)).toBe('');
  });

  it('becomes a properties block until touched', () => {
    const block = (state: EditorState) => {
      let found: [number, number] | null = null;
      buildBlockDecorations(state).between(0, state.doc.length, (from, to) => {
        found ??= [from, to];
      });
      return found;
    };
    const env = {
      draw: () => ({
        update: () => undefined,
        destroy: () => undefined,
      }),
    };
    expect(block(stateOf(doc, env))).toEqual([0, doc.indexOf('\n\n#')]);
    expect(block(withCaret(doc, 5, env))).toBeNull();
    expect(block(withCaret(doc, doc.length, env))).toEqual([0, doc.indexOf('\n\n#')]);
  });

  it('stays as text if it holds no properties', () => {
    let count = 0;
    const state = stateOf('---\n---\nbody');
    buildBlockDecorations(state).between(0, state.doc.length, () => {
      count++;
    });
    expect(count).toBe(0);
  });

  it('starts the page after it', () => {
    expect(classesOnLine(stateOf(doc), 5)).toContain('cm-vFirst');
  });
});

describe('tables', () => {
  const doc = 'a\n\n| h |\n| - |\n| *c* |\n\nb';
  const tableIn = (state: EditorState) => {
    let found = '';
    buildBlockDecorations(state).between(0, state.doc.length, (from, to) => {
      found = state.doc.sliceString(from, to);
    });
    return found;
  };

  it('draws as a table with the caret elsewhere', () => {
    expect(tableIn(stateOf(doc))).toBe('| h |\n| - |\n| *c* |');
    expect(tableIn(withCaret(doc, 0))).toBe('| h |\n| - |\n| *c* |');
  });

  it('goes back to text when any line is touched', () => {
    const state = withCaret(doc, doc.indexOf('*c*'));
    expect(tableIn(state)).toBe('');
    expect(classesOnLine(state, 4)).toContain('cm-vTableSource');
  });

  it('leaves the text inside to the widget', () => {
    expect(drawn(stateOf(doc)).some((item) => item.className === 'cm-vEm')).toBe(false);
  });

  it('leaves a table in a list as aligned text', () => {
    const inList = '- a\n\n  | h |\n  | - |\n  | c |';
    const state = stateOf(inList);
    expect(tableIn(state)).toBe('');
    expect(classesOnLine(state, 3)).toContain('cm-vTableSource');
  });
});
