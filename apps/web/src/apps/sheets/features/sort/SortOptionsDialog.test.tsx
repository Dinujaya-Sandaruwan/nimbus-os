import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SortOptionsDialog } from './SortOptionsDialog';

afterEach(cleanup);

describe('SortOptionsDialog', () => {
  it('sets case sensitivity and orientation', () => {
    const onOk = vi.fn();
    render(
      <SortOptionsDialog
        initial={{ caseSensitive: false, byColumns: false }}
        onOk={onOk}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByLabelText<HTMLInputElement>('Sort top to bottom').checked).toBe(true);
    fireEvent.click(screen.getByLabelText('Case sensitive'));
    fireEvent.click(screen.getByLabelText('Sort left to right'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOk).toHaveBeenCalledWith({ caseSensitive: true, byColumns: true });
  });
});
