/** A shape tree read into slide elements, with groups flattened to slide coordinates. */
import { newId } from '../../shared/model/ids';
import type {
  ChartElement,
  ElementBase,
  Fill,
  LineStyle,
  ShapeElement,
  SlideElement,
  TableCell,
  TableElement,
} from '../../shared/model/types';
import { DEFAULT_TABLE_STYLE } from '../../shared/render/table';

import { readChartPart } from './readChart';
import type { PartReader } from './readContext';
import {
  cropOf,
  fillFromElement,
  readFill,
  readGeometry,
  readLine,
  readShadow,
} from './readDrawing';
import { readTextBody } from './readText';
import { readColor } from './schemeColors';
import { attr, boolAttr, deep, kid, kids, numAttr, path, points, relAttr } from './xml';

/** Maps a box in a group's child space to the slide. */
type Place = (box: { x: number; y: number; w: number; h: number }) => {
  x: number;
  y: number;
  w: number;
  h: number;
};

function baseOf(
  nv: Element | null,
  xfrm: Element | null,
  place: Place,
  part: PartReader,
): Omit<ElementBase, 'id'> & { id: string } {
  const cNvPr = kid(nv, 'cNvPr');
  const id = newId();
  const number = attr(cNvPr, 'id');
  if (number) part.shapeIds.set(number, id);
  const off = kid(xfrm, 'off');
  const ext = kid(xfrm, 'ext');
  const box = place({
    x: points(numAttr(off, 'x') ?? 0),
    y: points(numAttr(off, 'y') ?? 0),
    w: points(numAttr(ext, 'cx') ?? 0),
    h: points(numAttr(ext, 'cy') ?? 0),
  });
  const base: Omit<ElementBase, 'id'> & { id: string } = {
    id,
    name: attr(cNvPr, 'name') ?? '',
    ...box,
  };
  const descr = attr(cNvPr, 'descr');
  if (descr) base.descr = descr;
  const rot = numAttr(xfrm, 'rot');
  if (rot) base.rot = rot / 60000;
  if (boolAttr(xfrm, 'flipH')) base.flipH = true;
  if (boolAttr(xfrm, 'flipV')) base.flipV = true;
  const ph = kid(kid(nv, 'nvPr'), 'ph');
  if (ph) {
    const idx = numAttr(ph, 'idx');
    base.ph = { type: attr(ph, 'type') ?? 'obj', ...(idx === undefined ? {} : { idx }) };
    if (xfrm) base.ownBox = true;
  }
  return base;
}

/** What `<p:style>` adds to a shape that doesn't say for itself. */
function styled(
  style: Element | null,
  spPr: Element | null,
  part: PartReader,
): { fill?: Fill; line?: LineStyle } {
  const out: { fill?: Fill; line?: LineStyle } = {};
  const explicitFill = readFill(spPr, part);
  if (explicitFill) out.fill = explicitFill;
  const ownLine = kid(spPr, 'ln');
  const explicitLine = readLine(ownLine, part);
  if (explicitLine) out.line = explicitLine;
  if (!style) return out;

  const fillRef = kid(style, 'fillRef');
  const fillIndex = numAttr(fillRef, 'idx') ?? 0;
  if (!explicitFill && fillIndex > 0) {
    const format = part.formats.fills[fillIndex - 1];
    const color = readColor(fillRef, part.clrMap) ?? undefined;
    const fill = format && fillFromElement(format, part, color);
    if (fill) out.fill = fill;
  }
  const lineRef = kid(style, 'lnRef');
  const lineIndex = numAttr(lineRef, 'idx') ?? 0;
  if (lineIndex > 0) {
    const color = readColor(lineRef, part.clrMap) ?? undefined;
    const themed = readLine(part.formats.lines[lineIndex - 1] ?? null, part, color);
    if (themed) out.line = { ...themed, ...explicitLine };
  }
  return out;
}

function shapeOf(el: Element, nvName: string, part: PartReader, place: Place): ShapeElement {
  const nv = kid(el, nvName);
  const spPr = kid(el, 'spPr');
  const xfrm = kid(spPr, 'xfrm');
  const base = baseOf(nv, xfrm, place, part);
  const style = kid(el, 'style');
  const look = styled(style, spPr, part);
  const shadow = readShadow(spPr, part);
  const text = readTextBody(kid(el, 'txBody'), part);
  const fontColor = readColor(kid(style, 'fontRef'), part.clrMap);
  if (text && fontColor) text.defaultColor = fontColor.color;
  const shape: ShapeElement = {
    ...base,
    kind: 'shape',
    geom: readGeometry(
      spPr,
      numAttr(kid(xfrm, 'ext'), 'cx') ?? 0,
      numAttr(kid(xfrm, 'ext'), 'cy') ?? 0,
    ),
    ...look,
    ...(shadow ? { shadow } : {}),
    ...(text ? { text } : {}),
  };
  if (boolAttr(kid(nv, 'cNvSpPr'), 'txBox')) shape.txBox = true;
  if (nvName === 'nvCxnSpPr') shape.connector = true;
  return shape;
}

function pictureOf(el: Element, part: PartReader, place: Place): SlideElement | null {
  const nv = kid(el, 'nvPicPr');
  const spPr = kid(el, 'spPr');
  const base = baseOf(nv, kid(spPr, 'xfrm'), place, part);
  const blipFill = kid(el, 'blipFill');
  const embed = relAttr(kid(blipFill, 'blip'), 'embed');
  const rel = embed ? part.rels.get(embed) : undefined;
  const media = rel && !rel.external ? part.source.mediaId(rel.target) : null;
  const nvPr = kid(nv, 'nvPr');
  if (kid(nvPr, 'videoFile') || kid(nvPr, 'audioFile') || deep(nvPr, 'media').length)
    part.source.warnings.add('Video and audio show only their poster pictures.');
  if (!media) {
    part.source.warnings.add('Linked pictures that aren’t in the file couldn’t be shown.');
    return unsupported(base, 'Picture not in the file');
  }
  const crop = cropOf(kid(blipFill, 'srcRect'));
  const line = readLine(kid(spPr, 'ln'), part);
  const shadow = readShadow(spPr, part);
  return {
    ...base,
    kind: 'picture',
    media,
    ...(crop ? { crop } : {}),
    ...(line ? { line } : {}),
    ...(shadow ? { shadow } : {}),
  };
}

/** A box that says what was there, for what Slides can't draw. */
function unsupported(base: ElementBase, label: string): ShapeElement {
  return {
    ...base,
    kind: 'shape',
    geom: { prst: 'rect' },
    fill: { type: 'solid', color: 'background2' },
    line: { fill: { type: 'solid', color: 'text1+50' }, width: 0.75, dash: 'dash' },
    text: {
      body: { anchor: 'ctr' },
      paras: [{ align: 'ctr', runs: [{ text: label, size: 14, color: 'text1+25' }] }],
    },
  };
}

function cellOf(el: Element, part: PartReader): TableCell {
  const text = readTextBody(kid(el, 'txBody'), part) ?? { body: {}, paras: [{ runs: [] }] };
  const tcPr = kid(el, 'tcPr');
  const margin = (name: string, fallback: number) => {
    const value = numAttr(tcPr, name);
    return value === undefined ? fallback : points(value);
  };
  if (['marL', 'marR', 'marT', 'marB'].some((name) => attr(tcPr, name) !== undefined))
    text.body.insets = {
      l: margin('marL', 7.2),
      r: margin('marR', 7.2),
      t: margin('marT', 3.6),
      b: margin('marB', 3.6),
    };
  const cell: TableCell = { text };
  const fill = readFill(tcPr, part);
  if (fill) cell.fill = fill;
  const gridSpan = numAttr(el, 'gridSpan');
  if (gridSpan && gridSpan > 1) cell.gridSpan = gridSpan;
  const rowSpan = numAttr(el, 'rowSpan');
  if (rowSpan && rowSpan > 1) cell.rowSpan = rowSpan;
  if (boolAttr(el, 'hMerge')) cell.hMerge = true;
  if (boolAttr(el, 'vMerge')) cell.vMerge = true;
  const anchor = attr(tcPr, 'anchor');
  if (anchor === 't' || anchor === 'ctr' || anchor === 'b') cell.anchor = anchor;
  const borders: NonNullable<TableCell['borders']> = {};
  const side = (name: string): LineStyle | undefined => readLine(kid(tcPr, name), part);
  const l = side('lnL');
  if (l) borders.l = l;
  const r = side('lnR');
  if (r) borders.r = r;
  const t = side('lnT');
  if (t) borders.t = t;
  const b = side('lnB');
  if (b) borders.b = b;
  if (Object.keys(borders).length) cell.borders = borders;
  return cell;
}

function tableOf(table: Element, base: ElementBase, part: PartReader): TableElement {
  const props = kid(table, 'tblPr');
  const out: TableElement = {
    ...base,
    kind: 'table',
    cols: kids(kid(table, 'tblGrid'), 'gridCol').map((col) => points(numAttr(col, 'w') ?? 0)),
    rows: kids(table, 'tr').map((row) => ({
      h: points(numAttr(row, 'h') ?? 0),
      cells: kids(row, 'tc').map((cell) => cellOf(cell, part)),
    })),
    styleId: kid(props, 'tableStyleId')?.textContent ?? DEFAULT_TABLE_STYLE,
  };
  if (!kid(props, 'tableStyleId')) delete out.styleId;
  if (boolAttr(props, 'firstRow')) out.firstRow = true;
  if (boolAttr(props, 'firstCol')) out.firstCol = true;
  if (boolAttr(props, 'lastRow')) out.lastRow = true;
  if (boolAttr(props, 'bandRow')) out.bandRow = true;
  return out;
}

function frameOf(el: Element, part: PartReader, place: Place): SlideElement | null {
  const base = baseOf(kid(el, 'nvGraphicFramePr'), kid(el, 'xfrm'), place, part);
  const data = path(el, 'graphic', 'graphicData');
  const table = kid(data, 'tbl');
  if (table) return tableOf(table, base, part);

  const chartRef = kid(data, 'chart');
  if (chartRef) {
    const id = relAttr(chartRef, 'id');
    const rel = id ? part.rels.get(id) : undefined;
    const root = rel && part.source.xml(rel.target);
    const chart = root ? readChartPart(root, part) : null;
    if (chart) return { ...base, kind: 'chart', ...chart } satisfies ChartElement;
    part.source.warnings.add('Some chart types aren’t supported and show as empty boxes.');
    return unsupported(base, 'Chart type not supported');
  }

  // An embedded object carries a picture of itself.
  const picture = deep(data, 'pic')[0];
  if (picture) {
    const made = pictureOf(picture, part, place);
    if (made) return { ...made, x: base.x, y: base.y, w: base.w, h: base.h };
  }
  const smartArt = attr(data, 'uri')?.includes('diagram');
  part.source.warnings.add(
    smartArt
      ? 'SmartArt isn’t supported and shows as an empty box.'
      : 'Embedded objects aren’t supported and show as empty boxes.',
  );
  return unsupported(base, smartArt ? 'SmartArt not supported' : 'Object not supported');
}

function groupOf(el: Element, part: PartReader, place: Place): SlideElement {
  const xfrm = kid(kid(el, 'grpSpPr'), 'xfrm');
  const base = baseOf(kid(el, 'nvGrpSpPr'), xfrm, place, part);
  const off = kid(xfrm, 'off');
  const ext = kid(xfrm, 'ext');
  const chOff = kid(xfrm, 'chOff');
  const chExt = kid(xfrm, 'chExt');
  const ox = points(numAttr(off, 'x') ?? 0);
  const oy = points(numAttr(off, 'y') ?? 0);
  const cx = points(numAttr(chOff, 'x') ?? numAttr(off, 'x') ?? 0);
  const cy = points(numAttr(chOff, 'y') ?? numAttr(off, 'y') ?? 0);
  const scale = (outer: number | undefined, child: number | undefined) =>
    outer && child ? outer / child : 1;
  const sx = scale(numAttr(ext, 'cx'), numAttr(chExt, 'cx'));
  const sy = scale(numAttr(ext, 'cy'), numAttr(chExt, 'cy'));
  const inner: Place = (box) =>
    place({
      x: ox + (box.x - cx) * sx,
      y: oy + (box.y - cy) * sy,
      w: box.w * sx,
      h: box.h * sy,
    });
  return { ...base, kind: 'group', children: readChildren(el, part, inner) };
}

function readChildren(parent: Element, part: PartReader, place: Place): SlideElement[] {
  const out: SlideElement[] = [];
  for (const child of kids(parent)) {
    let made: SlideElement | null = null;
    switch (child.localName) {
      case 'sp':
        made = shapeOf(child, 'nvSpPr', part, place);
        break;
      case 'cxnSp':
        made = shapeOf(child, 'nvCxnSpPr', part, place);
        break;
      case 'pic':
        made = pictureOf(child, part, place);
        break;
      case 'graphicFrame':
        made = frameOf(child, part, place);
        break;
      case 'grpSp':
        made = groupOf(child, part, place);
        break;
      case 'AlternateContent': {
        // The fallback is what a reader without the extension is meant to show.
        const branch = kid(child, 'Fallback') ?? kid(child, 'Choice');
        if (branch) out.push(...readChildren(branch, part, place));
        break;
      }
      default:
        break;
    }
    if (made) out.push(made);
  }
  return out;
}

export function readShapeTree(cSld: Element | null, part: PartReader): SlideElement[] {
  const tree = kid(cSld, 'spTree');
  return tree ? readChildren(tree, part, (box) => box) : [];
}

export function readBackground(cSld: Element | null, part: PartReader): Fill | undefined {
  const bg = kid(cSld, 'bg');
  if (!bg) return undefined;
  const props = kid(bg, 'bgPr');
  if (props) return readFill(props, part);
  const ref = kid(bg, 'bgRef');
  if (ref) {
    const index = numAttr(ref, 'idx') ?? 0;
    const color = readColor(ref, part.clrMap) ?? undefined;
    const format = part.formats.backgrounds[index - 1001];
    return (
      (format && fillFromElement(format, part, color)) ??
      (color ? { type: 'solid', ...color } : undefined)
    );
  }
  return undefined;
}
