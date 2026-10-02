import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createPivotField } from '../../../shared/model/pivot';
import { salesCache, salesTable } from '../testData';
import { FieldSettingsDialog } from './FieldSettingsDialog';

afterEach(cleanup);

const settle = (check: () => void) => waitFor(check, { timeout: 5000 });

describe('FieldSettingsDialog', () => {
  it('names the field and picks custom subtotals', async () => {
    const onOk = vi.fn();
    render(
      <FieldSettingsDialog
        cache={salesCache()}
        table={salesTable({ rows: [0] })}
        field={0}
        onOk={onOk}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText('Custom Name:'), { target: { value: 'Area' } });
    expect(screen.getByLabelText('Max')).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByLabelText('Custom'));
    fireEvent.click(screen.getByLabelText('Max'));
    fireEvent.click(screen.getByLabelText('Sum'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await settle(() => {
      expect(onOk).toHaveBeenCalledWith({
        ...createPivotField(),
        name: 'Area',
        subtotals: ['sum', 'max'],
      });
    });
  });

  it('lays the field out in tabular form with repeated labels', async () => {
    const onOk = vi.fn();
    render(
      <FieldSettingsDialog
        cache={salesCache()}
        table={salesTable({ rows: [0] })}
        field={0}
        onOk={onOk}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Layout & Print' }));
    fireEvent.click(screen.getByLabelText('Show item labels in tabular form'));
    expect(screen.getByLabelText('Display subtotals at the top of each group')).toHaveProperty(
      'disabled',
      true,
    );
    fireEvent.click(screen.getByLabelText('Repeat item labels'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await settle(() => {
      expect(onOk).toHaveBeenCalledWith(
        expect.objectContaining({ layout: 'tabular', repeatLabels: true, name: undefined }),
      );
    });
  });
});
