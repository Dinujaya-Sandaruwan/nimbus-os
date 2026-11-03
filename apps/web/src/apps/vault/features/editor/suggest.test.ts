import { CompletionContext } from '@codemirror/autocomplete';
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { describe, expect, it } from 'vitest';

import { editorEnv, type EditorEnv } from './env';
import { suggestNotes, wikilinkSource } from './suggest';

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
    expect(sourceAt('[[Plan#he')).toBeNull();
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
