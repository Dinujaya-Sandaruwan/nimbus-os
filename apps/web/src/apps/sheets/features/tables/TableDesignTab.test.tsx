import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TableDesignTab } from './TableDesignTab';
import { salesTable } from './testTable';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup() {
  const { table } = salesTable([
    ['Region', 'Amount'],
    ['North', 10],
  ]);
  const props = {
    table,
    onRename: vi.fn((name: string) =>
      name === 'Bad Name' ? 'The name that you entered is not valid.' : undefined,
    ),
    onResize: vi.fn(() => undefined),
    onConvertToRange: vi.fn(),
    onToggle: vi.fn(),
    onStyle: vi.fn(),
    onNewTableStyle: vi.fn(),
    onNewPivotTableStyle: vi.fn(),
  };
  render(<TableDesignTab {...props} />);
  return props;
}

const check = (name: string) => screen.getByRole('checkbox', { name });

describe('TableDesignTab', () => {
  it('shows the style options as the table has them and hands on changes', () => {
    const props = setup();
    expect(check('Header Row').getAttribute('aria-checked')).toBe('true');
    expect(check('Total Row').getAttribute('aria-checked')).toBe('false');
    expect(check('Banded Rows').getAttribute('aria-checked')).toBe('true');
    expect(check('Filter Button').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(check('Total Row'));
    expect(props.onToggle).toHaveBeenCalledWith('totalsRow', true);
    fireEvent.click(check('Filter Button'));
    expect(props.onToggle).toHaveBeenCalledWith('filterButton', false);
  });

  it('renames on Enter and explains a refused name', () => {
    const props = setup();
    const box = screen.getByLabelText<HTMLInputElement>('Table Name:');
    expect(box.value).toBe('Sales');
    fireEvent.change(box, { target: { value: 'Bad Name' } });
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(screen.getByRole('alert').textContent).toBe('The name that you entered is not valid.');
    expect(box.value).toBe('Sales');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    fireEvent.change(box, { target: { value: 'Revenue' } });
    fireEvent.blur(box);
    expect(props.onRename).toHaveBeenLastCalledWith('Revenue');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('opens Resize Table and asks before converting to a range', () => {
    const props = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Resize Table' }));
    expect(screen.getByLabelText<HTMLInputElement>(/new data range/).value).toBe('=$A$1:$B$2');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Convert to Range' }));
    expect(screen.getByText('Do you want to convert the table to a normal range?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(props.onConvertToRange).toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('applies a style from the gallery', async () => {
    // The gallery drops down in a Popover, which jsdom has no ResizeObserver for.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    const props = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Quick Styles' }));
    expect(screen.getByRole('button', { name: 'Medium 2' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Dark 3' }));
    expect(props.onStyle).toHaveBeenCalledWith('TableStyleDark3');
    await screen.findByRole('button', { name: 'Quick Styles' });
  });
});
