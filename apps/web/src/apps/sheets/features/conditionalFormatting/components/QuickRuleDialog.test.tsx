import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { OFFICE_THEME } from '@/components/office/theme';

import { parseSqref } from '../../../shared/model/rangeList';

import { QuickRuleDialog } from './QuickRuleDialog';

afterEach(cleanup);

describe('QuickRuleDialog', () => {
  it('previews and applies a Greater Than rule with the first preset', () => {
    const onApply = vi.fn();
    const onPreview = vi.fn();
    render(
      <QuickRuleDialog
        kind="greaterThan"
        ranges={parseSqref('A1:A5')}
        theme={OFFICE_THEME}
        initial={{ a: '3' }}
        onPreview={onPreview}
        onApply={onApply}
        onCancel={vi.fn()}
      />,
    );
    expect(onPreview).toHaveBeenLastCalledWith(expect.objectContaining({ formula1: '3' }));
    fireEvent.change(screen.getByLabelText('Value'), { target: { value: '7' } });
    fireEvent.change(screen.getByLabelText('with'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(onApply).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'cellIs',
        operator: 'greaterThan',
        formula1: '7',
        format: { fontColor: '#9C0006' },
      }),
    );
  });

  it('opens Format Cells for Custom Format, and clears the preview on Cancel', () => {
    const onPreview = vi.fn();
    const onCancel = vi.fn();
    render(
      <QuickRuleDialog
        kind="duplicateValues"
        ranges={[]}
        theme={OFFICE_THEME}
        onPreview={onPreview}
        onApply={vi.fn()}
        onCancel={onCancel}
      />,
    );
    fireEvent.change(screen.getByLabelText('with'), { target: { value: 'custom' } });
    expect(screen.getByRole('dialog', { name: 'Format Cells' })).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Cancel' })[1]!);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onPreview).toHaveBeenLastCalledWith(undefined);
    expect(onCancel).toHaveBeenCalled();
  });
});
