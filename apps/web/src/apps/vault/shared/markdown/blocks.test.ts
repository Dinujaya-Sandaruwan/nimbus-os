import { describe, expect, it } from 'vitest';

import { parseNote, sliceBlock, sliceHeading, splitRow, toggleTask, type Block } from './blocks';
import { plainText } from './inline';

const blocks = (source: string) => parseNote(source).blocks;
const paragraphText = (block: Block | undefined) =>
  block?.type === 'paragraph' ? plainText(block.children) : null;

describe('parseNote', () => {
  it('reads headings of both kinds, and a tag is not one', () => {
    const parsed = blocks('# One\n\nTwo\n===\n\nThree\n---\n\n#tag at start');
    expect(parsed.map((block) => block.type)).toEqual([
      'heading',
      'heading',
      'heading',
      'paragraph',
    ]);
    expect(parsed[1]).toMatchObject({ level: 1, line: 2 });
    expect(parsed[2]).toMatchObject({ level: 2 });
  });

  it('nests lists by indent, with tabs or spaces', () => {
    const [list] = blocks('- a\n\t- b\n\t\t- c\n- d\n    - e');
    expect(list).toMatchObject({ type: 'list', items: [{ line: 0 }, { line: 3 }] });
    if (list?.type !== 'list') throw new Error('no list');
    const nested = list.items[0]?.blocks[1];
    expect(nested).toMatchObject({ type: 'list', items: [{ line: 1 }] });
    if (nested?.type !== 'list') throw new Error('no nested list');
    expect(nested.items[0]?.blocks[1]).toMatchObject({ type: 'list', items: [{ line: 2 }] });
  });

  it('keeps ordered lists counting from their first number', () => {
    expect(blocks('3. a\n4. b')[0]).toMatchObject({ ordered: true, start: 3 });
  });

  it('reads task boxes and remembers their source lines through nesting', () => {
    const [list] = blocks('text\n\n- [ ] one\n- [x] two\n- [/] three\n- plain');
    expect(blocks('text\n\n- [ ] one')[1]).toMatchObject({
      items: [{ checked: false, line: 2 }],
    });
    expect(list?.type).toBe('paragraph');
    const parsed = blocks('- [ ] one\n- [x] two\n- [/] three\n- plain')[0];
    expect(parsed).toMatchObject({
      items: [
        { checked: false, mark: ' ' },
        { checked: true, mark: 'x' },
        { checked: true, mark: '/' },
        { checked: null, mark: null },
      ],
    });
  });

  it('keeps list items after blank lines in the same list', () => {
    const parsed = blocks('- a\n\n- b\n\n  more of b\n\nafter');
    expect(parsed.map((block) => block.type)).toEqual(['list', 'paragraph']);
    expect(parsed[0]).toMatchObject({ items: [{}, { line: 2 }] });
  });

  it('reads tables, with alignment and links holding bars', () => {
    const [table] = blocks('| a | b |\n|:--|--:|\n| [[n\\|x]] | `c|d` |\n| only |\n\nafter');
    expect(table).toMatchObject({
      type: 'table',
      align: ['left', 'right'],
      head: [[{ text: 'a' }], [{ text: 'b' }]],
    });
    if (table?.type !== 'table') throw new Error('no table');
    expect(table.rows[0]?.[0]?.[0]).toMatchObject({
      type: 'wikilink',
      ref: { target: 'n', alias: 'x' },
    });
    expect(table.rows[0]?.[1]?.[0]).toEqual({ type: 'code', text: 'c|d' });
    expect(table.rows[1]).toHaveLength(2);
  });

  it('does not take a sentence with a bar for a table', () => {
    expect(blocks('this | that\nmore')[0]?.type).toBe('paragraph');
  });

  it('keeps code blocks untouched, whichever way they are written', () => {
    expect(blocks('```js\n# not a heading\n- [ ] no\n```\nafter')[0]).toEqual({
      type: 'code',
      language: 'js',
      text: '# not a heading\n- [ ] no',
      line: 0,
    });
    expect(blocks('~~~\na\n~~~')[0]).toMatchObject({ type: 'code', text: 'a' });
    expect(blocks('    code\n\n    more')[0]).toMatchObject({ type: 'code', text: 'code\n\nmore' });
    expect(blocks('```\nnever closed\nstill')[0]).toMatchObject({ text: 'never closed\nstill' });
  });

  it('nests inside quotes, with source lines intact', () => {
    const [quote] = blocks('intro\n\n> # Head\n> - [ ] task\n>\n> para')[1]
      ? [blocks('intro\n\n> # Head\n> - [ ] task\n>\n> para')[1]]
      : [];
    expect(quote).toMatchObject({
      type: 'quote',
      blocks: [{ type: 'heading', line: 2 }, { type: 'list', items: [{ line: 3 }] }, { line: 5 }],
    });
  });

  it('reads callouts, folded or not, and separates neighbours', () => {
    const parsed = blocks('> [!NOTE] Title\n> body\n\n> [!warning]-\n> hidden\n\n> plain');
    expect(parsed[0]).toMatchObject({
      type: 'callout',
      kind: 'note',
      fold: null,
      title: [{ text: 'Title' }],
      blocks: [{ type: 'paragraph' }],
    });
    expect(parsed[1]).toMatchObject({ type: 'callout', kind: 'warning', fold: '-', title: null });
    expect(parsed[2]?.type).toBe('quote');
  });

  it('reads frontmatter only at the very top, and counts lines from the file', () => {
    const note = parseNote('---\ntitle: T\n---\n\n- [ ] x');
    expect(note.frontmatter?.properties).toEqual([{ key: 'title', value: 'T' }]);
    expect(note.blocks[0]).toMatchObject({ items: [{ line: 4 }] });
    expect(parseNote('text\n---\ntitle: T\n---').frontmatter).toBeNull();
    expect(parseNote('---\nnever closed').frontmatter).toBeNull();
    expect(parseNote('\uFEFF---\na: 1\n---\n').frontmatter).not.toBeNull();
  });

  it('collects footnote definitions apart from the text', () => {
    const note = parseNote('See[^1].\n\n[^1]: The note\n    goes on\n\nafter');
    expect(note.blocks.map((block) => block.type)).toEqual(['paragraph', 'paragraph']);
    expect(note.footnotes[0]).toMatchObject({ id: '1', line: 2 });
    expect(note.footnotes[0]?.blocks[0]).toMatchObject({ type: 'paragraph' });
  });

  it('hides block ids and comments from the reader', () => {
    expect(paragraphText(blocks('A line ^abc-1')[0])).toBe('A line');
    expect(blocks('%%\nhidden\n%%\nshown').map(paragraphText)).toEqual(['shown']);
  });

  it('reads math blocks', () => {
    expect(blocks('$$\nx^2\n$$')[0]).toMatchObject({ type: 'math', text: 'x^2' });
    expect(blocks('$$x$$')[0]).toMatchObject({ type: 'math', text: 'x' });
    expect(blocks('$$\na\nb$$\n\nAfter')[1]).toMatchObject({ type: 'paragraph' });
  });

  it('reads a $$ that never closes as text, not as all that follows', () => {
    const found = blocks('$$\nNothing closes this\n\n# Heading\n\nAfter');
    expect(found.map((block) => block.type)).toEqual(['paragraph', 'heading', 'paragraph']);
  });

  it('copes with Windows line ends', () => {
    expect(blocks('# A\r\n\r\n- b\r\n')).toMatchObject([
      { type: 'heading', line: 0 },
      { type: 'list', line: 2 },
    ]);
  });

  it('ends a paragraph at a list, but not at a sentence that starts with a year', () => {
    expect(blocks('para\n- item').map((block) => block.type)).toEqual(['paragraph', 'list']);
    expect(blocks('para\n1986. A year').map((block) => block.type)).toEqual(['paragraph']);
  });

  it('never throws or hangs on odd input', () => {
    for (const odd of ['>', '- ', '|', '---', '```', '$$', '[^x]:', '>>>>', '\t\t', '- [', '#']) {
      expect(() => parseNote(odd)).not.toThrow();
    }
  });
});

describe('splitRow', () => {
  it('splits on the bars that are borders', () => {
    expect(splitRow('| a | b |')).toEqual(['a', 'b']);
    expect(splitRow('a | b')).toEqual(['a', 'b']);
    expect(splitRow('| a \\| b |')).toEqual(['a | b']);
  });
});

describe('toggleTask', () => {
  it('flips one box and leaves every other byte alone', () => {
    const note = '---\na: 1\n---\n- [ ] one  \n\t- [x] two\n> - [/] three\r\n1. [ ] four';
    expect(toggleTask(note, 3)).toBe(note.replace('- [ ] one', '- [x] one'));
    expect(toggleTask(note, 4)).toBe(note.replace('- [x] two', '- [ ] two'));
    expect(toggleTask(note, 5)).toBe(note.replace('- [/] three', '- [ ] three'));
    expect(toggleTask(note, 6)).toBe(note.replace('1. [ ] four', '1. [x] four'));
  });

  it('changes nothing on a line without a box', () => {
    expect(toggleTask('- plain [ ] text', 0)).toBe('- plain [ ] text');
    expect(toggleTask('a', 9)).toBe('a');
  });
});

describe('sliceHeading', () => {
  const note = '# A\nintro\n## B\nb text\n### C\nc text\n## D\nd text\n```\n# not this\n```';

  it('runs to the next heading as big or bigger', () => {
    expect(sliceHeading(note, 'B')).toBe('## B\nb text\n### C\nc text');
    expect(sliceHeading(note, 'c')).toBe('### C\nc text');
    expect(sliceHeading(note, 'D')).toBe('## D\nd text\n```\n# not this\n```');
  });

  it('says so when the heading is not there', () => {
    expect(sliceHeading(note, 'not this')).toBeNull();
  });
});

describe('sliceBlock', () => {
  it('finds the block holding an id', () => {
    expect(sliceBlock('one\n\ntwo\nlines ^x1\n\nthree', 'x1')).toBe('two\nlines ^x1');
    expect(sliceBlock('one', 'x1')).toBeNull();
  });

  it('keeps raw HTML as its own block up to the blank line', () => {
    const { blocks } = parseNote('<div align="center">\n  <b>hi</b>\n</div>\n\nafter **text**');
    expect(blocks[0]).toEqual({
      type: 'html',
      raw: '<div align="center">\n  <b>hi</b>\n</div>',
      line: 0,
    });
    expect(blocks[1]?.type).toBe('paragraph');
  });

  it('runs a script or comment past blank lines to its end', () => {
    const { blocks } = parseNote(
      '<script>\n\nlet a;\n</script>\ntext\n\n<!-- one\n\ntwo -->\nmore',
    );
    expect(blocks.map((block) => block.type)).toEqual(['html', 'paragraph', 'html', 'paragraph']);
  });

  it('ends a paragraph at a block tag but not at a span', () => {
    expect(parseNote('text\n<div>x</div>').blocks.map((block) => block.type)).toEqual([
      'paragraph',
      'html',
    ]);
    expect(parseNote('text\n<span>x</span>').blocks.map((block) => block.type)).toEqual([
      'paragraph',
    ]);
  });

  it('finds raw HTML inside quotes and list items', () => {
    const { blocks } = parseNote('> <div>x</div>');
    expect(blocks[0]).toMatchObject({ type: 'quote', blocks: [{ type: 'html' }] });
  });

  it('leaves fenced HTML as code', () => {
    expect(parseNote('```\n<div>x</div>\n```').blocks[0]?.type).toBe('code');
  });
});
