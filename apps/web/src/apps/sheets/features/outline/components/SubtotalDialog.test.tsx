import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SubtotalDialog } from './SubtotalDialog';

afterEach(cleanup);

const columns = [
  { col: 0, label: 'Region' },
  { col: 1, label: 'Rep' },
  { col: 2, label: 'Sales' },
];

function open() {
  const onOk = vi.fn();
  const onRemoveAll = vi.fn();
  render(
    <SubtotalDialog columns={columns} onOk={onOk} onRemoveAll={onRemoveAll} onCancel={vi.fn()} />,
  );
  return { onOk, onRemoveAll };
}

describe('SubtotalDialog', () => {
  it('starts as Excel does and hands back the choice', async () => {
    const { onOk } = open();
    const list = within(screen.getByRole('group', { name: 'Add subtotal to:' }));
    expect(list.getByLabelText<HTMLInputElement>('Sales').checked).toBe(true);
    expect(list.getByLabelText<HTMLInputElement>('Rep').checked).toBe(false);
    fireEvent.change(screen.getByLabelText('Use function:'), { target: { value: 'average' } });
    fireEvent.change(screen.getByLabelText('At each change in:'), { target: { value: '1' } });
    fireEvent.click(screen.getByLabelText('Summary below data'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await waitFor(() =>
      expect(onOk).toHaveBeenCalledWith({
        groupBy: 1,
        fn: 'average',
        columns: [2],
        replace: true,
        pageBreaks: false,
        summaryBelow: false,
      }),
    );
  });

  it('greys OK with nothing to add up to, and removes all', async () => {
    const { onOk, onRemoveAll } = open();
    fireEvent.click(screen.getByLabelText('Sales'));
    expect(screen.getByRole('button', { name: 'OK' }).hasAttribute('disabled')).toBe(true);
    fireEvent.click(screen.getByLabelText('Region'));
    fireEvent.click(screen.getByLabelText('Sales'));
    fireEvent.click(screen.getByRole('button', { name: 'Remove All' }));
    await waitFor(() => expect(onRemoveAll).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await waitFor(() => expect(onOk.mock.calls[0]?.[0]).toMatchObject({ columns: [0, 2] }));
  });
});
