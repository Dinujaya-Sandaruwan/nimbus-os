// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { next, togglePlay } from '@/stores/player';

import { returnKeysAfterClick, useShortcuts } from './useShortcuts';

vi.mock('@/stores/player', () => ({
  cycleRepeat: vi.fn(),
  next: vi.fn(),
  previous: vi.fn(),
  skip: vi.fn(),
  togglePlay: vi.fn(),
}));
vi.mock('../shared/playback', () => ({
  changeVolume: vi.fn(),
  toggleMute: vi.fn(),
  toggleSourceShuffle: vi.fn(),
}));

function Root() {
  const root = useRef<HTMLDivElement>(null);
  const onKeyDown = useShortcuts(root);
  return (
    <div
      ref={root}
      data-testid="root"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onClick={returnKeysAfterClick}
    >
      <button type="button" onClick={() => next()}>
        Next
      </button>
    </div>
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Space after clicking a button', () => {
  it('plays and pauses after a click with the mouse, rather than clicking again', () => {
    render(<Root />);
    const button = screen.getByRole('button');
    button.focus();
    fireEvent.click(button, { detail: 1 });
    expect(document.activeElement).toBe(screen.getByTestId('root'));
    fireEvent.keyDown(document.activeElement ?? document.body, { code: 'Space' });
    expect(togglePlay).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledOnce();
  });

  it('leaves a button pressed from the keyboard with the focus', () => {
    render(<Root />);
    const button = screen.getByRole('button');
    button.focus();
    fireEvent.click(button, { detail: 0 });
    expect(document.activeElement).toBe(button);
    fireEvent.keyDown(button, { code: 'Space' });
    expect(togglePlay).not.toHaveBeenCalled();
  });
});
