import { ensureSyntaxTree } from '@codemirror/language';
import { EditorState, Text } from '@codemirror/state';
import { describe, expect, it } from 'vitest';

import { loadParser } from '../../shared/highlight/engine';

import { frontmatterOf, noteLanguage } from './syntax';

function namesIn(source: string): Map<string, string[]> {
  const state = EditorState.create({ doc: source, extensions: noteLanguage });
  const tree = ensureSyntaxTree(state, source.length, 5000);
  const found = new Map<string, string[]>();
  tree?.iterate({
    enter(node) {
      found.set(node.name, [...(found.get(node.name) ?? []), source.slice(node.from, node.to)]);
    },
  });
  return found;
}

describe('noteLanguage', () => {
  it('reads wikilinks and embeds', () => {
    const found = namesIn('see [[A note|shown]] and ![[pic.png]]');
    expect(found.get('WikiLink')).toEqual(['[[A note|shown]]']);
    expect(found.get('WikiEmbed')).toEqual(['![[pic.png]]']);
    expect(found.get('WikiMark')).toEqual(['[[', ']]', '![[', ']]']);
  });

  it('reads math in a line, and leaves money alone', () => {
    expect(namesIn('So $x^2$ holds').get('InlineMath')).toEqual(['$x^2$']);
    expect(namesIn('From $5 to $6').get('InlineMath')).toBeUndefined();
    expect(namesIn('A $ b $ c').get('InlineMath')).toBeUndefined();
    expect(namesIn('Across $a\nb$ lines').get('InlineMath')).toBeUndefined();
  });

  it('takes a math block as one piece, cutting a paragraph short as the reader does', () => {
    expect(namesIn('$$\nx\n\ny\n$$\nAfter').get('MathBlock')).toEqual(['$$\nx\n\ny\n$$']);
    expect(namesIn('Before\n$$x$$\nAfter').get('MathBlock')).toEqual(['$$x$$']);
    expect(namesIn('Before\n$$x$$\nAfter').get('Paragraph')).toEqual(['Before', 'After']);
  });

  it('leaves a $$ that nothing closes as text', () => {
    const found = namesIn('$$\nNothing closes this\n\n# Heading');
    expect(found.get('MathBlock')).toBeUndefined();
    expect(found.get('ATXHeading1')).toEqual(['# Heading']);
  });

  it('doesn’t run a math block out of the quote it started in', () => {
    const found = namesIn('> $$\n> x\nOutside $$\n\n# After');
    expect(found.get('ATXHeading1')).toEqual(['# After']);
  });

  it('leaves an unfinished wikilink alone', () => {
    expect(namesIn('open [[ and on\nthe next ]] line').get('WikiLink')).toBeUndefined();
    expect(namesIn('empty [[]] here').get('WikiLink')).toBeUndefined();
  });

  it('prefers a wikilink to a Markdown link', () => {
    const found = namesIn('[[a]](b)');
    expect(found.get('WikiLink')).toEqual(['[[a]]']);
    expect(found.get('Link')).toBeUndefined();
  });

  it('reads ==highlights==', () => {
    const found = namesIn('some ==marked== text and a == b');
    expect(found.get('Highlight')).toEqual(['==marked==']);
    expect(found.get('HighlightMark')).toEqual(['==', '==']);
  });

  it.each([
    ['#plan today', ['#plan']],
    ['today (#plan/next)', ['#plan/next']],
    ['a#plan', undefined],
    ['issue #2', undefined],
  ])('finds tags in %j', (source, tags) => {
    expect(namesIn(source).get('Tag')).toEqual(tags);
  });

  it('takes Sinhala text as a tag too', () => {
    expect(namesIn('#සටහන් text').get('Tag')).toEqual(['#සටහන්']);
  });

  it('keeps GFM tables, tasks and strikethrough', () => {
    const found = namesIn('- [x] done ~~gone~~\n\n| a |\n| - |\n| b |');
    expect(found.get('TaskMarker')).toEqual(['[x]']);
    expect(found.get('Strikethrough')).toEqual(['~~gone~~']);
    expect(found.has('Table')).toBe(true);
  });

  it('nests a loaded language in a fence', async () => {
    await loadParser('js');
    const source = '```js\nconst a = 1;\n```';
    const state = EditorState.create({ doc: source, extensions: noteLanguage });
    const tree = ensureSyntaxTree(state, source.length, 5000);
    expect(namesIn(source).get('CodeInfo')).toEqual(['js']);
    // An overlay isn't walked by iterate, but looking up a position goes into it.
    expect(tree?.resolveInner(source.indexOf(' a =') + 1, 1).name).toBe('VariableDefinition');
  });
});

describe('frontmatterOf', () => {
  it('finds the block and where it ends', () => {
    const source = '---\ntitle: One\ntags: [a, b]\n---\nBody';
    const found = frontmatterOf(Text.of(source.split('\n')));
    expect(found?.to).toBe(source.indexOf('\nBody'));
    expect(found?.properties.map((property) => property.key)).toEqual(['title', 'tags']);
  });

  it.each(['Body\n---\ntitle: One\n---', '---\ntitle: never closed', ''])('skips %j', (source) => {
    expect(frontmatterOf(Text.of(source.split('\n')))).toBeNull();
  });
});
