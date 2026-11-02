import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GroupDialog } from './GroupDialog';
import { OutlineSettingsDialog } from './OutlineSettingsDialog';

afterEach(cleanup);

describe('GroupDialog', () => {
  it('groups rows unless Columns is picked', () => {
    const onOk = vi.fn();
    render(<GroupDialog onOk={onOk} onCancel={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: 'Group' })).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Rows').checked).toBe(true);
    fireEvent.click(screen.getByLabelText('Columns'));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOk).toHaveBeenCalledWith('cols');
  });

  it('is titled Ungroup for ungrouping', () => {
    const onCancel = vi.fn();
    render(<GroupDialog ungroup onOk={vi.fn()} onCancel={onCancel} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('dialog', { name: 'Ungroup' })).toBeTruthy();
    expect(onCancel).toHaveBeenCalled();
  });
});

describe('OutlineSettingsDialog', () => {
  it('hands back the direction on OK and on Create', () => {
    const onOk = vi.fn();
    const onCreate = vi.fn();
    render(
      <OutlineSettingsDialog
        initial={{ summaryBelow: true, summaryRight: true }}
        onOk={onOk}
        onCreate={onCreate}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByLabelText('Summary rows below detail'));
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    expect(onCreate).toHaveBeenCalledWith({ summaryBelow: false, summaryRight: true });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onOk).toHaveBeenCalledWith({ summaryBelow: false, summaryRight: true });
  });
});
