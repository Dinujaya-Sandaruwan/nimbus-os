import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MessageBox } from './MessageBox';
import { removeDuplicatesMessage } from './removeDuplicates';
import { REPLACE_PROMPT } from './textToColumns';

afterEach(cleanup);

describe('MessageBox', () => {
  it('tells, with OK alone', () => {
    const onOk = vi.fn();
    render(<MessageBox message={removeDuplicatesMessage(2, 3)} onOk={onOk} />);
    expect(screen.getByRole('dialog', { name: 'Microsoft Excel' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe(
      '2 duplicate values found and removed; 3 unique values remain.',
    );
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onOk).toHaveBeenCalledTimes(1);
  });

  it('asks, with OK and Cancel', () => {
    const onOk = vi.fn();
    const onCancel = vi.fn();
    render(<MessageBox message={REPLACE_PROMPT} onOk={onOk} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOk).toHaveBeenCalled();
  });
});
