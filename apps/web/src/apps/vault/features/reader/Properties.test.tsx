import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { parseFrontmatter } from '../../shared/markdown/frontmatter';
import { setProperty } from '../../shared/markdown/setProperty';

import { ReaderContext, type ReaderEnv } from './env';
import { Properties } from './Properties';
import { itemsOf, itemsToAdd, kindOf } from './propertyKind';

const search = vi.fn();
const env = {
  nav: { search },
  resolve: () => null,
  listed: true,
  stack: [],
} as unknown as ReaderEnv;

/** Properties writing back into the note they were read from, as the app has them do. */
function Note({ initial, onText }: { initial: string; onText: (text: string) => void }) {
  const [text, setText] = useState(initial);
  const frontmatter = parseFrontmatter(text.split('\n'));
  if (!frontmatter) return null;
  return (
    <ReaderContext.Provider value={env}>
      <Properties
        frontmatter={frontmatter}
        onChange={(index, value) => {
          const next = setProperty(text, index, value);
          setText(next);
          onText(next);
        }}
      />
    </ReaderContext.Provider>
  );
}

function show(yaml: string) {
  const onText = vi.fn();
  render(<Note initial={`---\n${yaml}\n---\nbody`} onText={onText} />);
  return {
    onText,
    written: () => (onText.mock.lastCall?.[0] as string | undefined) ?? null,
  };
}

const note = (yaml: string) => `---\n${yaml}\n---\nbody`;

afterEach(() => {
  cleanup();
  search.mockClear();
});

describe('changing properties', () => {
  it('writes a checkbox straight into the frontmatter', () => {
    const { written } = show('done: false');
    const box = screen.getByRole('checkbox', { name: 'done' });
    expect(box).toBeEnabled();
    fireEvent.click(box);
    expect(written()).toBe(note('done: true'));
    expect(screen.getByRole('checkbox', { name: 'done' })).toBeChecked();
  });

  it('turns a value into a focused box on clicking it, and writes it on Return', () => {
    const { written } = show('title: Old');
    fireEvent.click(screen.getByText('Old'));
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'title' });
    expect(box).toHaveFocus();
    expect(box.value).toBe('Old');
    fireEvent.change(box, { target: { value: 'New' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(written()).toBe(note('title: New'));
    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit title' })).toHaveFocus();
  });

  it('writes on leaving the box', () => {
    const { written, onText } = show('title: Old');
    fireEvent.click(screen.getByText('Old'));
    const box = screen.getByRole('textbox', { name: 'title' });
    fireEvent.change(box, { target: { value: 'New' } });
    fireEvent.blur(box);
    expect(written()).toBe(note('title: New'));
    expect(onText).toHaveBeenCalledTimes(1);
  });

  it('takes it back on Escape, without reaching the window', () => {
    const { onText } = show('title: Old');
    const outside = vi.fn();
    window.addEventListener('keydown', outside);
    fireEvent.click(screen.getByText('Old'));
    const box = screen.getByRole('textbox', { name: 'title' });
    fireEvent.change(box, { target: { value: 'New' } });
    fireEvent.keyDown(box, { key: 'Escape' });
    window.removeEventListener('keydown', outside);
    expect(onText).not.toHaveBeenCalled();
    expect(outside).not.toHaveBeenCalled();
    expect(screen.getByText('Old')).toBeInTheDocument();
  });

  it('writes nothing when nothing was changed', () => {
    const { onText } = show('title: Old');
    fireEvent.click(screen.getByText('Old'));
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'title' }), { key: 'Enter' });
    expect(onText).not.toHaveBeenCalled();
  });

  it('opens from the keyboard too', () => {
    show('title: Old');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Edit title' }), { key: 'Enter' });
    expect(screen.getByRole('textbox', { name: 'title' })).toHaveFocus();
  });

  it('clears a value when the box is emptied, and fills an empty one', () => {
    const { written } = show('a: x\nb:');
    fireEvent.click(screen.getByText('x'));
    const box = screen.getByRole('textbox', { name: 'a' });
    fireEvent.change(box, { target: { value: '  ' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(written()).toBe(note('a:\nb:'));
    fireEvent.click(screen.getByRole('button', { name: 'Edit b' }));
    const other = screen.getByRole('textbox', { name: 'b' });
    fireEvent.change(other, { target: { value: 'y' } });
    fireEvent.keyDown(other, { key: 'Enter' });
    expect(written()).toBe(note('a:\nb: y'));
  });

  it('uses a number box for a number and a date box for a date', () => {
    show('count: 3\nwhen: 2026-01-02');
    fireEvent.click(screen.getByText('3'));
    expect(screen.getByRole('spinbutton', { name: 'count' })).toHaveValue(3);
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'count' }), { key: 'Escape' });
    fireEvent.click(screen.getByText('2026-01-02'));
    expect(screen.getByLabelText('when')).toHaveAttribute('type', 'date');
  });

  it('adds to a list on Return, keeping the box ready for another', () => {
    const { written } = show('steps: [one, two]');
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Add to steps' });
    fireEvent.change(box, { target: { value: 'three' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(written()).toBe(note('steps: [one, two, three]'));
    expect(box).toBeInTheDocument();
    expect(box.value).toBe('');
  });

  it('removes from a list, by its button or Backspace in the empty box', () => {
    const { written } = show('steps:\n  - one\n  - two\n  - three');
    fireEvent.click(screen.getByRole('button', { name: 'Remove two from steps' }));
    expect(written()).toBe(note('steps:\n  - one\n  - three'));
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Add to steps' }), { key: 'Backspace' });
    expect(written()).toBe(note('steps:\n  - one'));
  });

  it('shows tags as tags that still search, and adds them without the #', () => {
    const { written } = show('tags: [a]');
    fireEvent.click(screen.getByRole('button', { name: '#a' }));
    expect(search).toHaveBeenCalledWith('tag:a');
    const box = screen.getByRole('textbox', { name: 'Add to tags' });
    fireEvent.change(box, { target: { value: '#b, a c' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(written()).toBe(note('tags: [a, b, c]'));
  });

  it('only shows what it could not write back', () => {
    show('map:\n  a: 1');
    expect(screen.getByText('a: 1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit map' })).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});

describe('what a property is', () => {
  it('goes by what it holds', () => {
    expect(kindOf({ key: 'a', value: 'true' })).toBe('checkbox');
    expect(kindOf({ key: 'a', value: 'False' })).toBe('checkbox');
    expect(kindOf({ key: 'a', value: '2026-11-04' })).toBe('date');
    expect(kindOf({ key: 'a', value: '2026-11-04T10:00' })).toBe('text');
    expect(kindOf({ key: 'a', value: '-1.5' })).toBe('number');
    expect(kindOf({ key: 'a', value: 'words' })).toBe('text');
    expect(kindOf({ key: 'a', value: null })).toBe('text');
    expect(kindOf({ key: 'a', value: ['b'] })).toBe('list');
    expect(kindOf({ key: 'tags', value: 'b' })).toBe('list');
    expect(kindOf({ key: 'aliases', value: null })).toBe('list');
    expect(kindOf({ key: 'a', value: 'x', complex: true })).toBe('fixed');
  });

  it('reads tags written with commas or spaces as separate items', () => {
    expect(itemsOf({ key: 'tags', value: 'a, b c' })).toEqual(['a', 'b', 'c']);
    expect(itemsOf({ key: 'other', value: 'a, b' })).toEqual(['a, b']);
    expect(itemsOf({ key: 'other', value: null })).toEqual([]);
  });

  it('adds what a list does not have yet', () => {
    expect(itemsToAdd('tags', '#A b', ['a'])).toEqual(['b']);
    expect(itemsToAdd('other', ' a, b ', ['a'])).toEqual(['a, b']);
    expect(itemsToAdd('other', '  ', [])).toEqual([]);
  });
});
