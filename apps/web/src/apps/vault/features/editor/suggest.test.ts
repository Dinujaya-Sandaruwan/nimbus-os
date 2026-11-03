import { CompletionContext } from '@codemirror/autocomplete';
import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { describe, expect, it } from 'vitest';

import { headingKey } from '../../shared/markdown/blocks';
import { Resolver } from '../../shared/resolve';

import { editorEnv, type EditorEnv } from './env';
import {
  folderLabel,
  headingAsTarget,
  linkTargetFor,
  suggestNotes,
  suggestTags,
  tagSource,
  titleCounts,
  wikilinkSource,
} from './suggest';
import { noteLanguage } from './syntax';

const NOTES = ['Plan.md', 'Area/Plain Notes.md', 'Other.md'];

function sourceAt(doc: string) {
  const state = EditorState.create({
    doc,
    extensions: editorEnv.of({ current: { notes: NOTES } as unknown as EditorEnv }),
  });
  return wikilinkSource(new CompletionContext(state, doc.length, false));
}

describe('suggestNotes', () => {
  it('ranks by match, and leaves out what does not match', () => {
    expect(suggestNotes('pl', NOTES)).toEqual(['Plan.md', 'Area/Plain Notes.md']);
    expect(suggestNotes('zz', NOTES)).toEqual([]);
  });

  it('keeps the list short', () => {
    const many = Array.from({ length: 20 }, (_, i) => `Note ${i}.md`);
    expect(suggestNotes('', many)).toHaveLength(8);
  });
});

describe('notes that share a title', () => {
  const SAME = ['Plan.md', 'Work/Plan.md', 'Home/a/b/c/Plan.md', 'Solo.md', 'Work/Other.md'];
  const counts = titleCounts(SAME);

  it('writes a path only when the title alone could mean another note', () => {
    expect(linkTargetFor('Solo.md', counts)).toBe('Solo');
    expect(linkTargetFor('Work/Other.md', counts)).toBe('Other');
    expect(linkTargetFor('Work/Plan.md', counts)).toBe('Work/Plan');
    expect(linkTargetFor('Plan.md', counts)).toBe('/Plan');
  });

  it('takes each path to the note it was picked for', () => {
    const resolver = new Resolver(SAME);
    for (const rel of SAME) {
      expect(resolver.resolve(linkTargetFor(rel, counts), 'Work/Other.md')).toBe(rel);
    }
  });

  it('shows the folder, the near end of a deep one, and names the root when it matters', () => {
    expect(folderLabel('Work/Plan.md', counts)).toBe('Work');
    expect(folderLabel('Home/a/b/c/Plan.md', counts)).toBe('… / b / c');
    expect(folderLabel('Plan.md', counts)).toBe('Vault root');
    expect(folderLabel('Solo.md', counts)).toBe('');
  });

  it('finds a note by its path once a slash is typed', () => {
    expect(suggestNotes('work/pl', SAME)).toEqual(['Work/Plan.md']);
  });

  it('writes the path into the link', () => {
    const view = new EditorView({
      state: EditorState.create({
        doc: '[[pla]]',
        selection: { anchor: 5 },
        extensions: editorEnv.of({ current: { notes: SAME } as unknown as EditorEnv }),
      }),
    });
    const result = wikilinkSource(new CompletionContext(view.state, 5, false));
    const option = result?.options.find((each) => each.detail === 'Work');
    if (typeof option?.apply === 'function') option.apply(view, option, 0, 0);
    expect(view.state.doc.toString()).toBe('[[Work/Plan]]');
    view.destroy();
  });
});

describe('tags after #', () => {
  const FACTS = new Map([
    ['a.md', { tags: ['task', 'area/sub'] }],
    ['b.md', { tags: ['Task', 'talk'] }],
    ['c.md', { tags: ['tall'] }],
  ]);
  const resultAt = (doc: string) =>
    tagSource(
      new CompletionContext(
        EditorState.create({
          doc,
          extensions: [
            noteLanguage,
            editorEnv.of({
              current: { index: { getSnapshot: () => ({ facts: FACTS }) } } as unknown as EditorEnv,
            }),
          ],
        }),
        doc.length,
        false,
      ),
    );

  it('counts a tag however it is capitalised, and puts the most used first', () => {
    expect(suggestTags('', FACTS)[0]).toEqual({ tag: 'task', count: 2 });
    expect(suggestTags('ta', FACTS).map(({ tag }) => tag)).toContain('talk');
    expect(suggestTags('zz', FACTS)).toEqual([]);
  });

  it('offers tags from the #, to be replaced with a space after them', () => {
    const result = resultAt('see #tas');
    expect(result?.from).toBe(4);
    expect(result?.options[0]).toMatchObject({ label: '#task', detail: '2', apply: '#task ' });
  });

  it('stays quiet in a heading, a link and in code', () => {
    expect(resultAt('# ta')).toBeNull();
    expect(resultAt('[[Plan#ta')).toBeNull();
    const inline = 'a `b #ta c`';
    const state = EditorState.create({
      doc: inline,
      extensions: [noteLanguage, editorEnv.of({ current: {} as unknown as EditorEnv })],
    });
    ensureSyntaxTree(state, inline.length, 5000);
    expect(tagSource(new CompletionContext(state, 8, false))).toBeNull();
  });
});

describe('headings after [[Note#', () => {
  const HEADINGS = [
    { level: 1, text: 'Goals', line: 0 },
    { level: 2, text: 'Next steps', line: 4 },
    { level: 2, text: 'Why #1 | now', line: 9 },
  ];
  const envWith = (rel = 'Here.md') =>
    ({
      rel,
      notes: NOTES,
      resolve: (target: string) => (target === 'Plan' ? 'Plan.md' : null),
      index: {
        getSnapshot: () => ({ facts: new Map([['Plan.md', { headings: HEADINGS }]]) }),
      },
    }) as unknown as EditorEnv;
  const resultAt = (doc: string, caret = doc.length) =>
    wikilinkSource(
      new CompletionContext(
        EditorState.create({ doc, extensions: editorEnv.of({ current: envWith() }) }),
        caret,
        false,
      ),
    );

  it('offers the headings of the note, in order, starting after the #', () => {
    const result = resultAt('see [[Plan#');
    expect(result?.from).toBe(11);
    expect(result?.options.map((option) => [option.label, option.detail])).toEqual([
      ['Goals', 'H1'],
      ['Next steps', 'H2'],
      ['Why #1 | now', 'H2'],
    ]);
  });

  it('narrows them as the heading is typed', () => {
    expect(resultAt('[[Plan#nex')?.options.map((option) => option.label)).toEqual(['Next steps']);
  });

  it('offers nothing for a note that is not there', () => {
    expect(resultAt('[[Nowhere#')?.options).toEqual([]);
  });

  it('reads the note being written from its current text', () => {
    const doc = '# Fresh heading\n\n[[#';
    expect(resultAt(doc)?.options.map((option) => option.label)).toEqual(['Fresh heading']);
  });

  it('writes the heading into the link, without what would break it', () => {
    const doc = 'a [[Plan#wh]] b';
    const view = new EditorView({
      state: EditorState.create({
        doc,
        selection: { anchor: 11 },
        extensions: editorEnv.of({ current: envWith() }),
      }),
    });
    const option = wikilinkSource(new CompletionContext(view.state, 11, false))?.options[0];
    if (typeof option?.apply === 'function') option.apply(view, option, 0, 0);
    expect(view.state.doc.toString()).toBe('a [[Plan#Why 1 now]] b');
    expect(view.state.selection.main.head).toBe(20);
    view.destroy();
  });

  it('agrees with how a link finds a heading', () => {
    expect(headingKey(headingAsTarget('Why #1 | now'))).toBe(headingKey('Why #1 | now'));
  });

  it('stays quiet in code', () => {
    const doc = '```\n[[Plan#\n```';
    const state = EditorState.create({
      doc,
      extensions: [noteLanguage, editorEnv.of({ current: envWith() })],
    });
    ensureSyntaxTree(state, doc.length, 5000);
    expect(wikilinkSource(new CompletionContext(state, 11, false))).toBeNull();
  });
});

describe('wikilinkSource', () => {
  it('offers notes after [[, by title with their folder beside', () => {
    const result = wikilinkSource(
      new CompletionContext(
        EditorState.create({
          doc: 'see [[pl',
          extensions: editorEnv.of({ current: { notes: NOTES } as unknown as EditorEnv }),
        }),
        8,
        false,
      ),
    );
    expect(result?.from).toBe(6);
    expect(result?.options.map((option) => [option.label, option.detail])).toEqual([
      ['Plan', ''],
      ['Plain Notes', 'Area'],
    ]);
  });

  it('stays quiet outside a link, and past its heading or alias', () => {
    expect(sourceAt('plain')).toBeNull();
    expect(sourceAt('[[done]] after')).toBeNull();
    expect(sourceAt('[[Plan|sh')).toBeNull();
  });

  it('completes the link, closing it once and leaving the caret after it', () => {
    const finish = (doc: string, caret: number) => {
      const view = new EditorView({
        state: EditorState.create({
          doc,
          selection: { anchor: caret },
          extensions: editorEnv.of({ current: { notes: NOTES } as unknown as EditorEnv }),
        }),
      });
      const result = wikilinkSource(new CompletionContext(view.state, caret, false));
      const option = result?.options[0];
      if (typeof option?.apply === 'function') option.apply(view, option, 0, 0);
      const out = [view.state.doc.toString(), view.state.selection.main.head];
      view.destroy();
      return out;
    };
    expect(finish('a [[pl', 6)).toEqual(['a [[Plan]]', 10]);
    expect(finish('a [[pl]] b', 6)).toEqual(['a [[Plan]] b', 10]);
  });
});
