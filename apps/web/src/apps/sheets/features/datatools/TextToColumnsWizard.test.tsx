import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { RangeRef } from '../../shared/model/address';

import { defaultTextToColumns, type TextToColumnsOptions } from './textToColumns';
import { TextToColumnsWizard } from './TextToColumnsWizard';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const RANGES: Record<string, RangeRef> = {
  $A$1: { top: 0, left: 0, bottom: 0, right: 0 },
  C1: { top: 0, left: 2, bottom: 0, right: 2 },
};

function setup(lines: string[], onFinish = vi.fn<(options: TextToColumnsOptions) => unknown>()) {
  render(
    <TextToColumnsWizard
      lines={lines}
      initial={defaultTextToColumns({ top: 0, left: 0, bottom: lines.length - 1, right: 0 })}
      parseRange={(text) => RANGES[text]}
      onFinish={onFinish}
      onCancel={vi.fn()}
    />,
  );
  return onFinish;
}

const button = (name: string) => screen.getByRole('button', { name });
const onStep = (step: number) =>
  screen.getByRole('dialog', {
    name: `Convert Text to Columns Wizard - Step ${String(step)} of 3`,
  });
const previewCells = () =>
  [...screen.getByRole('region', { name: 'Data preview' }).querySelectorAll('td')].map(
    (cell) => cell.textContent,
  );

function nth<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`No item ${String(index)}`);
  return item;
}

async function finish() {
  await act(async () => {
    fireEvent.click(button('Finish'));
    await Promise.resolve();
  });
}

describe('TextToColumnsWizard', () => {
  it('cuts Delimited text at the ticked delimiters in its preview', async () => {
    const onFinish = setup(['Ann,Lee,7', 'Bo,Chan,12']);
    expect(screen.getByText(/your data is Delimited/)).toBeTruthy();
    expect(button('< Back').hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('region', { name: 'Preview of selected data' }).textContent).toContain(
      ' 1 Ann,Lee,7',
    );
    fireEvent.click(button('Next >'));
    expect(onStep(2)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Tab'));
    fireEvent.click(screen.getByLabelText('Comma'));
    expect(previewCells()).toEqual(['Ann', 'Lee', '7', 'Bo', 'Chan', '12']);
    await finish();
    expect(onFinish.mock.calls[0]?.[0].delimiters).toMatchObject({ tab: false, comma: true });
  });

  it('sets column formats from the preview and hands back the destination', async () => {
    const onFinish = setup(['Ann\tLee\t7', 'Bo\tChan\t12']);
    fireEvent.click(button('Next >'));
    fireEvent.click(button('Next >'));
    expect(onStep(3)).toBeTruthy();
    const headings = [...document.querySelectorAll('th')];
    expect(headings.map((cell) => cell.textContent)).toEqual(['General', 'General', 'General']);
    fireEvent.click(nth(headings, 1));
    fireEvent.click(screen.getByLabelText('Text'));
    fireEvent.click(nth(headings, 2), { shiftKey: true });
    fireEvent.click(screen.getByLabelText('Do not import column (skip)'));
    expect([...document.querySelectorAll('th')].map((cell) => cell.textContent)).toEqual([
      'General',
      'Skip Column',
      'Skip Column',
    ]);
    fireEvent.click(nth([...document.querySelectorAll('th')], 1));
    fireEvent.click(screen.getByLabelText('Text'));
    fireEvent.change(screen.getByLabelText<HTMLInputElement>('Destination:'), {
      target: { value: 'C1' },
    });
    await finish();
    const options = onFinish.mock.calls[0]?.[0];
    expect(options?.formats).toEqual([{ kind: 'general' }, { kind: 'text' }, { kind: 'skip' }]);
    expect(options?.destination).toEqual({ row: 0, col: 2 });
  });

  it('guesses break lines for Fixed width and lets them be added, moved and removed', async () => {
    const onFinish = setup(['ab  cd', 'xy  zz']);
    fireEvent.click(screen.getByLabelText(/^Fixed width/));
    fireEvent.click(button('Next >'));
    expect(screen.getByRole('button', { name: 'Break line at 4' })).toBeTruthy();
    fireEvent.keyDown(button('Break line at 4'), { key: 'ArrowLeft' });
    expect(screen.getByRole('button', { name: 'Break line at 3' })).toBeTruthy();
    // jsdom measures nothing, so a character is 7px after the ruler's 6px padding.
    fireEvent.pointerDown(screen.getByTestId('ruler'), { button: 0, clientX: 6 + 7 * 1 });
    expect(screen.getByRole('button', { name: 'Break line at 1' })).toBeTruthy();
    fireEvent.doubleClick(button('Break line at 1'));
    expect(screen.queryByRole('button', { name: 'Break line at 1' })).toBeNull();
    await finish();
    expect(onFinish.mock.calls[0]?.[0]).toMatchObject({ kind: 'fixed', breaks: [3] });
  });

  it("refuses a destination it can't read and keeps number settings from Advanced", async () => {
    const onFinish = setup(['1.5']);
    fireEvent.click(button('Next >'));
    fireEvent.click(button('Next >'));
    fireEvent.change(screen.getByLabelText<HTMLInputElement>('Destination:'), {
      target: { value: 'nowhere' },
    });
    await finish();
    expect(screen.getByRole('alert').textContent).toBe("Reference isn't valid.");
    expect(onFinish).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText<HTMLInputElement>('Destination:'), {
      target: { value: '$A$1' },
    });

    fireEvent.click(button('Advanced...'));
    fireEvent.change(screen.getByLabelText<HTMLSelectElement>('Decimal separator:'), {
      target: { value: ',' },
    });
    expect(screen.getByRole('alert').textContent).toContain('must be different');
    fireEvent.change(screen.getByLabelText<HTMLSelectElement>('Thousands separator:'), {
      target: { value: '.' },
    });
    fireEvent.click(button('OK'));
    await finish();
    expect(onFinish.mock.calls[0]?.[0].numbers).toMatchObject({ decimal: ',', thousands: '.' });
  });

  it('spins on Finish while the columns are written, ignoring more clicks', async () => {
    vi.useFakeTimers();
    let done: () => void = () => undefined;
    const onFinish = setup(
      ['a'],
      vi.fn(() => new Promise<void>((resolve) => (done = resolve))),
    );
    fireEvent.click(button('Finish'));
    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(screen.getByLabelText('Working')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Finish/ }));
    expect(onFinish).toHaveBeenCalledTimes(1);
    await act(async () => {
      done();
      await Promise.resolve();
    });
    expect(screen.queryByLabelText('Working')).toBeNull();
  });
});
