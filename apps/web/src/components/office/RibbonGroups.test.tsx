import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RibbonGroups } from './RibbonGroups';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const sized = (clientWidth: number, scrollWidth: number) => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(clientWidth);
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(scrollWidth);
};

describe('RibbonGroups', () => {
  it('shows no arrows when the groups fit', () => {
    sized(800, 800);
    render(<RibbonGroups>groups</RibbonGroups>);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('offers the side that is cut off, and pages towards it', () => {
    sized(800, 1400);
    const scrollBy = vi.fn();
    Element.prototype.scrollBy = scrollBy;
    const { container } = render(<RibbonGroups>groups</RibbonGroups>);
    expect(screen.queryByRole('button', { name: 'Show earlier ribbon groups' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show more ribbon groups' }));
    expect(scrollBy).toHaveBeenCalledWith({ left: 560, behavior: 'smooth' });

    const row = container.firstElementChild?.firstElementChild as HTMLElement;
    row.scrollLeft = 600;
    fireEvent.scroll(row);
    expect(screen.getByRole('button', { name: 'Show earlier ribbon groups' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show more ribbon groups' })).toBeNull();
  });

  it('turns the wheel into sideways movement only when there is somewhere to go', () => {
    sized(800, 1400);
    const { container } = render(<RibbonGroups>groups</RibbonGroups>);
    const row = container.firstElementChild?.firstElementChild as HTMLElement;
    fireEvent.wheel(row, { deltaY: 120 });
    expect(row.scrollLeft).toBe(120);
  });
});
