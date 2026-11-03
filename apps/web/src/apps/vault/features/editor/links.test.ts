import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';

import { linkAt } from './links';
import { noteLanguage } from './syntax';

function at(doc: string, word: string) {
  const state = EditorState.create({ doc, extensions: noteLanguage });
  ensureSyntaxTree(state, doc.length, 5000);
  return linkAt(state, doc.indexOf(word));
}

describe('linkAt', () => {
  it('reads a wikilink with all its parts', () => {
    const hit = at('see [[Target#Part|Shown]] here', 'Shown');
    expect(hit).toMatchObject({
      kind: 'note',
      ref: { target: 'Target', heading: 'Part', alias: 'Shown' },
      from: 4,
      to: 25,
    });
  });

  it('reads a link to a place in the same note', () => {
    expect(at('[[#Part]]', 'Part')).toMatchObject({ ref: { target: '', heading: 'Part' } });
  });

  it('reads a web link from anywhere in it, styled or not', () => {
    const doc = '[some **bold** text](https://a.example/b)';
    expect(at(doc, 'bold')).toMatchObject({ kind: 'url', href: 'https://a.example/b' });
  });

  it('reads a Markdown link to a local note as a note', () => {
    expect(at('[text](Other%20note.md)', 'text')).toMatchObject({ kind: 'note' });
  });

  it('refuses addresses that could run something', () => {
    expect(at('[text](javascript:alert)', 'text')).not.toMatchObject({ kind: 'url' });
  });

  it('reads bare addresses', () => {
    expect(at('go https://a.example now', 'https')).toMatchObject({
      kind: 'url',
      href: 'https://a.example',
    });
  });

  it('reads a tag', () => {
    expect(at('a #plan/next/ b', '#plan')).toMatchObject({ kind: 'tag', tag: 'plan/next' });
  });

  it('finds nothing in plain text', () => {
    expect(at('just words', 'words')).toBeNull();
  });
});
