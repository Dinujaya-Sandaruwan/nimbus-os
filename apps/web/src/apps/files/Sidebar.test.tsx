import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/system/fs', () => ({ prefetchFolders: vi.fn() }));
vi.mock('@/system/locks', () => ({}));

const { Sidebar } = await import('./Sidebar');

function setup(open: boolean) {
  const onClose = vi.fn();
  const onNavigate = vi.fn();
  const { container } = render(
    <Sidebar
      home="/home/ana"
      current="/home/ana"
      onDragStart={vi.fn()}
      onNavigate={onNavigate}
      onDrop={vi.fn()}
      canDrop={() => true}
      open={open}
      onClose={onClose}
    />,
  );
  return { onClose, onNavigate, scrim: container.firstElementChild as HTMLElement };
}

describe('the sidebar of a narrow window', () => {
  afterEach(cleanup);

  it('goes away once a place has been chosen', () => {
    const { onClose, onNavigate } = setup(true);
    fireEvent.click(screen.getByRole('button', { name: 'Documents' }));
    expect(onNavigate).toHaveBeenCalledWith('/home/ana/Documents');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('goes away when the files beside it are clicked', () => {
    const { onClose, scrim } = setup(true);
    fireEvent.click(scrim);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('says whether it has been asked for', () => {
    expect(setup(false).scrim.dataset.open).toBeUndefined();
    cleanup();
    expect(setup(true).scrim.dataset.open).toBeDefined();
  });
});
