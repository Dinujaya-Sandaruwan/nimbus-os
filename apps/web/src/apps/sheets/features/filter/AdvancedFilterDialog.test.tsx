import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { parseA1 } from '../../shared/model/address';

import { REFERENCE_MESSAGE } from './advancedFilter';
import { AdvancedFilterDialog } from './AdvancedFilterDialog';

afterEach(cleanup);

const parseRange = (text: string) => parseA1(text);

describe('AdvancedFilterDialog', () => {
  it('filters the list in place by a criteria range', () => {
    const onOk = vi.fn();
    render(
      <AdvancedFilterDialog
        initial={{ list: 'A1:C9' }}
        parseRange={parseRange}
        onOk={onOk}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByLabelText<HTMLInputElement>('Copy to:').disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Criteria range:'), { target: { value: 'E1:E2' } });
    fireEvent.click(screen.getByLabelText('Unique records only'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOk).toHaveBeenCalledWith({
      list: parseRange('A1:C9'),
      criteria: parseRange('E1:E2'),
      unique: true,
    });
  });

  it('copies to another location, refusing a box with no reference', () => {
    const onOk = vi.fn();
    render(
      <AdvancedFilterDialog
        initial={{ list: 'A1:C9', copy: true }}
        parseRange={parseRange}
        onOk={onOk}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.getByRole('alert').textContent).toBe(REFERENCE_MESSAGE);
    expect(onOk).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Copy to:'), { target: { value: 'G1' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOk).toHaveBeenCalledWith(
      expect.objectContaining({ copyTo: parseRange('G1'), unique: false }),
    );
  });
});
