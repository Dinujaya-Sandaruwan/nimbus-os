import { cleanup, createEvent, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ResizeHandle } from './ResizeHandle';

afterEach(cleanup);

function Harness({ onResize, edge = 'right' }: { onResize: () => void; edge?: 'left' | 'right' }) {
  const panel = useRef<HTMLDivElement>(null);
  return (
    <div>
      <div ref={panel} data-testid="panel">
        <ResizeHandle
          label="Resize"
          edge={edge}
          panel={panel}
          width={264}
          min={180}
          max={400}
          initial={264}
          onResize={onResize}
        />
      </div>
    </div>
  );
}

/** jsdom's pointer events don't carry a position, so it's put on by hand. */
function pointer(kind: 'pointerDown' | 'pointerMove' | 'pointerUp', on: Element | Window, x = 0) {
  const event = createEvent[kind](on);
  Object.defineProperty(event, 'clientX', { value: x });
  Object.defineProperty(event, 'button', { value: 0 });
  fireEvent(on, event);
}

describe('ResizeHandle', () => {
  it('follows the pointer, and only reports when let go', () => {
    const onResize = vi.fn();
    render(<Harness onResize={onResize} />);
    const handle = screen.getByRole('separator', { name: 'Resize' });
    pointer('pointerDown', handle, 100);
    pointer('pointerMove', window, 130);
    expect(screen.getByTestId('panel').style.width).toBe('294px');
    expect(onResize).not.toHaveBeenCalled();
    pointer('pointerUp', window, 130);
    expect(onResize).toHaveBeenCalledWith(294);
  });

  it('keeps within its limits', () => {
    const onResize = vi.fn();
    render(<Harness onResize={onResize} />);
    const handle = screen.getByRole('separator');
    pointer('pointerDown', handle, 100);
    pointer('pointerMove', window, 900);
    pointer('pointerUp', window);
    expect(onResize).toHaveBeenLastCalledWith(400);
    pointer('pointerDown', handle, 500);
    pointer('pointerMove', window, 0);
    pointer('pointerUp', window);
    expect(onResize).toHaveBeenLastCalledWith(180);
  });

  it('grows the other way on a panel to the right', () => {
    const onResize = vi.fn();
    render(<Harness onResize={onResize} edge="left" />);
    pointer('pointerDown', screen.getByRole('separator'), 100);
    pointer('pointerMove', window, 80);
    pointer('pointerUp', window);
    expect(onResize).toHaveBeenCalledWith(284);
  });

  it('stops following once let go', () => {
    const onResize = vi.fn();
    render(<Harness onResize={onResize} />);
    pointer('pointerDown', screen.getByRole('separator'), 100);
    pointer('pointerUp', window);
    onResize.mockClear();
    pointer('pointerMove', window, 300);
    expect(screen.getByTestId('panel').style.width).toBe('');
    expect(onResize).not.toHaveBeenCalled();
  });

  it('goes back to its first width on a double click', () => {
    const onResize = vi.fn();
    render(<Harness onResize={onResize} />);
    fireEvent.doubleClick(screen.getByRole('separator'));
    expect(onResize).toHaveBeenCalledWith(264);
  });

  it('resizes with the arrow keys', () => {
    const onResize = vi.fn();
    render(<Harness onResize={onResize} />);
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight' });
    expect(onResize).toHaveBeenCalledWith(280);
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowLeft' });
    expect(onResize).toHaveBeenCalledWith(248);
  });
});
