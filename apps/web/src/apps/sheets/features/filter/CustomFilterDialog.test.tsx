import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { CustomFilter } from '../../shared/model/filter';

import { CustomFilterDialog } from './CustomFilterDialog';

afterEach(cleanup);

function nth<T>(items: T[], n: number): T {
  const item = items[n - 1];
  if (!item) throw new Error(`No field ${String(n)}`);
  return item;
}

const comparison = (n: number) => nth(screen.getAllByLabelText<HTMLSelectElement>('Comparison'), n);
const value = (n: number) => nth(screen.getAllByLabelText<HTMLInputElement>('Value'), n);

describe('CustomFilterDialog', () => {
  it('opens on a preset and joins two conditions with Or', () => {
    const onOk = vi.fn<(filter: CustomFilter | undefined) => unknown>();
    render(
      <CustomFilterDialog
        column="Name"
        kind="text"
        values={['Ann', 'Bob']}
        preset="beginsWith"
        onOk={onOk}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByText('Name')).toBeTruthy();
    expect(comparison(1).value).toBe('beginsWith');
    fireEvent.change(value(1), { target: { value: 'A' } });
    fireEvent.click(screen.getByLabelText('Or'));
    fireEvent.change(comparison(2), {
      target: { value: 'notContains' },
    });
    fireEvent.change(value(2), { target: { value: 'z' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOk).toHaveBeenCalledWith({
      kind: 'custom',
      and: false,
      conditions: [
        { operator: 'equal', value: 'A*' },
        { operator: 'notEqual', value: '*z*' },
      ],
    });
  });

  it('words date comparisons as before and after and shows a kept filter', () => {
    render(
      <CustomFilterDialog
        column="Due"
        kind="date"
        values={[]}
        initial={{
          kind: 'custom',
          and: true,
          conditions: [
            { operator: 'greaterThanOrEqual', value: '1/1/2026' },
            { operator: 'lessThan', value: '2/1/2026' },
          ],
        }}
        onOk={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    const first = comparison(1);
    expect(first.selectedOptions[0]?.textContent).toBe('is after or equal to');
    expect(value(2).value).toBe('2/1/2026');
    expect(screen.getByLabelText<HTMLInputElement>('And').checked).toBe(true);
  });

  it('clears the column when no comparison is chosen, once while it applies', () => {
    const onOk = vi.fn(() => new Promise(vi.fn()));
    render(
      <CustomFilterDialog
        column="N"
        kind="number"
        values={[]}
        initial={{ kind: 'custom', and: true, conditions: [] }}
        onOk={onOk}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.change(comparison(1), { target: { value: '' } });
    const ok = screen.getByRole('button', { name: 'OK' });
    fireEvent.click(ok);
    fireEvent.click(ok);
    expect(onOk).toHaveBeenCalledTimes(1);
    expect(onOk).toHaveBeenCalledWith(undefined);
  });
});
