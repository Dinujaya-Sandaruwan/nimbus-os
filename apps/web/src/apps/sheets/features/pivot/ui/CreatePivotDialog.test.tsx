import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CreatePivotDialog } from './CreatePivotDialog';

afterEach(cleanup);

describe('CreatePivotDialog', () => {
  it('creates from the range on a new sheet', async () => {
    const onCreate = vi.fn(() => undefined);
    render(
      <CreatePivotDialog
        source="Sheet1!$A$1:$C$5"
        sheet="Sheet1"
        tables={[]}
        onCreate={onCreate}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await waitFor(() => {
      expect(onCreate).toHaveBeenCalledWith({
        source: { type: 'range', sheet: 'Sheet1', range: { top: 0, left: 0, bottom: 4, right: 2 } },
        place: undefined,
      });
    });
  });

  it('places the table on an existing sheet, and shows what goes wrong', async () => {
    const onCreate = vi.fn(() => 'The PivotTable field name is not valid.');
    render(
      <CreatePivotDialog
        source="Sales"
        sheet="Sheet1"
        tables={['Sales']}
        onCreate={onCreate}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByLabelText('Existing Worksheet'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.getByRole('alert').textContent).toContain('destination');
    fireEvent.change(screen.getByLabelText('Location:'), { target: { value: 'Sheet2!F3' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toBe('The PivotTable field name is not valid.');
    });
    expect(onCreate).toHaveBeenCalledWith({
      source: { type: 'table', name: 'Sales' },
      place: { sheet: 'Sheet2', row: 2, col: 5 },
    });
  });

  it('turns down a source that is not a reference', () => {
    const onCreate = vi.fn();
    render(
      <CreatePivotDialog
        source="?"
        sheet="Sheet1"
        tables={[]}
        onCreate={onCreate}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.getByRole('alert').textContent).toBe('Reference isn’t valid.');
    expect(onCreate).not.toHaveBeenCalled();
  });
});
