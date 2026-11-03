import { describe, expect, it } from 'vitest';

import { movedPath, Resolver } from '../../shared/resolve';

import { rewriteLinks, type Move } from './rewriteLinks';

function world(files: string[], from: string, to: string) {
  const move: Move = { from, to };
  return {
    move,
    before: new Resolver(files),
    after: new Resolver(files.map((rel) => movedPath(rel, from, to))),
  };
}

const FILES = ['Old.md', 'Other.md', 'Area/Deep/Inner.md', 'Area/Beside.md', 'pics/a.png'];
const renamed = world(FILES, 'Old.md', 'New Name.md');
const rewrite = (text: string, rel = 'Other.md', w = renamed) => rewriteLinks(text, rel, w);

describe('rewriteLinks', () => {
  it('renames a bare wikilink and an embed', () => {
    expect(rewrite('See [[Old]] and ![[Old]].')).toBe('See [[New Name]] and ![[New Name]].');
  });

  it('keeps the heading, block and alias as written', () => {
    expect(rewrite('[[Old#Some Heading]]')).toBe('[[New Name#Some Heading]]');
    expect(rewrite('[[Old#^abc123]]')).toBe('[[New Name#^abc123]]');
    expect(rewrite('[[Old|what I call it]]')).toBe('[[New Name|what I call it]]');
    expect(rewrite('[[Old#H|shown]]')).toBe('[[New Name#H|shown]]');
    expect(rewrite('| [[Old\\|cell]] |')).toBe('| [[New Name\\|cell]] |');
  });

  it('keeps an ".md" where the link had one', () => {
    expect(rewrite('[[Old.md]]')).toBe('[[New Name.md]]');
  });

  it('matches names without regard to case, as links do', () => {
    expect(rewrite('[[old]]')).toBe('[[New Name]]');
  });

  it('encodes a markdown link, keeps its fragment, title and angle brackets', () => {
    expect(rewrite('[t](Old.md)')).toBe('[t](New%20Name.md)');
    expect(rewrite('[t](Old.md#Top "title")')).toBe('[t](New%20Name.md#Top "title")');
    expect(rewrite('[t](<Old.md>)')).toBe('[t](<New Name.md>)');
  });

  it('decodes a markdown link to find what it means', () => {
    const w = world(['My Old.md', 'Other.md'], 'My Old.md', 'Fresh.md');
    expect(rewrite('[t](My%20Old.md)', 'Other.md', w)).toBe('[t](Fresh.md)');
  });

  it('escapes what would break a markdown link', () => {
    const w = world(FILES, 'Old.md', 'a (b) #c.md');
    expect(rewrite('[t](Old.md)', 'Other.md', w)).toBe('[t](a%20%28b%29%20%23c.md)');
  });

  it('leaves code, other notes, web links and missing notes alone', () => {
    for (const text of [
      '`[[Old]]`',
      '`` `[[Old]] ``',
      '[[Other]]',
      '[[Missing]]',
      '[[#Local heading]]',
      '[w](https://example.com/Old.md)',
      '[x](#Old)',
      '\\[[Old]]x',
    ]) {
      expect(rewrite(text)).toBe(text);
    }
  });

  it('leaves fenced code alone, and picks up again after it', () => {
    const fenced = '```md\n[[Old]]\n```\n[[Old]]\n~~~\n[[Old]]\n```\n~~~~\n[[Old]]';
    expect(rewrite(fenced)).toBe(
      '```md\n[[Old]]\n```\n[[New Name]]\n~~~\n[[Old]]\n```\n~~~~\n[[New Name]]',
    );
  });

  it('leaves code fenced inside a callout alone', () => {
    expect(rewrite('> ```\n> [[Old]]\n> ```\n> [[Old]]')).toBe(
      '> ```\n> [[Old]]\n> ```\n> [[New Name]]',
    );
  });

  it('updates a property holding a link', () => {
    expect(rewrite('---\nup: "[[Old]]"\n---\nBody')).toBe('---\nup: "[[New Name]]"\n---\nBody');
  });

  it('survives a stray backtick or bracket on the line', () => {
    expect(rewrite('a ` b [[Old]]')).toBe('a ` b [[New Name]]');
    expect(rewrite('[[not closed [[Old]]')).toBe('[[not closed [[Old]]');
    expect(rewrite('] (x) [[Old]]')).toBe('] (x) [[New Name]]');
  });

  it('copes with several links on a line and a folder name with a backtick', () => {
    expect(rewrite('[[Old]] x [[Other]] y [[Old|z]]')).toBe(
      '[[New Name]] x [[Other]] y [[New Name|z]]',
    );
    const w = world(['`Zone/Old.md', 'Other.md'], '`Zone/Old.md', '`Zone/Fresh.md');
    expect(rewrite('[[`Zone/Old]] end', 'Other.md', w)).toBe('[[`Zone/Fresh]] end');
  });

  it('returns the very same text when nothing changed', () => {
    const text = 'Plain\n\n[[Other]]\n';
    expect(rewrite(text)).toBe(text);
  });
});

describe('rewriteLinks after a move between folders', () => {
  const moved = world(FILES, 'Old.md', 'Area/Deep/Old.md');

  it('leaves a bare name alone while it still finds the note', () => {
    expect(rewrite('[[Old]]', 'Other.md', moved)).toBe('[[Old]]');
  });

  it('rewrites a path to the new path', () => {
    const inner = world(FILES, 'Area/Deep/Inner.md', 'Inner.md');
    expect(rewrite('[[Area/Deep/Inner#H]]', 'Other.md', inner)).toBe('[[Inner#H]]');
  });

  it('keeps a relative link relative', () => {
    const inner = world(FILES, 'Area/Deep/Inner.md', 'pics/Inner.md');
    expect(rewrite('[[./Deep/Inner]]', 'Area/Beside.md', inner)).toBe('[[../pics/Inner]]');
    expect(
      rewrite('[[../Other]]', 'Area/Beside.md', world(FILES, 'Other.md', 'Area/Other.md')),
    ).toBe('[[./Other]]');
  });

  it('fixes relative links in the note that moved', () => {
    const w = world(FILES, 'Area/Beside.md', 'pics/deep/Beside.md');
    expect(rewrite('[[../Other]] [i](../pics/a.png)', 'Area/Beside.md', w)).toBe(
      '[[../../Other]] [i](../a.png)',
    );
  });

  it('uses the full path when the bare name would now find a different note', () => {
    const w = world(['Same.md', 'Deep/Sub/Same.md', 'Other.md'], 'Same.md', 'Mid/One/Two/Same.md');
    expect(rewrite('[[Same]]', 'Other.md', w)).toBe('[[Mid/One/Two/Same]]');
  });

  it('pins a link down when another note moves in beside it and would take its name', () => {
    const w = world(['A/Same.md', 'B/x.md', 'C/Same.md'], 'C/Same.md', 'B/Same.md');
    expect(rewrite('[[Same]]', 'B/x.md', w)).toBe('[[A/Same]]');
  });

  it('leaves a bare name that means the moved note once it arrives beside it', () => {
    const w = world(['A/Same.md', 'B/x.md'], 'A/Same.md', 'B/Same.md');
    expect(rewrite('[[Same]]', 'B/x.md', w)).toBe('[[Same]]');
  });

  it('rewrites every link into a folder that was renamed, and attachments too', () => {
    const w = world(FILES, 'Area', 'Zone');
    expect(rewrite('[[Area/Deep/Inner]] [[Inner]] [[Beside]]', 'Other.md', w)).toBe(
      '[[Zone/Deep/Inner]] [[Inner]] [[Beside]]',
    );
    const pics = world(FILES, 'pics', 'media');
    expect(rewrite('![[pics/a.png|200]] ![x](pics/a.png)', 'Other.md', pics)).toBe(
      '![[media/a.png|200]] ![x](media/a.png)',
    );
  });
});
