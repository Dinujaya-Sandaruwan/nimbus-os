import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { PivotCache } from '../../../shared/model/pivot';
import { salesCache } from '../testData';
import { GroupingDialog } from './GroupingDialog';

afterEach(cleanup);

const settle = (check: () => void) => waitFor(check, { timeout: 5000 });

const dates: PivotCache = {
  ...salesCache(),
  fields: [{ name: 'Day', numFmt: 'm/d/yyyy' }],
  records: [[45292], [45400], [45500]],
};

describe('GroupingDialog', () => {
  it('groups numbers into ranges from a start it is given', async () => {
    const onOk = vi.fn(() => undefined);
    render(<GroupingDialog cache={salesCache()} field={3} onOk={onOk} onCancel={vi.fn()} />);
    expect(screen.getByLabelText('Starting at')).toHaveProperty('value', '5');
    expect(screen.getByLabelText('Ending at')).toHaveProperty('value', '40');
    fireEvent.change(screen.getByLabelText('Starting at'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('By'), { target: { value: '25' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await settle(() => {
      expect(onOk).toHaveBeenCalledWith({
        type: 'number',
        start: 0,
        end: 40,
        interval: 25,
        autoStart: false,
        autoEnd: true,
      });
    });
  });

  it('groups dates by the units ticked', async () => {
    const onOk = vi.fn(() => undefined);
    render(<GroupingDialog cache={dates} field={0} onOk={onOk} onCancel={vi.fn()} />);
    expect(screen.getByLabelText('Starting at')).toHaveProperty('value', '1/1/2024');
    fireEvent.click(screen.getByLabelText('Years'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    await settle(() => {
      expect(onOk).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'date', start: 45292, units: ['months', 'years'] }),
      );
    });
  });

  it('turns down an end before the start', () => {
    const onOk = vi.fn();
    render(<GroupingDialog cache={salesCache()} field={3} onOk={onOk} onCancel={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Ending at'), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.getByRole('alert').textContent).toContain('greater than');
    expect(onOk).not.toHaveBeenCalled();
  });
});
