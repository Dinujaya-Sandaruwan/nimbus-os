import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useContextMenu } from '@/shell/menu/context-menu';
import type { MenuAction } from '@/shell/menu/types';

import { TreeToolbar } from './TreeToolbar';

afterEach(cleanup);

function setup(overrides: Partial<Parameters<typeof TreeToolbar>[0]> = {}) {
  const props = {
    sort: 'name-asc' as const,
    onSort: vi.fn(),
    anyOpen: true,
    onToggleAll: vi.fn(),
    canReveal: true,
    onReveal: vi.fn(),
    onNewNote: vi.fn(() => Promise.resolve()),
    onNewFolder: vi.fn(() => Promise.resolve()),
  };
  render(<TreeToolbar {...props} {...overrides} />);
  return props;
}

describe('TreeToolbar', () => {
  it('offers the sort orders, with the current one ticked', () => {
    const { onSort } = setup({ sort: 'modified-desc' });
    fireEvent.click(screen.getByRole('button', { name: 'Sort order' }));
    const entries = useContextMenu.getState().menu?.entries as MenuAction[];
    const ticked = entries.filter((entry) => entry.checked);
    expect(ticked.map((entry) => entry.label)).toEqual(['Modified Time (New to Old)']);
    entries.find((entry) => entry.label === 'File Name (Z to A)')?.onSelect?.();
    expect(onSort).toHaveBeenCalledWith('name-desc');
  });

  it('collapses when anything is open, and expands when nothing is', () => {
    setup({ anyOpen: false });
    expect(screen.getByRole('button', { name: 'Expand all' })).toBeInTheDocument();
    cleanup();
    const { onToggleAll } = setup({ anyOpen: true });
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }));
    expect(onToggleAll).toHaveBeenCalledOnce();
  });

  it('can only show the current note when there is one', () => {
    setup({ canReveal: false });
    expect(screen.getByRole('button', { name: 'Show the current note' })).toBeDisabled();
  });
});
