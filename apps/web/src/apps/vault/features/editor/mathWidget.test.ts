import { describe, expect, it, vi } from 'vitest';

import { mathElement } from './mathWidget';

const settle = () => vi.waitFor(() => undefined);

describe('mathElement', () => {
  it('shows the source until the formula is drawn, and says when it is', async () => {
    const whenDrawn = vi.fn();
    const element = mathElement('a^2', whenDrawn);
    expect(element.textContent).toBe('a^2');
    expect(element.className).toContain('cm-vMathPending');
    await vi.waitFor(() => expect(whenDrawn).toHaveBeenCalled());
    expect(element.querySelector('.katex')).not.toBeNull();
    expect(element.className).toBe('cm-vMath');
  });

  it('has it at once the next time', async () => {
    const first = vi.fn();
    mathElement('b^2', first);
    await vi.waitFor(() => expect(first).toHaveBeenCalled());
    const whenDrawn = vi.fn();
    const element = mathElement('b^2', whenDrawn);
    expect(element.querySelector('.katex')).not.toBeNull();
    await settle();
    expect(whenDrawn).not.toHaveBeenCalled();
  });

  it('shows a mistake as what was typed, with the reason on hover', async () => {
    const whenDrawn = vi.fn();
    const element = mathElement('c^{', whenDrawn);
    await vi.waitFor(() => expect(whenDrawn).toHaveBeenCalled());
    expect(element.textContent).toBe('$c^{$');
    expect(element.className).toContain('cm-vMathFailed');
    expect(element.title).toMatch(/^Expected/);
  });
});
