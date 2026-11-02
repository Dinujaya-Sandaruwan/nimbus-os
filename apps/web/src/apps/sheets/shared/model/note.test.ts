import { describe, expect, it } from 'vitest';

import { noteAt, notesInOrder, withoutNotes, type Note } from './note';

const note = (row: number, col: number): Note => ({ row, col, author: 'Ada', text: '' });

describe('notes', () => {
  it('finds the note on a cell', () => {
    const notes = [note(1, 2), note(3, 0)];
    expect(noteAt(notes, 3, 0)).toBe(notes[1]);
    expect(noteAt(notes, 2, 1)).toBeUndefined();
    expect(noteAt(undefined, 0, 0)).toBeUndefined();
  });

  it('takes notes off ranges, keeping the same list when none is there', () => {
    const notes = [note(1, 2), note(3, 0)];
    expect(withoutNotes(notes, [{ top: 0, left: 0, bottom: 2, right: 2 }])).toEqual([note(3, 0)]);
    expect(withoutNotes(notes, [{ top: 5, left: 0, bottom: 9, right: 9 }])).toBe(notes);
  });

  it('orders notes across each row, then down', () => {
    expect(notesInOrder([note(4, 0), note(1, 5), note(1, 2)])).toEqual([
      note(1, 2),
      note(1, 5),
      note(4, 0),
    ]);
  });
});
