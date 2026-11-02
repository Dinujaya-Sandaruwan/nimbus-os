import { boxDeclarations } from './box';
import { colorCss } from './css';

/**
 * Pictures: their CSS, shared by the schema's rendering and the view's.
 * The frame is what the text sees, cropped to size; the picture inside is
 * as big as it would be uncropped, and shifted so the crop falls outside.
 */

export type PictureWrap = 'inline' | 'square' | 'tight' | 'topBottom' | 'behind' | 'front';

/** What's cut from each side, as a fraction of the whole picture. */
export interface PictureCrop {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface PictureLine {
  /** In points. */
  width: number;
  color: string;
}

export interface PictureAttrs {
  src: string;
  /** Size in points, once cropped. */
  width: number | null;
  height: number | null;
  alt: string;
  title: string;
  name: string;
  wrap: PictureWrap;
  /** From the left of the paragraph and the top of the line it's anchored to, in points. */
  x: number;
  y: number;
  /** Clockwise, in degrees. */
  rotation: number;
  crop: PictureCrop | null;
  border: PictureLine | null;
}

export interface PictureCss {
  frame: Record<string, string>;
  image: Record<string, string>;
}

const pt = (value: number) => `${String(Math.round(value * 100) / 100)}pt`;

/**
 * A picture's CSS. A floating picture is placed as a text box is, its side
 * chosen by `column`, the column's width in points or null when unknown;
 * Tight draws as Square, since a frame has no outline for the text to hug.
 */
export function pictureDeclarations(attrs: PictureAttrs, column: number | null): PictureCss {
  const { width, height, wrap, x, y, rotation, crop, border } = attrs;
  if (width === null || height === null) {
    return { frame: {}, image: { position: 'static', 'max-width': '100%' } };
  }
  const frame: Record<string, string> =
    wrap === 'inline'
      ? { width: pt(width), height: pt(height) }
      : boxDeclarations(
          {
            name: '',
            width,
            height,
            wrap: wrap === 'tight' ? 'square' : wrap,
            x,
            y,
            fill: null,
            line: null,
          },
          column,
        ).frame;
  if (wrap === 'behind' || wrap === 'front') {
    // From the paragraph, which is its containing block, not from where the text has got to.
    frame.left = '0';
    frame.top = '0';
  }
  if (rotation) frame.rotate = `${String(rotation)}deg`;
  if (border) {
    frame['box-shadow'] = `0 0 0 ${pt(border.width)} ${colorCss(border.color) ?? '#000000'}`;
  }

  const across = Math.max(0.01, 1 - (crop?.left ?? 0) - (crop?.right ?? 0));
  const down = Math.max(0.01, 1 - (crop?.top ?? 0) - (crop?.bottom ?? 0));
  const whole = { width: width / across, height: height / down };
  return {
    frame,
    image: {
      width: pt(whole.width),
      height: pt(whole.height),
      left: pt(-(crop?.left ?? 0) * whole.width),
      top: pt(-(crop?.top ?? 0) * whole.height),
    },
  };
}
