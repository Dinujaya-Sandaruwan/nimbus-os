/**
 * How the picture is shown for this session: all of it CSS on the video element, so the film
 * itself is untouched. Saved frames are drawn from the film and so don't include any of this,
 * and the browser's plain picture in picture window ignores it too.
 */
import type { CSSProperties } from 'react';

export type PictureAspect = 'auto' | '16:9' | '4:3' | '21:9';
export type PictureRotation = 0 | 90 | 180 | 270;

export interface PictureLook {
  aspect: PictureAspect;
  /** 1 to 3, from the middle of the picture. */
  zoom: number;
  rotate: PictureRotation;
  /** 0.5 to 2, as both of these are shares of the film's own. */
  brightness: number;
  contrast: number;
}

export const PLAIN_LOOK: PictureLook = {
  aspect: 'auto',
  zoom: 1,
  rotate: 0,
  brightness: 1,
  contrast: 1,
};

const RATIOS: Record<Exclude<PictureAspect, 'auto'>, number> = {
  '16:9': 16 / 9,
  '4:3': 4 / 3,
  '21:9': 21 / 9,
};

export function isPlain(look: PictureLook): boolean {
  return (
    look.aspect === PLAIN_LOOK.aspect &&
    look.zoom === PLAIN_LOOK.zoom &&
    look.rotate === PLAIN_LOOK.rotate &&
    look.brightness === PLAIN_LOOK.brightness &&
    look.contrast === PLAIN_LOOK.contrast
  );
}

/** A quarter turn at a time, and round again. */
export function rotated(look: PictureLook): PictureLook {
  return { ...look, rotate: ((look.rotate + 90) % 360) as PictureRotation };
}

/** For the next film: the shape belongs to the film, the brightness to the room. */
export function lookForNextFilm(look: PictureLook): PictureLook {
  return { ...PLAIN_LOOK, brightness: look.brightness, contrast: look.contrast };
}

function filterOf({ brightness, contrast }: PictureLook): string | undefined {
  const parts = [
    brightness !== 1 && `brightness(${brightness})`,
    contrast !== 1 && `contrast(${contrast})`,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(' ') : undefined;
}

/**
 * The video's style. With nothing changed it's only the fit chosen, so the normal case stays as
 * the stylesheet has it. Sizes are in the player's container units, which also hold in a floating
 * window, and on a quarter turn the element swaps its width and height to fill the same space.
 */
export function lookStyle(look: PictureLook, objectFit: CSSProperties['objectFit']): CSSProperties {
  const filter = filterOf(look);
  const style: CSSProperties = { objectFit, ...(filter ? { filter } : {}) };
  if (look.aspect === 'auto' && look.zoom === 1 && look.rotate === 0) return style;

  const quarter = look.rotate % 180 !== 0;
  const across = quarter ? '100cqh' : '100cqw';
  const down = quarter ? '100cqw' : '100cqh';
  const sized =
    look.aspect === 'auto'
      ? { width: across, height: down }
      : {
          width: `min(${across}, ${down} * ${RATIOS[look.aspect].toFixed(4)})`,
          height: `min(${down}, ${across} / ${RATIOS[look.aspect].toFixed(4)})`,
          // The shape is what was asked for, so the picture takes it rather than keep its own.
          objectFit: 'fill' as const,
        };
  const turn = look.rotate === 0 ? '' : ` rotate(${look.rotate}deg)`;
  const zoom = look.zoom === 1 ? '' : ` scale(${look.zoom})`;
  return {
    ...style,
    ...sized,
    top: '50%',
    left: '50%',
    transform: `translate(-50%, -50%)${turn}${zoom}`,
  };
}

/**
 * How much of the box's height the picture takes, once its shape, fit, turn and zoom are applied.
 * The rest is the black bars above and below it, including any drawn into the film itself:
 * `bakedBars` is the share of the frame's height each of those takes.
 */
export function pictureHeight(
  box: { width: number; height: number },
  film: { width: number; height: number },
  look: PictureLook,
  objectFit: CSSProperties['objectFit'],
  bakedBars = 0,
): number {
  const drawn = look.rotate % 180 === 0 ? 1 - 2 * bakedBars : 1;
  if (look.aspect === 'auto' && objectFit !== 'contain') {
    if (bakedBars === 0) return box.height;
    // Filling the window can push the frame past its top and bottom, and the bars with it.
    const frame =
      objectFit === 'cover' && film.width > 0
        ? Math.max(box.height, (box.width * film.height) / film.width)
        : box.height;
    return Math.min(box.height, frame * look.zoom * drawn);
  }
  const ratio = look.aspect === 'auto' ? film.width / film.height : RATIOS[look.aspect];
  if (!Number.isFinite(ratio) || ratio <= 0) return box.height;
  const across = look.rotate % 180 === 0 ? ratio : 1 / ratio;
  return Math.min(box.height, Math.min(box.height, box.width / across) * look.zoom * drawn);
}
