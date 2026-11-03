import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NoteEditor } from './NoteEditor';

afterEach(cleanup);

function Harness({ initial, onChange }: { initial: string; onChange: (text: string) => void }) {
  const [text, setText] = useState(initial);
  return (
    <NoteEditor
      text={text}
      notes={['Plan.md', 'Area/Plain Notes.md', 'Other.md']}
      onChange={(next) => {
        setText(next);
        onChange(next);
      }}
    />
  );
}

function setup(initial: string) {
  const onChange = vi.fn();
  render(<Harness initial={initial} onChange={onChange} />);
  const area = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Note text' });
  area.setSelectionRange(initial.length, initial.length);
  return { area, onChange };
}

const type = (area: HTMLTextAreaElement, value: string) => {
  fireEvent.change(area, { target: { value, selectionStart: value.length } });
  area.setSelectionRange(value.length, value.length);
};

describe('NoteEditor', () => {
  it('reports what is typed', () => {
    const { area, onChange } = setup('');
    type(area, 'hello');
    expect(onChange).toHaveBeenLastCalledWith('hello');
  });

  it('continues a list on Enter', () => {
    const { area, onChange } = setup('- item');
    expect(fireEvent.keyDown(area, { key: 'Enter' })).toBe(false);
    expect(onChange).toHaveBeenLastCalledWith('- item\n- ');
  });

  it('leaves Enter alone in plain text', () => {
    const { area, onChange } = setup('plain');
    expect(fireEvent.keyDown(area, { key: 'Enter' })).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps focus on Tab, indenting rather than moving away', () => {
    const { area, onChange } = setup('- item');
    expect(fireEvent.keyDown(area, { key: 'Tab' })).toBe(false);
    expect(onChange).toHaveBeenLastCalledWith('\t- item');
  });

  it('makes the selection bold', () => {
    const { area, onChange } = setup('a word');
    area.setSelectionRange(2, 6);
    fireEvent.keyDown(area, { key: 'b', metaKey: true });
    expect(onChange).toHaveBeenLastCalledWith('a **word**');
  });

  it('suggests notes after [[ and fills in the one picked', () => {
    const { area, onChange } = setup('see ');
    type(area, 'see [[Pl');
    fireEvent.click(area);
    expect(screen.getAllByRole('option')).toHaveLength(2);
    expect(screen.getAllByRole('option')[0]).toHaveTextContent('Plan');
    fireEvent.keyDown(area, { key: 'ArrowDown' });
    fireEvent.keyDown(area, { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith('see [[Plain Notes]]');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('puts suggestions away on Escape', () => {
    const { area } = setup('');
    type(area, '[[');
    fireEvent.click(area);
    expect(screen.getByRole('listbox')).toBeInTheDocument();
    fireEvent.keyDown(area, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});
