import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Top10Dialog } from './Top10Dialog';
import { top10Message } from './top10Limits';

afterEach(cleanup);

describe('Top10Dialog', () => {
  it('shows the top 10 items unless told otherwise', () => {
    const onOk = vi.fn();
    render(<Top10Dialog onOk={onOk} onCancel={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOk).toHaveBeenLastCalledWith({ kind: 'top10', top: true, percent: false, value: 10 });
    fireEvent.change(screen.getByLabelText('Top or bottom'), { target: { value: 'bottom' } });
    fireEvent.change(screen.getByLabelText('Count'), { target: { value: '25' } });
    fireEvent.change(screen.getByLabelText('Items or percent'), { target: { value: 'percent' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOk).toHaveBeenLastCalledWith({ kind: 'top10', top: false, percent: true, value: 25 });
  });

  it('opens on the column filter and refuses a count out of range', () => {
    const onOk = vi.fn();
    render(
      <Top10Dialog
        initial={{ kind: 'top10', top: true, percent: true, value: 50 }}
        onOk={onOk}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByLabelText<HTMLInputElement>('Count').value).toBe('50');
    fireEvent.change(screen.getByLabelText('Count'), { target: { value: '150' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.getByRole('alert').textContent).toBe(top10Message(100));
    fireEvent.change(screen.getByLabelText('Items or percent'), { target: { value: 'items' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOk).toHaveBeenCalledWith({ kind: 'top10', top: true, percent: false, value: 150 });
  });
});
