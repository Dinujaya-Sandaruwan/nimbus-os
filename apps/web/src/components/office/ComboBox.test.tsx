import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ComboBox } from './ComboBox';

afterEach(cleanup);

describe('ComboBox', () => {
  it('takes text from a plain input event, as autofill and scripts send', () => {
    const onCommit = vi.fn();
    render(
      <ComboBox
        label="Font Size"
        value="11"
        width={50}
        sections={() => [{ options: [{ value: '12', text: '12' }] }]}
        onPick={vi.fn()}
        onCommit={onCommit}
        onDone={vi.fn()}
        complete={() => '12'}
      />,
    );
    const box = screen.getByRole<HTMLInputElement>('combobox', { name: 'Font Size' });
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: '1' } });
    expect(box.value).toBe('1');
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(onCommit).toHaveBeenCalledWith('1');
  });
});
