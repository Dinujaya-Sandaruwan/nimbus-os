import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SORT_WARNING_MESSAGE, SortWarningDialog } from './SortWarningDialog';

afterEach(cleanup);

describe('SortWarningDialog', () => {
  it('expands the selection unless told to continue with it', () => {
    const onSort = vi.fn();
    render(<SortWarningDialog onSort={onSort} onCancel={vi.fn()} />);
    expect(screen.getByText(SORT_WARNING_MESSAGE)).toBeTruthy();
    const sort = screen.getByRole('button', { name: 'Sort…' });
    fireEvent.click(sort);
    expect(onSort).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByLabelText('Continue with the current selection'));
    fireEvent.click(sort);
    expect(onSort).toHaveBeenLastCalledWith(false);
  });

  it('ignores a second click while the sort runs', () => {
    const onSort = vi.fn(() => new Promise(vi.fn()));
    render(<SortWarningDialog onSort={onSort} onCancel={vi.fn()} />);
    const sort = screen.getByRole('button', { name: 'Sort…' });
    fireEvent.click(sort);
    fireEvent.click(sort);
    expect(onSort).toHaveBeenCalledTimes(1);
    expect(sort.getAttribute('aria-busy')).toBe('true');
  });
});
