import { describe, expect, it } from 'vitest';

import { isNoteLink, isNoteTarget, noteParagraphs } from './footnote';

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
});
