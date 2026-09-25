import { describe, expect, it } from 'vitest';

import { parseInline, parseMarkdown, safeHref, toggleCheckbox } from './parse';

describe('parseInline', () => {
  it('reads emphasis, code, strikes and links', () => {
    expect(parseInline('a **bold** and _em_ `x<y` ~~no~~ [site](https://a.example)')).toEqual([
      { type: 'text', text: 'a ' },
      { type: 'strong', children: [{ type: 'text', text: 'bold' }] },
      { type: 'text', text: ' and ' },
      { type: 'em', children: [{ type: 'text', text: 'em' }] },
      { type: 'text', text: ' ' },
      { type: 'code', text: 'x<y' },
      { type: 'text', text: ' ' },
      { type: 'strike', children: [{ type: 'text', text: 'no' }] },
      { type: 'text', text: ' ' },
      { type: 'link', href: 'https://a.example', children: [{ type: 'text', text: 'site' }] },
    ]);
  });

  it('links bare URLs without trailing punctuation', () => {
    expect(parseInline('see https://nimbus.example/docs.')).toEqual([
      { type: 'text', text: 'see ' },
      {
        type: 'link',
        href: 'https://nimbus.example/docs',
        children: [{ type: 'text', text: 'https://nimbus.example/docs' }],
      },
      { type: 'text', text: '.' },
    ]);
  });

  it('refuses script links', () => {
    expect(safeHref('javascript:alert(1)')).toBeNull();
    expect(parseInline('[x](javascript:alert(1))')[0]).toEqual({
      type: 'text',
      text: '[x](javascript:alert(1)',
    });
  });
});

describe('parseMarkdown', () => {
  it('reads block structure', () => {
    const blocks = parseMarkdown(
      '# Title\n\nSome text\ncontinues.\n\n- [ ] todo\n- [x] done\n\n1. one\n2. two\n\n> quoted\n\n---\n\n```js\nlet a = 1;\n```',
    );
    expect(blocks.map((b) => b.type)).toEqual([
      'heading',
      'paragraph',
      'list',
      'list',
      'quote',
      'rule',
      'code',
    ]);
    expect(blocks[1]).toEqual({
      type: 'paragraph',
      children: [{ type: 'text', text: 'Some text continues.' }],
    });
    const todo = blocks[2];
    expect(todo?.type === 'list' && todo.items.map((i) => [i.checked, i.line])).toEqual([
      [false, 5],
      [true, 6],
    ]);
    const ordered = blocks[3];
    expect(ordered?.type === 'list' && ordered.ordered).toBe(true);
    expect(blocks[6]).toEqual({ type: 'code', language: 'js', text: 'let a = 1;' });
  });
});

describe('toggleCheckbox', () => {
  it('flips the box on one line', () => {
    expect(toggleCheckbox('- [ ] a\n- [x] b', 0)).toBe('- [x] a\n- [x] b');
    expect(toggleCheckbox('- [ ] a\n- [x] b', 1)).toBe('- [ ] a\n- [ ] b');
  });
});
