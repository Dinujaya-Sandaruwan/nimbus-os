import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { OFFICE_THEME } from '@/components/office/theme';

import { createDataBar, type CfRule } from '../../../shared/model/conditionalFormat';
import { parseSqref } from '../../../shared/model/rangeList';

import { RulesManager } from './RulesManager';

beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
});
afterEach(cleanup);

const rules: CfRule[] = [
  { type: 'expression', formula: 'A1>1', ranges: parseSqref('A1:A5'), stopIfTrue: false },
  {
    type: 'dataBar',
    dataBar: createDataBar('#638EC6'),
    ranges: parseSqref('C1:C5'),
    stopIfTrue: false,
  },
  {
    type: 'duplicateValues',
    ranges: parseSqref('A3:B4'),
    stopIfTrue: false,
    format: { bold: true },
  },
];

function open(selection = parseSqref('A4')) {
  const onApply = vi.fn();
  const onClose = vi.fn();
  render(
    <RulesManager
      rules={rules}
      selection={selection}
      theme={OFFICE_THEME}
      onApply={onApply}
      onClose={onClose}
    />,
  );
  return { onApply, onClose };
}

const rows = () =>
  within(screen.getByRole('grid', { name: 'Rules' }))
    .getAllByRole('row')
    .slice(1);
const ruleText = (row: HTMLElement | undefined) => row?.querySelector('td')?.textContent;
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('RulesManager', () => {
  it('lists the selection’s rules, or the whole sheet’s', () => {
    open();
    expect(rows().map(ruleText)).toEqual(['Formula: =A1>1', 'Duplicate Values']);
    fireEvent.change(screen.getByLabelText('Show formatting rules for:'), {
      target: { value: 'sheet' },
    });
    expect(rows()).toHaveLength(3);
    expect(screen.getByLabelText('Stop If True Data Bar')).toHaveProperty('disabled', true);
    expect(screen.getByRole('img', { name: 'Data bar' })).toBeTruthy();
  });

  it('reorders, re-aims and stops rules, changing nothing before OK', () => {
    const { onApply, onClose } = open();
    fireEvent.click(screen.getByText('Duplicate Values'));
    click('Move Up');
    fireEvent.click(screen.getByLabelText('Stop If True Duplicate Values'));
    fireEvent.change(screen.getByLabelText('Applies to Formula: =A1>1'), {
      target: { value: '=$A$1:$A$9' },
    });
    expect(onApply).not.toHaveBeenCalled();
    click('OK');
    const saved = onApply.mock.calls[0]?.[0] as CfRule[];
    expect(saved.map((rule) => rule.type)).toEqual(['duplicateValues', 'dataBar', 'expression']);
    expect(saved[0]?.stopIfTrue).toBe(true);
    expect(saved[2]?.ranges).toEqual(parseSqref('A1:A9'));
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps the dialog open over an Applies to box that isn’t a reference', () => {
    const { onApply, onClose } = open();
    fireEvent.change(screen.getByLabelText('Applies to Formula: =A1>1'), {
      target: { value: '=$A$1:' },
    });
    click('OK');
    expect(screen.getByRole('alert').textContent).toMatch(/valid range/);
    expect(onApply).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('adds, edits, duplicates and deletes rules, applying without closing', () => {
    const { onApply, onClose } = open();
    click('New Rule...');
    const dialog = screen.getByRole('dialog', { name: 'New Formatting Rule' });
    fireEvent.click(within(dialog).getByRole('option', { name: /unique or duplicate/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
    expect(ruleText(rows()[0])).toBe('Duplicate Values');
    expect(screen.getAllByLabelText(/^Applies to/)[0]).toHaveProperty('value', '=$A$4');

    fireEvent.click(screen.getByText('Formula: =A1>1'));
    click('Edit Rule...');
    const edit = screen.getByRole('dialog', { name: 'Edit Formatting Rule' });
    fireEvent.change(within(edit).getByLabelText('Format values where this formula is true:'), {
      target: { value: '=A1>2' },
    });
    fireEvent.click(within(edit).getByRole('button', { name: 'OK' }));
    click('Duplicate Rule');
    expect(screen.getAllByText('Formula: =A1>2')).toHaveLength(2);
    click('Delete Rule');
    fireEvent.click(screen.getAllByText('Duplicate Values')[0]!);
    click('Delete Rule');
    click('Apply');
    expect((onApply.mock.calls[0]?.[0] as CfRule[]).map((rule) => rule.type)).toEqual([
      'expression',
      'dataBar',
      'duplicateValues',
    ]);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Close'));
    expect(onClose).toHaveBeenCalled();
  });
});
