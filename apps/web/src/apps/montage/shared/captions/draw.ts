/**
 * Draws the shown caption track's caption over a sequence's picture, for
 * the Program monitor and burnt-in exports. Captions are laid out like a
 * graphic's text layer, sized to the picture's height and wrapped to most
 * of its width, at the bottom or top.
 */
import { captionAt, shownCaptionTrack } from '../edit/captions';
import type { Values } from '../effects/types';
import { drawLayer, fontOf, textBlock } from '../graphics/draw';
import type { Picture } from '../media/frames';
import type { CaptionStyle, Sequence } from '../model/types';

/** How much of the picture's width a caption's lines may take. */
const LINE_WIDTH = 0.8;

/** The picture height caption sizes are given for. */
const BASE_HEIGHT = 1080;

/**
 * `text` with its lines broken between words so none is wider than
 * `width`, as `measure` sees them. A word wider than that has a line to
 * itself.
 */
export function wrapText(text: string, width: number, measure: (line: string) => number): string {
  return text
    .split(/\r?\n/)
    .flatMap((paragraph) => {
      const lines: string[] = [];
      let line = '';
      for (const word of paragraph.split(/\s+/).filter(Boolean)) {
        const longer = line ? `${line} ${word}` : word;
        if (line && measure(longer) > width) {
          lines.push(line);
          line = word;
        } else {
          line = longer;
        }
      }
      return [...lines, line];
    })
    .join('\n');
}

let measurer: OffscreenCanvasRenderingContext2D | null = null;

function measureWith(values: Values): (line: string) => number {
  if (typeof OffscreenCanvas !== 'undefined')
    measurer ??= new OffscreenCanvas(1, 1).getContext('2d');
  const context = measurer;
  const size = Number(values.size);
  if (!context) return (line) => line.length * size * 0.5;
  context.font = fontOf(values);
  context.letterSpacing = '0px';
  return (line) => context.measureText(line).width;
}

/**
 * A caption as a graphic text layer's values on a `size` picture: its
 * style scaled to the picture, its words wrapped, and its block placed
 * the margin in from the bottom or top edge.
 */
export function captionValues(
  style: CaptionStyle,
  text: string,
  size: { width: number; height: number },
): Values {
  const fontSize = (style.size * size.height) / BASE_HEIGHT;
  const pad = style.background ? fontSize * 0.3 : 0;
  const base: Values = {
    font: style.font,
    weight: style.weight,
    italic: style.italic,
    size: fontSize,
    fillColor: [...style.color],
    align: style.align,
    background: style.background,
    backgroundColor: [...style.backgroundColor],
    backgroundOpacity: style.backgroundOpacity,
    backgroundPadding: pad,
  };
  const values = { ...base, text: wrapText(text, size.width * LINE_WIDTH, measureWith(base)) };
  const block = textBlock(values);
  const margin = (style.margin / 100) * size.height;
  const x =
    style.align === 'center'
      ? size.width / 2
      : style.align === 'left'
        ? (size.width * (1 - LINE_WIDTH)) / 2
        : (size.width * (1 + LINE_WIDTH)) / 2;
  const y =
    style.placement === 'bottom'
      ? size.height - margin - pad - (block.top + block.height)
      : margin + pad - block.top;
  return { ...values, position: [x, y] };
}

/** One canvas per renderer, redrawn only when what it shows changes. */
const canvases = new Map<string, { drawn: string; picture: Picture }>();

/**
 * The caption showing at `frame` on `sequence`'s shown caption track,
 * drawn on a clear picture the size of the sequence × `scale`, or null
 * if none is showing. `key` keeps renderers from drawing over each
 * other's canvas.
 */
export function captionPicture(
  sequence: Sequence,
  frame: number,
  scale: number,
  key: string,
): Picture | null {
  const track = shownCaptionTrack(sequence);
  const caption = track && captionAt(track, frame);
  if (!track || !caption?.text.trim() || typeof OffscreenCanvas === 'undefined') return null;
  const width = Math.max(1, Math.round(sequence.width * scale));
  const height = Math.max(1, Math.round(sequence.height * scale));
  const drawn = JSON.stringify([caption.text, track.style, sequence.width, sequence.height, scale]);
  const known = canvases.get(key);
  if (known?.drawn === drawn) return known.picture;
  const image =
    known?.picture.image instanceof OffscreenCanvas
      ? known.picture.image
      : new OffscreenCanvas(width, height);
  image.width = width;
  image.height = height;
  const context = image.getContext('2d');
  if (!context) return null;
  const size = { width: sequence.width, height: sequence.height };
  drawLayer(
    context,
    'graphic-text',
    captionValues(track.style, caption.text, size),
    scale,
    size,
    0,
  );
  const picture = { image, width, height };
  canvases.set(key, { drawn, picture });
  return picture;
}
