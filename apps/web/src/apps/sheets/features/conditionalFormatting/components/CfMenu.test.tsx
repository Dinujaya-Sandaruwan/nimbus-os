import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { placeSubmenu } from '../logic/placeSubmenu';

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

  it('opens submenus outside the scrolling popover, and closes them over a plain row', () => {
    setup();
    fireEvent.mouseEnter(screen.getByRole('menuitem', { name: 'Data Bars' }).parentElement!);
    const panel = screen.getByRole('menu', { name: 'Data Bars' });
    expect(panel.style.left).not.toBe('');
    fireEvent.mouseEnter(
      screen.getByRole('menuitem', { name: 'New Rule...' }).parentElement!.parentElement!,
    );
    expect(screen.queryByRole('menu', { name: 'Data Bars' })).toBeNull();
  });

  it('places a submenu on the side and at the height that fit the screen', () => {
    const screenSize = { width: 1000, height: 600 };
    const size = { width: 200, height: 300 };
    expect(placeSubmenu({ left: 100, right: 300, top: 100 }, size, screenSize)).toEqual({
      x: 300,
      y: 96,
    });
    expect(placeSubmenu({ left: 700, right: 900, top: 100 }, size, screenSize)).toEqual({
      x: 500,
      y: 96,
    });
    expect(placeSubmenu({ left: 100, right: 300, top: 500 }, size, screenSize)).toEqual({
      x: 300,
      y: 294,
    });
  });
});
