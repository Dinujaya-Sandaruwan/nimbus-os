import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FilterButton } from './FilterButton';

afterEach(cleanup);

describe('FilterButton', () => {
  it('says how its column is filtered and opens the drop-down', () => {
    const onOpen = vi.fn();
    render(
      <FilterButton
        state={{
          filtered: true,
          sort: 'ascending',
          tooltip: 'Name: Equals "Ann"\nSorted Ascending',
        }}
        open={false}
        onOpen={onOpen}
      />,
    );
    const button = screen.getByRole('button', { name: /Equals "Ann"/ });
    expect(button.dataset.filtered).toBe('true');
    expect(button.dataset.sort).toBe('ascending');
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledWith(button);
  });

  it('shows a plain arrow when the column shows all', () => {
    render(
      <FilterButton
        state={{ filtered: false, tooltip: 'Name: (Showing All)' }}
        open
        onOpen={vi.fn()}
      />,
    );
    const button = screen.getByRole('button', { name: 'Name: (Showing All)' });
    expect(button.dataset.active).toBeUndefined();
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });
});
