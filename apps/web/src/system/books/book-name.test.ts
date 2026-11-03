import { describe, expect, it } from 'vitest';

import { bookFromName } from './book-name';

describe('bookFromName', () => {
  it('reads the title and author a packed book is named with', () => {
    expect(bookFromName('Quiet Rivers - Ana Field.epub')).toEqual({
      title: 'Quiet Rivers',
      author: 'Ana Field',
    });
  });

  it('splits at the last separator, since titles can hold one', () => {
    expect(bookFromName('Atlas - Part One - Ana Field.pdf')).toEqual({
      title: 'Atlas - Part One',
      author: 'Ana Field',
    });
  });

  it('keeps a name with no author whole', () => {
    expect(bookFromName('field_notes.pdf')).toEqual({ title: 'field notes' });
    expect(bookFromName('Atlas - 2.epub')).toEqual({ title: 'Atlas - 2' });
    expect(bookFromName('Notes - one two three four five six.epub').author).toBeUndefined();
  });
});
