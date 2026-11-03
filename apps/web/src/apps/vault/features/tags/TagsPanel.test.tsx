import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';

import { tagTree } from '../../shared/links';

import type { TagSort } from './model';
import { TagsPanel } from './TagsPanel';

afterEach(cleanup);

const TREE = tagTree(
  new Map([
    ['work', new Set(['a.md', 'b.md', 'c.md'])],
    ['work/deep', new Set(['a.md', 'b.md'])],
    ['home', new Set(['c.md'])],
  ]),
);

function Panel({
  tree = TREE,
  reading = false,
  onSearch = vi.fn(),
  initiallyOpen = [],
}: {
  tree?: typeof TREE;
  reading?: boolean;
  onSearch?: (tag: string) => void;
  initiallyOpen?: string[];
}) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set(initiallyOpen));
  const [sort, setSort] = useState<TagSort>('name-asc');
  return (
    <TagsPanel
      tree={tree}
      reading={reading}
      onSearch={onSearch}
      open={open}
      onOpenChange={setOpen}
      sort={sort}
      onSort={setSort}
    />
  );
}

const shownNames = () =>
  screen
    .getAllByRole('treeitem')
    .map((item) => item.querySelector('[title]')?.getAttribute('title'));

describe('TagsPanel', () => {
  it('lists tags with their counts, and searches on a click', () => {
    const onSearch = vi.fn();
    render(<Panel onSearch={onSearch} />);
    fireEvent.click(screen.getByRole('button', { name: 'work3' }));
    expect(onSearch).toHaveBeenCalledWith('work');
  });

  it('opens a tag to show those below it', () => {
    const onSearch = vi.fn();
    render(<Panel onSearch={onSearch} />);
    expect(screen.queryByRole('button', { name: 'deep2' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Expand work' }));
    fireEvent.click(screen.getByRole('button', { name: 'deep2' }));
    expect(onSearch).toHaveBeenCalledWith('work/deep');
  });

  it('remembers what is open through its owner, not by itself', () => {
    const { unmount } = render(<Panel initiallyOpen={['work']} />);
    expect(screen.getByRole('button', { name: 'deep2' })).toBeInTheDocument();
    unmount();
    const onOpenChange = vi.fn();
    render(
      <TagsPanel
        tree={TREE}
        reading={false}
        onSearch={vi.fn()}
        open={new Set()}
        onOpenChange={onOpenChange}
        sort="name-asc"
        onSort={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Expand work' }));
    expect(onOpenChange).toHaveBeenCalledWith(new Set(['work']));
  });

  it('opens and closes everything at once', () => {
    render(<Panel />);
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }));
    expect(screen.getByRole('button', { name: 'deep2' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(screen.queryByRole('button', { name: 'deep2' })).toBeNull();
  });

  it('sorts by how often a tag is used, from the sort menu', () => {
    render(<Panel />);
    expect(shownNames()).toEqual(['#home', '#work']);
    fireEvent.click(screen.getByRole('button', { name: 'Sort order' }));
    const frequency = useContextMenu
      .getState()
      .menu?.entries.find((entry) => 'label' in entry && entry.label.startsWith('Frequency (High'));
    act(() => {
      if (frequency && 'onSelect' in frequency) frequency.onSelect?.();
    });
    expect(shownNames()).toEqual(['#work', '#home']);
  });

  it('only says there are none once it has read everything', () => {
    const { rerender } = render(<Panel tree={[]} reading />);
    expect(screen.queryByText(/No tags/)).toBeNull();
    expect(screen.getByText(/more may appear/)).toBeInTheDocument();
    rerender(<Panel tree={[]} />);
    expect(screen.getByText(/No tags/)).toBeInTheDocument();
  });
});
