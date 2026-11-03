import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { tagTree } from '../../shared/links';

import { TagsPanel } from './TagsPanel';

afterEach(cleanup);

const TREE = tagTree(
  new Map([
    ['work', new Set(['a.md', 'b.md', 'c.md'])],
    ['work/deep', new Set(['a.md', 'b.md'])],
    ['home', new Set(['c.md'])],
  ]),
);

describe('TagsPanel', () => {
  it('lists tags with their counts, and searches on a click', () => {
    const onSearch = vi.fn();
    render(<TagsPanel tree={TREE} reading={false} onSearch={onSearch} />);
    fireEvent.click(screen.getByRole('button', { name: 'work3' }));
    expect(onSearch).toHaveBeenCalledWith('work');
  });

  it('opens a tag to show those below it', () => {
    const onSearch = vi.fn();
    render(<TagsPanel tree={TREE} reading={false} onSearch={onSearch} />);
    expect(screen.queryByRole('button', { name: 'deep2' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Expand work' }));
    fireEvent.click(screen.getByRole('button', { name: 'deep2' }));
    expect(onSearch).toHaveBeenCalledWith('work/deep');
  });

  it('only says there are none once it has read everything', () => {
    const { rerender } = render(<TagsPanel tree={[]} reading onSearch={vi.fn()} />);
    expect(screen.queryByText(/No tags/)).toBeNull();
    expect(screen.getByText(/more may appear/)).toBeInTheDocument();
    rerender(<TagsPanel tree={[]} reading={false} onSearch={vi.fn()} />);
    expect(screen.getByText(/No tags/)).toBeInTheDocument();
  });
});
