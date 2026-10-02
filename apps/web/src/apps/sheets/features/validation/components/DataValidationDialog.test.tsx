import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { parseSqref } from '../../../shared/model/rangeList';
import { createValidation, type DataValidation } from '../../../shared/model/validation';

import { DataValidationDialog } from './DataValidationDialog';
import { ValidationAlertDialog } from './ValidationAlertDialog';

afterEach(cleanup);

function open(rule = createValidation(parseSqref('B2:B9')), canApplyToAll = false) {
  const onOk = vi.fn();
  const onCancel = vi.fn();
  render(
    <DataValidationDialog
      rule={rule}
      canApplyToAll={canApplyToAll}
      onOk={onOk}
      onCancel={onCancel}
    />,
  );
  return { onOk, onCancel };
}

const change = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const saved = (onOk: ReturnType<typeof vi.fn>) => onOk.mock.calls[0]?.[0] as DataValidation;

describe('DataValidationDialog', () => {
  it('makes a whole number rule with its messages', () => {
    const { onOk } = open();
    expect(screen.queryByLabelText('Data:')).toBeNull();
    change('Allow:', 'whole');
    change('Data:', 'greaterThan');
    expect(screen.queryByLabelText('Maximum:')).toBeNull();
    change('Minimum:', '10');
    fireEvent.click(screen.getByRole('tab', { name: 'Input Message' }));
    change('Title:', 'Quantity');
    change('Input message:', 'More than ten');
    fireEvent.click(screen.getByRole('tab', { name: 'Error Alert' }));
    change('Style:', 'warning');
    change('Error message:', 'Too few');
    click('OK');
    expect(saved(onOk)).toMatchObject({
      type: 'whole',
      operator: 'greaterThan',
      formula1: '10',
      promptTitle: 'Quantity',
      prompt: 'More than ten',
      errorStyle: 'warning',
      error: 'Too few',
    });
    expect(onOk.mock.calls[0]?.[1]).toBe(false);
  });

  it('shows a list rule’s source and drop-down check', () => {
    const { onOk } = open({
      ...createValidation(parseSqref('B2')),
      type: 'list',
      formula1: '"Yes,No"',
    });
    expect(screen.getByLabelText('Source:')).toHaveProperty('value', 'Yes,No');
    fireEvent.click(screen.getByLabelText('In-cell dropdown'));
    change('Source:', '=$D$1:$D$3');
    click('OK');
    expect(saved(onOk)).toMatchObject({ formula1: '$D$1:$D$3', inCellDropdown: false });
  });

  it('says what’s wrong with the boxes and stays open', () => {
    const { onOk } = open();
    change('Allow:', 'date');
    change('Start date:', '1/1/2024');
    click('OK');
    expect(screen.getByRole('alert').textContent).toBe(
      'You must enter a value in the End date box.',
    );
    fireEvent.click(
      within(screen.getByRole('dialog', { name: 'Microsoft Excel' })).getByRole('button', {
        name: 'OK',
      }),
    );
    expect(screen.queryByRole('alert')).toBeNull();
    change('End date:', '12/31/2024');
    click('OK');
    expect(saved(onOk)).toMatchObject({ formula1: '45292', formula2: '45657' });
  });

  it('clears all settings and applies to the cells sharing them', () => {
    const { onOk } = open(
      { ...createValidation(parseSqref('B2')), type: 'decimal', formula1: '1', formula2: '2' },
      true,
    );
    click('Clear All');
    expect(screen.getByLabelText('Allow:')).toHaveProperty('value', 'any');
    fireEvent.click(screen.getByLabelText(/Apply these changes/));
    click('OK');
    expect(saved(onOk)).toMatchObject({ type: 'any', formula1: '' });
    expect(onOk.mock.calls[0]?.[1]).toBe(true);
  });
});

describe('ValidationAlertDialog', () => {
  it('asks Continue? with Yes, No and Cancel for a warning', () => {
    const onButton = vi.fn();
    render(
      <ValidationAlertDialog
        alert={{
          style: 'warning',
          title: 'Check',
          message: 'Too few',
          question: 'Continue?',
          buttons: ['yes', 'no', 'cancel'],
        }}
        onButton={onButton}
      />,
    );
    expect(screen.getByRole('img', { name: 'Warning' })).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toBe('Too fewContinue?');
    click('No');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onButton.mock.calls).toEqual([['no'], ['cancel']]);
  });
});
