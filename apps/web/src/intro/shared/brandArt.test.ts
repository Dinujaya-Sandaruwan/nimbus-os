import { describe, expect, it } from 'vitest';

import { MARK, SINHALA_NAME, WORDMARK } from '@/components/brand/logo-paths';

import page from '../../../index.html?raw';
import { LOCKUP_HEIGHT, LOCKUP_PIECES, LOCKUP_WIDTH } from './brandArt';

describe('the intro copy of the logo', () => {
  it('matches the one the OS draws', () => {
    const left = Math.min(MARK.x, WORDMARK.x, SINHALA_NAME.x);
    const top = Math.min(MARK.y, WORDMARK.y, SINHALA_NAME.y);
    expect(LOCKUP_PIECES).toEqual(
      [MARK, WORDMARK, SINHALA_NAME].map(({ x, y, d }) => ({ x: x - left, y: y - top, d })),
    );
    expect(LOCKUP_WIDTH).toBe(WORDMARK.width);
    expect(LOCKUP_HEIGHT).toBe(SINHALA_NAME.y + SINHALA_NAME.height - top);
  });

  it("matches the masks the page's splash draws it with", () => {
    for (const { x, y, d } of LOCKUP_PIECES) {
      expect(page).toContain(`transform='translate(${String(x)} ${String(y)})' d='${d}'`);
    }
    expect(page).toContain(`viewBox='0 0 ${String(LOCKUP_WIDTH)} ${String(LOCKUP_HEIGHT)}'`);
  });
});
