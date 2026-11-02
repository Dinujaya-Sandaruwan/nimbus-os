import { describe, expect, it } from 'vitest';

import { BOOT, lit, surge } from './rgb';

describe('the boot lights', () => {
  it('has every part on within a third of a second of the press', () => {
    const lastOn = Math.max(
      BOOT.pump,
      BOOT.gpu,
      BOOT.ram + 3 * BOOT.ramStep,
      BOOT.fan + 5 * BOOT.fanStep,
      BOOT.peripherals,
    );
    expect(lit(lastOn + 0.1, lastOn)).toBe(1);
    expect(lastOn + 0.1).toBeLessThan(0.35);
    expect(BOOT.frontTo).toBeLessThan(0.35);
  });

  it('lights the first part on the first frame after the press', () => {
    // The clock starts 60 ms in, and a frame is at most about another 17 ms away.
    expect(lit(0.06, BOOT.pump)).toBeGreaterThan(0.8);
  });

  it('starts bright and eases down to steady', () => {
    expect(surge(0)).toBeGreaterThan(1.5);
    expect(surge(0.3)).toBeLessThan(surge(0));
    expect(surge(BOOT.monitor)).toBe(1);
  });

  it('stays on the lit PC about two seconds, long enough to see it', () => {
    expect(BOOT.done).toBeGreaterThanOrEqual(1.8);
    expect(BOOT.done).toBeLessThanOrEqual(2.2);
    expect(BOOT.monitor).toBeLessThan(BOOT.done);
  });
});
