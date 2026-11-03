import { describe, expect, it } from 'vitest';

import { findNote, isNoteLink, isNoteTarget, noteParagraphs } from './footnote';

const parse = (html: string) =>
  new DOMParser().parseFromString(`<!doctype html><body>${html}</body>`, 'text/html');

describe('footnotes', () => {
  it('knows a declared note link', () => {
    const doc = parse('<a epub:type="noteref" data-nb-spine="1" data-nb-frag="n1">see</a>');
    expect(isNoteLink(doc.querySelector('a') as Element)).toBe(true);
  });

  it('takes a bare number or symbol with a fragment for a note', () => {
    const doc = parse(
      '<a data-nb-frag="n">12</a><a data-nb-frag="n">[3]</a><a data-nb-frag="n">*</a><a data-nb-frag="n">Chapter Two</a><a>4</a>',
    );
    expect([...doc.querySelectorAll('a')].map(isNoteLink)).toEqual([true, true, true, false, false]);
  });

  it('recognises a target by its type or an ancestor', () => {
    const doc = parse('<aside epub:type="footnote"><p id="n">Text</p></aside><p id="o">Other</p>');
    expect(isNoteTarget(doc.getElementById('n') as Element)).toBe(true);
    expect(isNoteTarget(doc.getElementById('o') as Element)).toBe(false);
  });

  it('reads the paragraphs of a note, even from an empty anchor', () => {
    const doc = parse(
      '<aside id="n"><p>First   part.</p><p>Second.</p></aside><p><a id="m"></a>Note after anchor.</p>',
    );
    expect(noteParagraphs(doc.getElementById('n') as Element)).toEqual(['First part.', 'Second.']);
    expect(noteParagraphs(doc.getElementById('m') as Element)).toEqual(['Note after anchor.']);
  });

  it('finds a note whose words a split file left in the next chapter', async () => {
    const link = parse('<a epub:type="noteref" data-nb-frag="n">*</a>').querySelector('a') as Element;
    const chapters = [
      parse('<aside id="m"><p>Another note</p></aside><aside id="n"> <div></div></aside>'),
      parse('<aside id="n"><p>The real words</p></aside>'),
    ];
    const read = (at: number) => {
      const chapter = chapters[at];
      return chapter ? Promise.resolve(chapter) : Promise.reject(new Error('No such chapter'));
    };
    await expect(findNote(link, 0, 'n', read, 2)).resolves.toEqual({ spine: 1, paragraphs: ['The real words'] });
    await expect(findNote(link, 0, 'm', read, 2)).resolves.toEqual({ spine: 0, paragraphs: ['Another note'] });
    await expect(findNote(link, 0, 'gone', read, 2)).resolves.toBeNull();
  });
});
