import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CustomListsDialog } from './CustomListsDialog';

afterEach(cleanup);

function setup(props: Partial<Parameters<typeof CustomListsDialog>[0]> = {}) {
  const onOk = vi.fn();
  const onListsChange = vi.fn();
  render(
    <CustomListsDialog
      lists={[['Low', 'High']]}
      onListsChange={onListsChange}
      onOk={onOk}
      onCancel={vi.fn()}
      {...props}
    />,
  );
  const lists = () => screen.getByLabelText<HTMLSelectElement>('Custom lists:');
  const entries = () => screen.getByLabelText<HTMLTextAreaElement>('List entries:');
  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
  return { onOk, onListsChange, lists, entries, click };
}

describe('CustomListsDialog', () => {
  it("shows Excel's lists, read-only, then people's", () => {
    const { lists, entries } = setup();
    expect([...lists().options].map((option) => option.text)).toEqual([
      'NEW LIST',
      'Sun, Mon, Tue, Wed, Thu, Fri, Sat',
      'Sunday, Monday, Tuesday, Wednesday, Thursday, Friday, Saturday',
      'Jan, Feb, Mar, Apr, May, Jun, Jul, Aug, Sep, Oct, Nov, Dec',
      'January, February, March, April, May, June, July, August, September, October, November, December',
      'Low, High',
    ]);
    fireEvent.change(lists(), { target: { value: '0' } });
    expect(entries().readOnly).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Delete' }).disabled).toBe(true);
  });

  it('adds a typed list and picks it on OK', () => {
    const { entries, click, onOk, onListsChange } = setup();
    fireEvent.change(entries(), { target: { value: 'S\nM, L\n\nXL' } });
    click('Add');
    click('OK');
    expect(onListsChange).toHaveBeenCalledWith([
      ['Low', 'High'],
      ['S', 'M', 'L', 'XL'],
    ]);
    expect(onOk).toHaveBeenCalledWith(['S', 'M', 'L', 'XL']);
  });

  it("deletes people's lists and leaves the lists alone when nothing changed", () => {
    const { lists, click, onOk, onListsChange } = setup({ selected: ['Low', 'High'] });
    expect(lists().value).toBe('4');
    click('OK');
    expect(onListsChange).not.toHaveBeenCalled();
    expect(onOk).toHaveBeenCalledWith(['Low', 'High']);
    click('Delete');
    click('OK');
    expect(onListsChange).toHaveBeenLastCalledWith([]);
    expect(onOk).toHaveBeenLastCalledWith(undefined);
  });

  it('imports a list from cells, or says why it cannot', () => {
    const importFrom = vi.fn((reference: string) =>
      reference === '$A$1:$A$2' ? ['North', 'South'] : { error: 'Bad reference' },
    );
    const { entries, click } = setup({ importFrom });
    const field = screen.getByLabelText('Import list from cells:');
    fireEvent.change(field, { target: { value: 'nowhere' } });
    click('Import');
    expect(screen.getByRole('alert').textContent).toBe('Bad reference');
    fireEvent.change(field, { target: { value: '$A$1:$A$2' } });
    click('Import');
    expect(entries().value).toBe('North\nSouth');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
