import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { salesCache, salesTable, sumOf } from '../testData';
import { ValueFieldSettingsDialog } from './ValueFieldSettingsDialog';

afterEach(cleanup);

Element.prototype.scrollIntoView = vi.fn();

const settle = (check: () => void) => waitFor(check, { timeout: 5000 });

describe('ValueFieldSettingsDialog', () => {
  it('summarizes by another function, renaming an automatic name', async () => {
    const onOk = vi.fn();
    render(
      <ValueFieldSettingsDialog
        cache={salesCache()}
        table={salesTable({ rows: [0], data: [sumOf(3, 'Sum of Sales')] })}
        index={0}
        onOk={onOk}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByText('Source Name: Sales')).toBeTruthy();
    fireEvent.click(screen.getByRole('option', { name: 'Average' }));
    expect(screen.getByLabelText('Custom Name:')).toHaveProperty('value', 'Average of Sales');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await settle(() => {
      expect(onOk).toHaveBeenCalledWith({
        name: 'Average of Sales',
        fn: 'average',
        showAs: 'normal',
        baseField: undefined,
        baseItem: undefined,
        numFmt: undefined,
      });
    });
  });

  it('shows values as a difference from a base item, in a number format', async () => {
    const onOk = vi.fn();
    const onNumberFormat = vi.fn(() => Promise.resolve('0.0'));
    render(
      <ValueFieldSettingsDialog
        cache={salesCache()}
        table={salesTable({ rows: [0], data: [sumOf(3, 'Total')] })}
        index={0}
        onOk={onOk}
        onCancel={vi.fn()}
        onNumberFormat={onNumberFormat}
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Show Values As' }));
    expect(screen.getByLabelText('Base item:')).toHaveProperty('disabled', true);
    fireEvent.change(screen.getByLabelText('Show values as'), { target: { value: 'difference' } });
    fireEvent.change(screen.getByLabelText('Base item:'), { target: { value: 'iseast' } });
    fireEvent.click(screen.getByRole('button', { name: 'Number Format' }));
    await settle(() => {
      expect(onNumberFormat).toHaveBeenCalledWith(undefined);
    });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await settle(() => {
      expect(onOk).toHaveBeenCalledWith({
        name: 'Total',
        fn: 'sum',
        showAs: 'difference',
        baseField: 0,
        baseItem: { type: 'item', value: 'East' },
        numFmt: '0.0',
      });
    });
  });
});
