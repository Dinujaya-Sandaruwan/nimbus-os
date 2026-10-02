import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { salesTable } from '../testData';
import { PivotOptionsDialog } from './PivotOptionsDialog';

afterEach(cleanup);

const settle = (check: () => void) => waitFor(check, { timeout: 5000 });

describe('PivotOptionsDialog', () => {
  it('renames the table and sets its options on every tab', async () => {
    const onOk = vi.fn(() => undefined);
    const table = salesTable();
    render(<PivotOptionsDialog table={table} onOk={onOk} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('PivotTable Name:'), { target: { value: 'Summary' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'For empty cells show:' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'For empty cells show:' }), {
      target: { value: '0' },
    });
    fireEvent.click(screen.getByRole('tab', { name: 'Totals & Filters' }));
    fireEvent.click(screen.getByLabelText('Show grand totals for rows'));
    fireEvent.click(screen.getByRole('tab', { name: 'Display' }));
    fireEvent.click(screen.getByLabelText('Show expand/collapse buttons'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await settle(() => {
      expect(onOk).toHaveBeenCalledWith({
        name: 'Summary',
        options: { ...table.options, emptyText: '0', showDrill: false },
        rowGrandTotals: false,
        colGrandTotals: true,
      });
    });
  });

  it('shows the error the change is turned down with', async () => {
    render(
      <PivotOptionsDialog
        table={salesTable()}
        onOk={() => 'A PivotTable with that name already exists.'}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await settle(() => {
      expect(screen.getByRole('alert').textContent).toContain('already exists');
    });
  });
});
