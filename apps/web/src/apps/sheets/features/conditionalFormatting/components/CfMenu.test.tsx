import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { CfMenu } from './CfMenu';

beforeAll(() => {
  // jsdom has no ResizeObserver; the popover only uses it to stay placed.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
});
afterEach(cleanup);

function setup() {
  const anchor = document.createElement('button');
  document.body.append(anchor);
  const onPick = vi.fn();
  const onClose = vi.fn();
  const onPreview = vi.fn();
  render(<CfMenu anchor={anchor} onClose={onClose} onPick={onPick} onPreview={onPreview} />);
  return { onPick, onClose, onPreview };
}

describe('CfMenu', () => {
  it('opens Highlight Cells Rules and picks a quick dialog', () => {
    const { onPick, onClose } = setup();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Highlight Cells Rules' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Between...' }));
    expect(onClose).toHaveBeenCalled();
    expect(onPick).toHaveBeenCalledWith({ kind: 'quick', quick: 'between' });
  });

  it('previews gallery choices under the pointer and applies the clicked one', () => {
    const { onPick, onPreview } = setup();
    fireEvent.mouseEnter(screen.getByRole('menuitem', { name: 'Icon Sets' }).parentElement!);
    const stars = screen.getByRole('menuitem', { name: '3 Stars' });
    fireEvent.mouseEnter(stars);
    expect(onPreview).toHaveBeenLastCalledWith({ kind: 'iconSet', set: '3Stars' });
    fireEvent.click(stars);
    expect(onPreview).toHaveBeenLastCalledWith(undefined);
    expect(onPick).toHaveBeenCalledWith({ kind: 'iconSet', set: '3Stars' });
  });

  it('offers the gradient and solid data bars and both Clear Rules scopes', () => {
    const { onPick } = setup();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Data Bars' }));
    expect(screen.getAllByRole('menuitem', { name: /Fill .* Data Bar$/ })).toHaveLength(12);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Clear Rules' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Clear Rules from Entire Sheet' }));
    expect(onPick).toHaveBeenCalledWith({ kind: 'clear', scope: 'sheet' });
  });
});
