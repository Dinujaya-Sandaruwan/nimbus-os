import { afterEach, describe, expect, it } from 'vitest';

import { holdTyping, splitTyped } from './typingHold';

afterEach(() => {
  document.body.replaceChildren();
});

const heldField = () => document.querySelector<HTMLTextAreaElement>('[data-typing-hold]');

describe('holdTyping', () => {
  it('takes the keyboard from whatever had it, and hands over what was typed', () => {
    const shell = document.createElement('div');
    const note = document.createElement('textarea');
    shell.append(note);
    document.body.append(shell);
    note.focus();

    const hold = holdTyping(shell);
    const field = heldField();
    expect(document.activeElement).toBe(field);
    if (field) field.value = 'A name';
    expect(hold.take()).toBe('A name');
    expect(heldField()).toBeNull();
    expect(note.value).toBe('');
  });

  it('gives the keyboard back when nothing is coming', () => {
    const note = document.createElement('textarea');
    document.body.append(note);
    note.focus();
    holdTyping(null).drop();
    expect(document.activeElement).toBe(note);
    expect(heldField()).toBeNull();
  });
});

describe('splitTyped', () => {
  it('reads what was typed as a name, then the note', () => {
    expect(splitTyped('Half a na')).toEqual({ name: 'Half a na', body: null });
    expect(splitTyped('Name\nFirst line\nSecond')).toEqual({
      name: 'Name',
      body: 'First line\nSecond',
    });
    expect(splitTyped('\nNo name')).toEqual({ name: '', body: 'No name' });
    expect(splitTyped('Name\n')).toEqual({ name: 'Name', body: '' });
  });
});
