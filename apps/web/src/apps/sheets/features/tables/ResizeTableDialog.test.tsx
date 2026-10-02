import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ResizeTableDialog } from './ResizeTableDialog';

afterEach(cleanup);

describe('ResizeTableDialog', () => {
  it('hands back the new range, with the rule in a note', () => {
    const onOk = vi.fn(() => undefined);
    const onClose = vi.fn();
    render(
      <ResizeTableDialog
        range={{ top: 0, left: 0, bottom: 4, right: 1 }}
        onOk={onOk}
        onClose={onClose}
      />,
    );
    const box = screen.getByLabelText<HTMLInputElement>(
      'Select the new data range for your table:',
    );
    expect(box.value).toBe('=$A$1:$B$5');
    expect(screen.getByText(/headers must remain in the same row/)).toBeTruthy();
    fireEvent.change(box, { target: { value: '=Sheet1!$A$1:$C$9' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOk).toHaveBeenCalledWith({ top: 0, left: 0, bottom: 8, right: 2 });
    expect(onClose).toHaveBeenCalled();
  });
});
