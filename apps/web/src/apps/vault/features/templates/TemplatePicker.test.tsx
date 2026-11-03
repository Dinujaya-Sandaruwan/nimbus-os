import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TemplatePicker } from './TemplatePicker';

const FILES = ['Templates/Meeting.md', 'Templates/Work/Review.md', 'Templates/pic.png', 'Other.md'];

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

function show(files = FILES) {
  const onChoose = vi.fn();
  render(<TemplatePicker files={files} folder="Templates" onChoose={onChoose} onClose={vi.fn()} />);
  return onChoose;
}

describe('TemplatePicker', () => {
  it('lists the notes in the templates folder and no others', () => {
    show();
    expect(screen.getAllByRole('option').map((row) => row.textContent)).toEqual([
      'Meeting',
      'ReviewWork',
    ]);
  });

  it('narrows as you type, and Enter takes the best', () => {
    const onChoose = show();
    const input = screen.getByLabelText('Template name');
    fireEvent.change(input, { target: { value: 'rev' } });
    expect(screen.getAllByRole('option')).toHaveLength(1);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onChoose).toHaveBeenCalledWith('Templates/Work/Review.md');
  });

  it('says where it looked when there are none', () => {
    show(['Other.md']);
    expect(screen.getByText('No notes in “Templates” to use as templates')).toBeInTheDocument();
  });
});
