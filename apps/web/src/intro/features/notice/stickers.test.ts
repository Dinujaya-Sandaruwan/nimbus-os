import { describe, expect, it } from 'vitest';

import { CORKBOARD } from '@/intro/shared/layout';

import { LOGO_PATHS } from './stickerLogos';
import { STICKERS } from './stickers';

describe('notice board stickers', () => {
  it('has the requested stickers, at least five', () => {
    const ids = STICKERS.map((sticker) => sticker.id);
    expect(ids.length).toBeGreaterThanOrEqual(5);
    expect(ids).toEqual(expect.arrayContaining(['github', 'microsoft', 'postman', 'uoc']));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps every sticker on the cork', () => {
    for (const { x, y, width, height } of STICKERS) {
      expect(x + width / 2).toBeLessThan(0);
      expect(x - width / 2).toBeGreaterThan(-CORKBOARD.width);
      expect(Math.abs(y) + height / 2).toBeLessThan(CORKBOARD.height / 2);
    }
  });

  it('does not stack stickers on each other', () => {
    STICKERS.forEach((a, index) => {
      for (const b of STICKERS.slice(index + 1)) {
        const apartX = Math.abs(a.x - b.x) >= (a.width + b.width) / 2;
        const apartY = Math.abs(a.y - b.y) >= (a.height + b.height) / 2;
        expect(apartX || apartY, `${a.id} and ${b.id}`).toBe(true);
      }
    });
  });

  it('has an outline for every logo', () => {
    for (const path of Object.values(LOGO_PATHS)) {
      expect(path).toMatch(/^[Mm][\d.-]/);
    }
  });
});
