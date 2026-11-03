import { describe, expect, it } from 'vitest';

import {
  isPlain,
  lookForNextFilm,
  lookStyle,
  pictureHeight,
  PLAIN_LOOK,
  type PictureAspect,
  rotated,
} from './pictureLook';

describe('lookStyle', () => {
  it('leaves an untouched picture to the stylesheet', () => {
    expect(lookStyle(PLAIN_LOOK, 'contain')).toEqual({ objectFit: 'contain' });
  });

  it('adds only the filters that do something', () => {
    expect(lookStyle({ ...PLAIN_LOOK, brightness: 1.2 }, 'cover')).toEqual({
      objectFit: 'cover',
      filter: 'brightness(1.2)',
    });
    expect(lookStyle({ ...PLAIN_LOOK, brightness: 0.8, contrast: 1.5 }, 'cover').filter).toBe(
      'brightness(0.8) contrast(1.5)',
    );
  });

  it('forces the shape asked for, inside the player', () => {
    const style = lookStyle({ ...PLAIN_LOOK, aspect: '4:3' }, 'contain');
    expect(style.width).toBe('min(100cqw, 100cqh * 1.3333)');
    expect(style.height).toBe('min(100cqh, 100cqw / 1.3333)');
    expect(style.objectFit).toBe('fill');
    expect(style.transform).toBe('translate(-50%, -50%)');
  });

  it('swaps the sides on a quarter turn, and keeps the fit without a shape', () => {
    const style = lookStyle({ ...PLAIN_LOOK, rotate: 90 }, 'contain');
    expect(style.width).toBe('100cqh');
    expect(style.height).toBe('100cqw');
    expect(style.objectFit).toBe('contain');
    expect(style.transform).toBe('translate(-50%, -50%) rotate(90deg)');
    expect(lookStyle({ ...PLAIN_LOOK, rotate: 180 }, 'contain').width).toBe('100cqw');
  });

  it('zooms from the middle', () => {
    expect(lookStyle({ ...PLAIN_LOOK, zoom: 1.5 }, 'contain').transform).toBe(
      'translate(-50%, -50%) scale(1.5)',
    );
  });
});

describe('look helpers', () => {
  it('turns a quarter at a time and comes round', () => {
    let look = PLAIN_LOOK;
    const seen = [90, 180, 270, 0].map(() => {
      look = rotated(look);
      return look.rotate;
    });
    expect(seen).toEqual([90, 180, 270, 0]);
  });

  it('knows a look with nothing changed', () => {
    expect(isPlain(PLAIN_LOOK)).toBe(true);
    expect(isPlain({ ...PLAIN_LOOK, zoom: 1.1 })).toBe(false);
  });

  it('keeps only the brightness and contrast for the next film', () => {
    const before = { aspect: '21:9', zoom: 2, rotate: 90, brightness: 1.3, contrast: 0.9 } as const;
    expect(lookForNextFilm(before)).toEqual({ ...PLAIN_LOOK, brightness: 1.3, contrast: 0.9 });
  });
});

describe('pictureHeight', () => {
  const box = { width: 1120, height: 680 };
  const film = { width: 1920, height: 804 };

  it('leaves bars for a wide film shown whole', () => {
    expect(pictureHeight(box, film, PLAIN_LOOK, 'contain')).toBeCloseTo(469, 0);
  });

  it('leaves out bars drawn into the frames', () => {
    const coded = { width: 1920, height: 1080 };
    expect(pictureHeight(box, coded, PLAIN_LOOK, 'contain')).toBeCloseTo(630, 0);
    expect(pictureHeight(box, coded, PLAIN_LOOK, 'contain', 0.12)).toBeCloseTo(478.8, 0);
  });

  it('leaves them out whatever shape the picture is given', () => {
    const coded = { width: 1920, height: 1080 };
    const shaped = (aspect: PictureAspect) => ({ ...PLAIN_LOOK, aspect });
    expect(pictureHeight(box, coded, shaped('16:9'), 'contain', 0.12)).toBeCloseTo(478.8, 0);
    expect(pictureHeight(box, coded, shaped('21:9'), 'contain', 0.12)).toBeCloseTo(364.8, 0);
  });

  it('leaves them out of a film cut to fit or stretched', () => {
    const coded = { width: 1920, height: 1080 };
    expect(pictureHeight(box, coded, PLAIN_LOOK, 'fill', 0.12)).toBeCloseTo(516.8, 0);
    expect(pictureHeight(box, coded, PLAIN_LOOK, 'cover', 0.12)).toBeCloseTo(516.8, 0);
    const tall = { width: 800, height: 760 };
    expect(pictureHeight(tall, coded, PLAIN_LOOK, 'cover', 0.12)).toBeCloseTo(577.6, 0);
    const wide = { width: 1600, height: 400 };
    expect(pictureHeight(wide, coded, PLAIN_LOOK, 'cover', 0.12)).toBe(400);
  });

  it('keeps side bars out of a quarter-turned picture', () => {
    const coded = { width: 1920, height: 1080 };
    const turned = { ...PLAIN_LOOK, rotate: 90 as const };
    expect(pictureHeight(box, coded, turned, 'contain', 0.12)).toBe(
      pictureHeight(box, coded, turned, 'contain'),
    );
  });

  it('fills the height for a film cut to fit or stretched', () => {
    expect(pictureHeight(box, film, PLAIN_LOOK, 'cover')).toBe(680);
    expect(pictureHeight(box, film, PLAIN_LOOK, 'fill')).toBe(680);
  });

  it('follows a chosen shape, a quarter turn and zoom', () => {
    const square = { ...PLAIN_LOOK, aspect: '4:3' as const };
    expect(pictureHeight(box, film, square, 'cover')).toBe(680);
    const wide = { ...PLAIN_LOOK, aspect: '21:9' as const };
    expect(pictureHeight(box, film, wide, 'contain')).toBeCloseTo(480);
    expect(pictureHeight(box, film, { ...PLAIN_LOOK, rotate: 90 }, 'contain')).toBe(680);
    expect(pictureHeight(box, film, { ...PLAIN_LOOK, zoom: 3 }, 'contain')).toBe(680);
  });

  it('takes the whole height until the film is known', () => {
    expect(pictureHeight(box, { width: 0, height: 0 }, PLAIN_LOOK, 'contain')).toBe(680);
  });
});
