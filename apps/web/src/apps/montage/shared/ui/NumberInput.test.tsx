import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { NumberInput } from './NumberInput';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const setNative = (input: HTMLInputElement, text: string) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text);
};

function type(input: HTMLInputElement, text: string) {
  act(() => {
    setNative(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('NumberInput', () => {
  let host: HTMLDivElement | null = null;
  afterEach(() => {
    host?.remove();
    host = null;
  });

  it('keeps a half-typed number and hands on the finished one', () => {
    const seen: number[] = [];
    function Harness() {
      const [value, setValue] = useState(0);
      return (
        <NumberInput
          value={value}
          onChange={(next) => {
            seen.push(next);
            setValue(next);
          }}
        />
      );
    }
    host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    act(() => {
      root.render(<Harness />);
    });
    const input = host.querySelector('input')!;
    expect(input.value).toBe('0');
    type(input, '');
    expect(input.value).toBe('');
    expect(seen).toEqual([]);
    type(input, '-6');
    expect(input.value).toBe('-6');
    expect(seen).toEqual([-6]);
    act(() => {
      root.unmount();
    });
  });
});
