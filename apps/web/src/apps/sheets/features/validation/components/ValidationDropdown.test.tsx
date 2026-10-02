import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { InputMessageTip } from './InputMessageTip';
import { ValidationDropdown } from './ValidationDropdown';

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

function open(value?: string) {
  const anchor = document.createElement('button');
  document.body.append(anchor);
  const onPick = vi.fn();
  const onClose = vi.fn();
  render(
    <ValidationDropdown
      anchor={anchor}
      items={['Red', 'Green', 'Blue']}
      value={value}
      onPick={onPick}
      onClose={onClose}
    />,
  );
  return { onPick, onClose };
}

const selected = () => screen.getByRole('option', { selected: true }).textContent;

describe('ValidationDropdown', () => {
  it('starts on the cell’s value and picks with the keyboard', () => {
    const { onPick } = open('Green');
    expect(selected()).toBe('Green');
    const list = screen.getByRole('listbox');
    fireEvent.keyDown(list, { key: 'ArrowDown' });
    fireEvent.keyDown(list, { key: 'ArrowDown' });
    expect(selected()).toBe('Blue');
    fireEvent.keyDown(list, { key: 'Home' });
    fireEvent.keyDown(list, { key: 'Enter' });
    expect(onPick).toHaveBeenCalledWith('Red');
  });

  it('picks with a click and closes on Escape', () => {
    const { onPick, onClose } = open();
    expect(selected()).toBe('Red');
    fireEvent.click(screen.getByRole('option', { name: 'Blue' }));
    expect(onPick).toHaveBeenCalledWith('Blue');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
});

describe('InputMessageTip', () => {
  it('shows the title in bold over the message', () => {
    render(<InputMessageTip title="Quantity" message="More than ten" left={10} top={20} />);
    const tip = screen.getByRole('tooltip');
    expect(tip.textContent).toBe('QuantityMore than ten');
    expect(tip.style.left).toBe('10px');
  });
});
