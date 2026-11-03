import { describe, expect, it } from 'vitest';

import { extractFacts } from './facts';

describe('extractFacts', () => {
  it('reads aliases and tags from frontmatter, in any of the ways they get written', () => {
    const facts = extractFacts(
      '---\naliases: [One, "Two"]\ntags:\n  - alpha\n  - "#beta/gamma"\n---\nbody #delta',
    );
    expect(facts.aliases).toEqual(['One', 'Two']);
    expect(facts.tags).toEqual(['alpha', 'beta/gamma', 'delta']);
    expect(extractFacts('---\ntags: a, b\n---').tags).toEqual(['a', 'b']);
    expect(extractFacts('---\nalias: Solo\n---').aliases).toEqual(['Solo']);
  });

  it('finds links everywhere text can hold them, with their lines', () => {
    const facts = extractFacts(
      [
        '---',
        'up: "[[Parent]]"',
        '---',
        '# Heading [[In Head]]',
        '',
        'para',
        'second [[Deep#Part|shown]] line',
        '',
        '- item [[In List]]',
        '  - nested ![[pic.png]]',
        '',
        '> quote [[In Quote]]',
        '',
        '| a |',
        '|---|',
        '| [[In Cell]] |',
        '',
        '[md](Plain%20Link.md)',
      ].join('\n'),
    );
    const found = facts.links.map((link) => [link.target, link.embed, link.line]);
    expect(found).toEqual([
      ['Parent', false, 0],
      ['In Head', false, 3],
      ['Deep', false, 6],
      ['In List', false, 8],
      ['pic.png', true, 9],
      ['In Quote', false, 11],
      ['In Cell', false, 15],
      ['Plain Link.md', false, 17],
    ]);
    expect(facts.links[2]).toMatchObject({ heading: 'Part', alias: 'shown' });
  });

  it('ignores what is inside code', () => {
    const facts = extractFacts('```\n[[no]] #no\n```\n\n`[[no]]` `#no` [[yes]] #yes');
    expect(facts.links.map((link) => link.target)).toEqual(['yes']);
    expect(facts.tags).toEqual(['yes']);
  });

  it('lists headings in order, with their levels', () => {
    expect(extractFacts('# A\n\n> ## In quote\n\nB\n-\n').headings).toEqual([
      { level: 1, text: 'A', line: 0 },
      { level: 2, text: 'In quote', line: 2 },
      { level: 2, text: 'B', line: 4 },
    ]);
  });
});
