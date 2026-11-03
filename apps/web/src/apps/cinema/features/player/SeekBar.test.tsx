import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { LoopRange } from './keys';
import { SeekBar } from './SeekBar';

afterEach(cleanup);

const bar = (loop: LoopRange) =>
  render(
    <SeekBar
      video={null}
      path={null}
      meta={null}
      time={0}
      duration={6000}
      bufferedTo={0}
      loop={loop}
      onScrub={vi.fn()}
      onPeek={vi.fn()}
    />,
  ).container;

const range = (root: Element) => root.querySelector<HTMLElement>('[class*="loopRange"]');

describe('SeekBar', () => {
  it('shows nothing for no loop', () => {
    expect(range(bar({ a: null, b: null }))).toBeNull();
  });

  it('shows only a start until the loop has an end', () => {
    const marks = range(bar({ a: 1500, b: null }));
    expect(marks?.style.left).toBe('25%');
    expect(marks?.querySelector('[class*="loopStart"]')).not.toBeNull();
    expect(marks?.querySelector('[class*="loopEnd"]')).toBeNull();
  });

  it('marks both ends, and leaves how short it can get to the stylesheet', () => {
    const marks = range(bar({ a: 1500, b: 1505 }));
    expect(marks?.querySelector('[class*="loopStart"]')).not.toBeNull();
    expect(marks?.querySelector('[class*="loopEnd"]')).not.toBeNull();
    expect(marks?.style.getPropertyValue('--span')).toMatch(/^0\.08/);
  });
});
