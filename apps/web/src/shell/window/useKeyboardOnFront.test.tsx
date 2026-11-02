import { cleanup, render } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useKeyboardOnFront, WindowContext, type WindowHandle } from './WindowContext';

function App({ take }: { take: () => void }) {
  const area = useRef<HTMLDivElement>(null);
  useKeyboardOnFront(area, take);
  return (
    <div ref={area}>
      <input aria-label="inside" />
    </div>
  );
}

const inWindow = (focused: boolean, take: () => void) => (
  <WindowContext.Provider value={{ focused } as WindowHandle}>
    <App take={take} />
  </WindowContext.Provider>
);

afterEach(cleanup);

describe('useKeyboardOnFront', () => {
  it('takes the keyboard when the window opens at the front', () => {
    const take = vi.fn();
    render(inWindow(true, take));
    expect(take).toHaveBeenCalledOnce();
  });

  it('waits while the window is behind, then takes it on coming to the front', () => {
    const take = vi.fn();
    const { rerender } = render(inWindow(false, take));
    expect(take).not.toHaveBeenCalled();
    rerender(inWindow(true, take));
    expect(take).toHaveBeenCalledOnce();
  });

  it('leaves the keyboard alone when it is already inside the app', () => {
    const take = vi.fn();
    const { rerender, getByLabelText } = render(inWindow(false, take));
    (getByLabelText('inside') as HTMLInputElement).focus();
    rerender(inWindow(true, take));
    expect(take).not.toHaveBeenCalled();
  });

  it('does nothing outside a window', () => {
    const take = vi.fn();
    render(<App take={take} />);
    expect(take).not.toHaveBeenCalled();
  });
});
