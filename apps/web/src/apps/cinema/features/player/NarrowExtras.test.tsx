import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { NarrowExtras, type NarrowExtrasProps } from './NarrowExtras';

afterEach(cleanup);

const props = (over: Partial<NarrowExtrasProps> = {}): NarrowExtrasProps => ({
  volume: 1,
  onVolume: vi.fn(),
  onPrevious: vi.fn(),
  onNext: vi.fn(),
  hasChapters: true,
  onChapters: vi.fn(),
  canFloat: true,
  onFloat: vi.fn(),
  ...over,
});

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });

describe('NarrowExtras', () => {
  it('reaches what the controls have no room for', () => {
    const given = props();
    render(<NarrowExtras {...given} />);
    for (const [name, handler] of [
      ['Previous', given.onPrevious],
      ['Next', given.onNext],
      ['Chapters', given.onChapters],
      ['Float', given.onFloat],
    ] as const) {
      fireEvent.click(button(name));
      expect(handler).toHaveBeenCalledOnce();
    }
  });

  it('sets the volume', () => {
    const onVolume = vi.fn();
    render(<NarrowExtras {...props({ onVolume })} />);
    fireEvent.change(screen.getByRole('slider', { name: 'Volume' }), { target: { value: '0.5' } });
    expect(onVolume).toHaveBeenCalledWith(0.5);
  });

  it('greys out the end of the list', () => {
    render(<NarrowExtras {...props({ onNext: undefined })} />);
    expect(button('Next').disabled).toBe(true);
    expect(button('Previous').disabled).toBe(false);
  });

  it('leaves out what this film or browser cannot do', () => {
    render(
      <NarrowExtras
        {...props({
          onPrevious: undefined,
          onNext: undefined,
          hasChapters: false,
          canFloat: false,
        })}
      />,
    );
    expect(screen.queryByRole('button')).toBeNull();
  });
});
