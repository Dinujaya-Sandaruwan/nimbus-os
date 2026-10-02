import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { OFFICE_THEME } from '@/components/office/theme';

import { createIconSet, type CfRule } from '../../../../shared/model/conditionalFormat';
import { parseSqref } from '../../../../shared/model/rangeList';

import { RuleDialog } from './RuleDialog';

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

const ranges = parseSqref('B2:B9');

function open(props: Partial<Parameters<typeof RuleDialog>[0]> = {}) {
  const onOk = vi.fn();
  render(
    <RuleDialog ranges={ranges} theme={OFFICE_THEME} onOk={onOk} onCancel={vi.fn()} {...props} />,
  );
  return onOk;
}

const ok = () => fireEvent.click(screen.getByRole('button', { name: 'OK' }));

describe('RuleDialog', () => {
  it('starts a new rule as a 2-color scale, and makes a 3-color one', () => {
    const onOk = open();
    expect(screen.getByRole('dialog', { name: 'New Formatting Rule' })).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Format Style:'), { target: { value: 'scale3' } });
    expect(screen.getByLabelText('Midpoint Type:')).toHaveProperty('value', 'percentile');
    fireEvent.change(screen.getByLabelText('Midpoint Value:'), { target: { value: '40' } });
    ok();
    const rule = onOk.mock.calls[0]?.[0] as Extract<CfRule, { type: 'colorScale' }>;
    expect(rule.ranges).toEqual(ranges);
    expect(rule.colorScale.stops.map((stop) => stop.cfvo)).toEqual([
      { type: 'min' },
      { type: 'percentile', value: '40' },
      { type: 'max' },
    ]);
  });

  it('keeps OK off until a numbered minimum has a value', () => {
    const onOk = open();
    fireEvent.change(screen.getByLabelText('Minimum Type:'), { target: { value: 'num' } });
    fireEvent.change(screen.getByLabelText('Minimum Value:'), { target: { value: ' ' } });
    expect(screen.getByRole('button', { name: 'OK' })).toHaveProperty('disabled', true);
    expect(screen.getByRole('status').textContent).toBe('Enter a value for each point.');
    fireEvent.change(screen.getByLabelText('Minimum Value:'), { target: { value: '5' } });
    ok();
    expect(onOk).toHaveBeenCalledOnce();
  });

  it('edits a data bar, including its negative values and axis', () => {
    const onOk = open();
    fireEvent.change(screen.getByLabelText('Format Style:'), { target: { value: 'dataBar' } });
    fireEvent.click(screen.getByLabelText('Show Bar Only'));
    fireEvent.change(screen.getByLabelText('Fill'), { target: { value: 'solid' } });
    fireEvent.change(screen.getByLabelText('Bar Direction:'), { target: { value: 'rightToLeft' } });
    fireEvent.click(screen.getByRole('button', { name: 'Negative Value and Axis...' }));
    const axis = screen.getByRole('dialog', { name: 'Negative Value and Axis Settings' });
    fireEvent.click(within(axis).getByLabelText('Cell midpoint'));
    fireEvent.click(within(axis).getByRole('button', { name: 'OK' }));
    ok();
    expect(onOk).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'dataBar',
        dataBar: expect.objectContaining({
          showValue: false,
          gradient: false,
          direction: 'rightToLeft',
          axisPosition: 'middle',
        }) as unknown,
      }),
    );
  });

  it('lists icons highest first and picks one icon by hand', () => {
    const rule: CfRule = {
      type: 'iconSet',
      ranges,
      stopIfTrue: false,
      iconSet: createIconSet('3Arrows'),
    };
    const onOk = open({ rule });
    expect(screen.getByRole('dialog', { name: 'Edit Formatting Rule' })).toBeTruthy();
    expect(screen.getByLabelText('Icon 1 Value:')).toHaveProperty('value', '67');
    expect(screen.getByLabelText('Icon 2 Value:')).toHaveProperty('value', '33');
    fireEvent.change(screen.getByLabelText('Icon 1 Value:'), { target: { value: '80' } });
    fireEvent.change(screen.getByLabelText('Icon 3:'), { target: { value: 'none' } });
    expect(screen.getByLabelText('Icon Style:')).toHaveProperty('value', 'custom');
    ok();
    const saved = onOk.mock.calls[0]?.[0] as Extract<CfRule, { type: 'iconSet' }>;
    expect(saved.iconSet.thresholds[2]).toEqual({ type: 'percent', value: '80', gte: true });
    expect(saved.iconSet.icons).toEqual([
      null,
      { set: '3Arrows', index: 1 },
      { set: '3Arrows', index: 2 },
    ]);
  });

  it('makes a Cell Value rule with a format from Format...', () => {
    const onOk = open({ startKind: 'contains' });
    fireEvent.change(screen.getByLabelText('Comparison:'), { target: { value: 'greaterThan' } });
    fireEvent.change(screen.getByLabelText('Value:'), { target: { value: '1.' } });
    expect(screen.getByLabelText('Value:')).toHaveProperty('value', '1.');
    fireEvent.change(screen.getByLabelText('Value:'), { target: { value: '1.5' } });
    expect(screen.getByRole('img', { name: 'Preview' }).textContent).toBe('No Format Set');
    fireEvent.click(screen.getByRole('button', { name: 'Format...' }));
    const format = screen.getByRole('dialog', { name: 'Format Cells' });
    fireEvent.click(within(format).getByRole('tab', { name: 'Font' }));
    fireEvent.click(within(format).getByRole('option', { name: 'Bold' }));
    fireEvent.click(within(format).getByRole('button', { name: 'OK' }));
    ok();
    expect(onOk).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'cellIs',
        operator: 'greaterThan',
        formula1: '1.5',
        formula2: undefined,
        format: expect.objectContaining({ bold: true }) as unknown,
      }),
    );
  });

  it('switches rule types from the list and by keyboard', () => {
    const onOk = open();
    fireEvent.click(
      screen.getByRole('option', { name: 'Use a formula to determine which cells to format' }),
    );
    fireEvent.change(screen.getByLabelText('Format values where this formula is true:'), {
      target: { value: '=MOD(ROW(),2)=0' },
    });
    ok();
    expect(onOk).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'expression', formula: 'MOD(ROW(),2)=0' }),
    );
    fireEvent.keyDown(screen.getByRole('listbox'), { key: 'ArrowUp' });
    expect(
      within(screen.getByRole('listbox')).getByRole('option', { selected: true }).textContent,
    ).toBe('Format only unique or duplicate values');
    fireEvent.change(screen.getByLabelText('Format all:'), { target: { value: 'unique' } });
    ok();
    expect(onOk).toHaveBeenLastCalledWith(expect.objectContaining({ type: 'uniqueValues' }));
  });

  it('makes Top 10% and above-average rules', () => {
    const onOk = open({ startKind: 'topBottom' });
    fireEvent.change(screen.getByLabelText('Format values that rank in the:'), {
      target: { value: 'bottom' },
    });
    fireEvent.click(screen.getByLabelText('% of the selected range'));
    ok();
    expect(onOk).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'top10', bottom: true, percent: true, rank: 10 }),
    );
    fireEvent.click(screen.getByRole('option', { name: /above or below average/ }));
    fireEvent.change(screen.getByLabelText('Format values that are:'), {
      target: { value: 'sd2Below' },
    });
    ok();
    expect(onOk).toHaveBeenLastCalledWith(
      expect.objectContaining({ type: 'aboveAverage', below: true, equal: false, stdDev: 2 }),
    );
  });
});
