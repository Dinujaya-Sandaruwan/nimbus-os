import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Breadcrumb } from './Breadcrumb';

afterEach(cleanup);

describe('Breadcrumb', () => {
  it('reveals each folder at its own depth', () => {
    const onRevealFolder = vi.fn();
    render(<Breadcrumb rel="Work/Plans/Idea.md" onRevealFolder={onRevealFolder} />);
    fireEvent.click(screen.getByRole('button', { name: 'Work' }));
    expect(onRevealFolder).toHaveBeenLastCalledWith('Work');
    fireEvent.click(screen.getByRole('button', { name: 'Plans' }));
    expect(onRevealFolder).toHaveBeenLastCalledWith('Work/Plans');
  });

  it('leaves the sorting backticks off a folder but still finds it by its real name', () => {
    const onRevealFolder = vi.fn();
    render(<Breadcrumb rel="`Work/Idea.md" onRevealFolder={onRevealFolder} />);
    fireEvent.click(screen.getByRole('button', { name: 'Work' }));
    expect(onRevealFolder).toHaveBeenLastCalledWith('`Work');
  });

  it('shows the name of a note at the root with no folders', () => {
    render(<Breadcrumb rel="Idea.md" onRevealFolder={vi.fn()} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('Idea')).toHaveAttribute('aria-current', 'page');
  });
});
