import type { Mark, Node as PMNode } from 'prosemirror-model';

import { DEFAULT_BOX, DEFAULT_LINE, type BoxAttrs, type BoxLine } from '../../../shared/model/box';
import { schema, type ImageWrap } from '../../../shared/model/schema';
import { emuToPt, roundPt } from '../../../shared/model/units';
import { readDrawingColor } from '../color';
import type { Crop } from '../write/drawings';
import { attr, find, isName, kid, kids, numAttr } from '../xml';

import { pictureSource, type ReadContext } from './context';

/**
 * Pictures and text boxes: DrawingML's `wp:inline` and `wp:anchor`, and
 * the VML older files draw them with. A picture stays in the text as an
 * image, placed or wrapped as its anchor says; a text box becomes a block
 * of its own, before the paragraph it was anchored in.
 */

export interface Drawn {
  /** A picture, in the text. */
  inline?: PMNode;
  /** A text box, before the paragraph. */
  box?: PMNode;
}

const PICTURE_URI = 'http://schemas.openxmlformats.org/drawingml/2006/picture';
const SHAPE_URI = 'http://schemas.microsoft.com/office/word/2010/wordprocessingShape';

const emu = (value: number | undefined) => roundPt(emuToPt(value ?? 0));

/** The anchor's wrap, as a picture's or a text box's. */
function readWrap(anchor: Element): ImageWrap {
  if (kid(anchor, 'wp:wrapSquare')) return 'square';
  if (kid(anchor, 'wp:wrapTight') ?? kid(anchor, 'wp:wrapThrough')) return 'tight';
  if (kid(anchor, 'wp:wrapTopAndBottom')) return 'topBottom';
  const behind = attr(anchor, 'behindDoc');
  return behind === '1' || behind === 'true' ? 'behind' : 'front';
}

/** Where an anchored shape sits from its column and paragraph; aligned ones start there. */
const offset = (anchor: Element, name: string) =>
  emu(Number(find(kid(anchor, name), 'wp:posOffset')?.textContent ?? 0) || 0);

/** An outline, null when the shape has none, the fallback when it doesn't say. */
function readLine(spPr: Element | undefined, fallback: BoxLine | null): BoxLine | null {
  const line = kid(spPr, 'a:ln');
  if (!line) return fallback;
  if (kid(line, 'a:noFill')) return null;
  const color = readDrawingColor(kid(line, 'a:solidFill'));
  if (!color) return fallback;
  return { width: line.hasAttribute('w') ? emu(numAttr(line, 'w')) : DEFAULT_LINE.width, color };
}

function readCrop(rect: Element | undefined): Crop | null {
  if (!rect) return null;
  const side = (name: string) => (numAttr(rect, name) ?? 0) / 100000;
  const crop = { top: side('t'), right: side('r'), bottom: side('b'), left: side('l') };
  return Object.values(crop).some(Boolean) ? crop : null;
}

function picture(frame: Element, pic: Element, context: ReadContext, marks: readonly Mark[]) {
  const blipFill = kid(pic, 'pic:blipFill');
  const blip = kid(blipFill, 'a:blip');
  const src = pictureSource(context, attr(blip, 'r:embed') ?? attr(blip, 'r:link'));
  if (!src) return undefined;
  const extent = kid(frame, 'wp:extent');
  const docPr = kid(frame, 'wp:docPr');
  const spPr = kid(pic, 'pic:spPr');
  const anchored = isName(frame, 'wp:anchor');
  const line = readLine(spPr, null);
  return schema.nodes.image.create(
    {
      src,
      width: emu(numAttr(extent, 'cx')) || null,
      height: emu(numAttr(extent, 'cy')) || null,
      alt: attr(docPr, 'descr') ?? '',
      title: attr(docPr, 'title') ?? '',
      name: attr(docPr, 'name') ?? '',
      wrap: anchored ? readWrap(frame) : 'inline',
      x: anchored ? offset(frame, 'wp:positionH') : 0,
      y: anchored ? offset(frame, 'wp:positionV') : 0,
      rotation: Math.round((numAttr(kid(spPr, 'a:xfrm'), 'rot') ?? 0) / 60000),
      crop: readCrop(kid(blipFill, 'a:srcRect')),
      border: line,
    },
    null,
    marks,
  );
}

/** The blocks a text box holds, kept to what a text box can: paragraphs and tables. */
function boxContent(body: Element | undefined, context: ReadContext): PMNode[] {
  const blocks = context
    .blocks(kids(body), { ...context, inToc: false })
    .filter((node) => node.type === schema.nodes.paragraph || node.type === schema.nodes.table);
  return blocks.length ? blocks : [schema.nodes.paragraph.create()];
}

function textBox(frame: Element, shape: Element, context: ReadContext): PMNode {
  const extent = kid(frame, 'wp:extent');
  const spPr = kid(shape, 'wps:spPr');
  const bodyPr = kid(shape, 'wps:bodyPr');
  const wrap = isName(frame, 'wp:anchor') ? readWrap(frame) : 'square';
  const fill = kid(spPr, 'a:noFill')
    ? null
    : (readDrawingColor(kid(spPr, 'a:solidFill')) ?? DEFAULT_BOX.fill);
  const attrs: BoxAttrs = {
    name: attr(kid(frame, 'wp:docPr'), 'name') ?? '',
    width: emu(numAttr(extent, 'cx')) || DEFAULT_BOX.width,
    height: kid(bodyPr, 'a:spAutoFit') ? null : emu(numAttr(extent, 'cy')) || null,
    wrap: wrap === 'tight' || wrap === 'inline' ? 'square' : wrap,
    x: isName(frame, 'wp:anchor') ? offset(frame, 'wp:positionH') : 0,
    y: isName(frame, 'wp:anchor') ? offset(frame, 'wp:positionV') : 0,
    fill,
    line: readLine(spPr, DEFAULT_LINE),
  };
  const body = kid(kid(shape, 'wps:txbx'), 'w:txbxContent');
  return schema.nodes.text_box.create(attrs, boxContent(body, context));
}

/** A `w:drawing`: a picture, a text box, or nothing Writer can show (a chart, a shape). */
export function readDrawing(drawing: Element, context: ReadContext, marks: readonly Mark[]): Drawn {
  const frame = kid(drawing, 'wp:inline') ?? kid(drawing, 'wp:anchor');
  const data = kid(kid(frame, 'a:graphic'), 'a:graphicData');
  if (!frame || !data) return {};
  const uri = attr(data, 'uri');
  if (uri === PICTURE_URI) {
    const pic = kid(data, 'pic:pic');
    const inline = pic && picture(frame, pic, context, marks);
    return inline ? { inline } : {};
  }
  if (uri === SHAPE_URI) {
    const shape = kid(data, 'wps:wsp');
    if (shape && kid(shape, 'wps:txbx')) return { box: textBox(frame, shape, context) };
  }
  return {};
}

/** A VML length such as `72pt` or `1.5in`, in points. */
function vmlLength(value: string | undefined): number | null {
  const match = /^(-?[\d.]+)(pt|in|cm|mm|px)?$/.exec(value?.trim() ?? '');
  if (!match) return null;
  const number = Number(match[1]);
  const per: Record<string, number> = { pt: 1, in: 72, cm: 72 / 2.54, mm: 72 / 25.4, px: 0.75 };
  return roundPt(number * (per[match[2] ?? 'px'] ?? 1));
}

function vmlStyle(shape: Element): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rule of (attr(shape, 'style') ?? '').split(';')) {
    const colon = rule.indexOf(':');
    if (colon > 0) out[rule.slice(0, colon).trim()] = rule.slice(colon + 1).trim();
  }
  return out;
}

/** A `w:pict` or `w:object`: VML's picture, or its text box, as Word 2007 and earlier drew them. */
export function readVml(pict: Element, context: ReadContext, marks: readonly Mark[]): Drawn {
  const shape = kids(pict).find((node) => node.localName === 'shape' || node.localName === 'rect');
  if (!shape) return {};
  const style = vmlStyle(shape);
  const width = vmlLength(style.width);
  const height = vmlLength(style.height);
  const textbox = kid(shape, 'v:textbox');
  if (textbox) {
    const body = kid(textbox, 'w:txbxContent');
    return {
      box: schema.nodes.text_box.create(
        {
          ...DEFAULT_BOX,
          width: width ?? DEFAULT_BOX.width,
          height: style['mso-fit-shape-to-text'] === 't' ? null : height,
        },
        boxContent(body, context),
      ),
    };
  }
  const image = kid(shape, 'v:imagedata');
  const src = image && pictureSource(context, attr(image, 'r:id'));
  if (!src) return {};
  return {
    inline: schema.nodes.image.create(
      { src, width, height, title: attr(image, 'o:title') ?? '' },
      null,
      marks,
    ),
  };
}
