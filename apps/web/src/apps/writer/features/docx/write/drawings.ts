import type { Node as PMNode } from 'prosemirror-model';

import { BOX_PADDING, type BoxAttrs } from '../../../shared/model/box';
import type { ImageWrap } from '../../../shared/model/schema';
import { ptToEmu } from '../../../shared/model/units';
import { drawingColor } from '../color';
import { el, type Markup } from '../xml';

import { REL, type WriteContext } from './context';

/**
 * Pictures and text boxes as DrawingML: a picture in line with the text
 * as `wp:inline`, one the text wraps around, and every text box, as
 * `wp:anchor` placed from the column and paragraph it's anchored to.
 */

/** Crop from each side, as a fraction of the picture. */
export interface Crop {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const PICTURE_URI = 'http://schemas.openxmlformats.org/drawingml/2006/picture';
const SHAPE_URI = 'http://schemas.microsoft.com/office/word/2010/wordprocessingShape';

/** A wrap as `wp:anchor` takes it, the text's distance from the shape set on the anchor. */
function wrapping(wrap: ImageWrap | BoxAttrs['wrap']): Markup {
  switch (wrap) {
    case 'square':
      return el('wp:wrapSquare', { wrapText: 'bothSides' });
    case 'tight':
      // Word traces the picture's outline; its rectangle is as near as Writer gets.
      return el(
        'wp:wrapTight',
        { wrapText: 'bothSides' },
        el(
          'wp:wrapPolygon',
          { edited: 0 },
          el('wp:start', { x: 0, y: 0 }),
          el('wp:lineTo', { x: 0, y: 21600 }),
          el('wp:lineTo', { x: 21600, y: 21600 }),
          el('wp:lineTo', { x: 21600, y: 0 }),
          el('wp:lineTo', { x: 0, y: 0 }),
        ),
      );
    case 'topBottom':
      return el('wp:wrapTopAndBottom');
    default:
      return el('wp:wrapNone');
  }
}

interface Frame {
  wrap: ImageWrap | BoxAttrs['wrap'];
  x: number;
  y: number;
  width: number;
  height: number;
  name: string;
  alt?: string;
  title?: string;
}

/** The inline or anchored frame a shape's graphic sits in. */
function frame(shape: Frame, graphic: string, context: WriteContext): string {
  const id = context.next.drawing++;
  const extent = el('wp:extent', { cx: ptToEmu(shape.width), cy: ptToEmu(shape.height) });
  const properties = el('wp:docPr', {
    id,
    name: shape.name,
    descr: shape.alt === '' ? undefined : shape.alt,
    title: shape.title === '' ? undefined : shape.title,
  });
  const inner = [
    extent,
    el('wp:effectExtent', { l: 0, t: 0, r: 0, b: 0 }),
    shape.wrap === 'inline' ? null : wrapping(shape.wrap),
    properties,
    el('wp:cNvGraphicFramePr'),
    graphic,
  ];
  if (shape.wrap === 'inline')
    return `<w:drawing>${el('wp:inline', { distT: 0, distB: 0, distL: 0, distR: 0 }, ...inner)}</w:drawing>`;
  const distance = shape.wrap === 'square' || shape.wrap === 'tight' ? ptToEmu(9) : 0;
  return `<w:drawing>${el(
    'wp:anchor',
    {
      distT: shape.wrap === 'topBottom' ? ptToEmu(9) : 0,
      distB: shape.wrap === 'topBottom' ? ptToEmu(9) : 0,
      distL: distance,
      distR: distance,
      simplePos: 0,
      relativeHeight: 251658240 + id,
      behindDoc: shape.wrap === 'behind' ? 1 : 0,
      locked: 0,
      layoutInCell: 1,
      allowOverlap: 1,
    },
    el('wp:simplePos', { x: 0, y: 0 }),
    el(
      'wp:positionH',
      { relativeFrom: 'column' },
      el('wp:posOffset', {}, String(ptToEmu(shape.x))),
    ),
    el(
      'wp:positionV',
      { relativeFrom: 'paragraph' },
      el('wp:posOffset', {}, String(ptToEmu(shape.y))),
    ),
    ...inner,
  )}</w:drawing>`;
}

const outline = (line: { width: number; color: string } | null, context: WriteContext) =>
  line
    ? el(
        'a:ln',
        { w: ptToEmu(line.width) },
        `<a:solidFill>${drawingColor(line.color, context.attrs.theme)}</a:solidFill>`,
      )
    : '<a:ln><a:noFill/></a:ln>';

const transform = (width: number, height: number, rotation = 0) =>
  el(
    'a:xfrm',
    { rot: rotation ? Math.round(rotation * 60000) : undefined },
    el('a:off', { x: 0, y: 0 }),
    el('a:ext', { cx: ptToEmu(width), cy: ptToEmu(height) }),
  );

const fraction = (value: number | undefined) => Math.round((value ?? 0) * 100000) || undefined;

/**
 * A picture as `w:drawing`, its bytes put in the package; one that links
 * to the web stays linked, and one with neither is left out.
 */
export function picture(node: PMNode, context: WriteContext): string {
  const src = String(node.attrs.src);
  const file = context.media.add(src);
  let blip: string;
  if (file) blip = el('a:blip', { 'r:embed': context.rels.add(REL.image, file.name) });
  else if (/^https?:/.test(src))
    blip = el('a:blip', { 'r:link': context.rels.add(REL.image, src, true) });
  else return '';

  const width = Number(node.attrs.width) || 144;
  const height = Number(node.attrs.height) || width;
  const crop = node.attrs.crop as Crop | null;
  const border = node.attrs.border as { width: number; color: string } | null;
  const id = context.next.drawing;
  const name = String(node.attrs.name) || `Picture ${String(id)}`;

  const pic = el(
    'pic:pic',
    { 'xmlns:pic': PICTURE_URI },
    el(
      'pic:nvPicPr',
      {},
      el('pic:cNvPr', { id, name, descr: String(node.attrs.alt) || undefined }),
      el('pic:cNvPicPr'),
    ),
    el(
      'pic:blipFill',
      {},
      blip,
      crop &&
        el('a:srcRect', {
          t: fraction(crop.top),
          r: fraction(crop.right),
          b: fraction(crop.bottom),
          l: fraction(crop.left),
        }),
      '<a:stretch><a:fillRect/></a:stretch>',
    ),
    el(
      'pic:spPr',
      {},
      transform(width, height, Number(node.attrs.rotation) || 0),
      '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>',
      border && outline(border, context),
    ),
  );
  const graphic = el(
    'a:graphic',
    { 'xmlns:a': 'http://schemas.openxmlformats.org/drawingml/2006/main' },
    el('a:graphicData', { uri: PICTURE_URI }, pic),
  );
  return frame(
    {
      wrap: node.attrs.wrap as ImageWrap,
      x: Number(node.attrs.x) || 0,
      y: Number(node.attrs.y) || 0,
      width,
      height,
      name,
      alt: String(node.attrs.alt),
      title: String(node.attrs.title),
    },
    graphic,
    context,
  );
}

/** How tall a box that grows with its text is drawn until Word lays it out. */
const GROWING_HEIGHT = 72;

/**
 * A text box as a Word 2010 shape holding its paragraphs, anchored in
 * the paragraph after it. Word grows a box set to fit its text.
 */
export function textBox(node: PMNode, context: WriteContext): string {
  const attrs = node.attrs as BoxAttrs;
  const height = attrs.height ?? GROWING_HEIGHT;
  const theme = context.attrs.theme;
  const shape = el(
    'wps:wsp',
    {},
    el('wps:cNvSpPr', { txBox: 1 }),
    el(
      'wps:spPr',
      {},
      transform(attrs.width, height),
      '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>',
      attrs.fill ? `<a:solidFill>${drawingColor(attrs.fill, theme)}</a:solidFill>` : '<a:noFill/>',
      outline(attrs.line, context),
    ),
    el(
      'wps:txbx',
      {},
      el('w:txbxContent', {}, context.blocks(node.content, { ...context, commentState: null })),
    ),
    el(
      'wps:bodyPr',
      {
        rot: 0,
        vert: 'horz',
        wrap: 'square',
        lIns: ptToEmu(BOX_PADDING.x),
        tIns: ptToEmu(BOX_PADDING.y),
        rIns: ptToEmu(BOX_PADDING.x),
        bIns: ptToEmu(BOX_PADDING.y),
        anchor: 't',
        anchorCtr: 0,
      },
      attrs.height === null ? '<a:spAutoFit/>' : '<a:noAutofit/>',
    ),
  );
  const graphic = el(
    'a:graphic',
    { 'xmlns:a': 'http://schemas.openxmlformats.org/drawingml/2006/main' },
    el('a:graphicData', { uri: SHAPE_URI }, shape),
  );
  const id = context.next.drawing;
  return frame(
    {
      wrap: attrs.wrap,
      x: attrs.x,
      y: attrs.y,
      width: attrs.width,
      height,
      name: attrs.name || `Text Box ${String(id)}`,
    },
    graphic,
    context,
  );
}
