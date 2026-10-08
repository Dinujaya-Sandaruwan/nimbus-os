import {
  anchorPoint,
  EMU_PER_PX,
  pointAnchor,
  rectAnchor,
  type AnchorPoint,
  type DrawingAnchor,
} from '../model/anchor';

import type { Rel } from './package';
import type { SheetReadContext, SheetWriteContext, XlsxExtension } from './extension';
import { attr, el, kid, kids, numAttr, part, relAttr, textOf, type Markup } from './xml';

/**
 * A worksheet's drawing part (`xl/drawings/drawingN.xml`), shared by every
 * feature that floats objects over the grid: charts, pictures, shapes.
 *
 * A sheet has one `<drawing>` element and one drawing part, so no single
 * feature can own them. Each feature instead describes its objects as a
 * `DrawingContributor`, and app/ composes them into one extension:
 *
 * ```ts
 * const drawings = drawingsXlsx([chartsDrawing, picturesDrawing]);
 * writeXlsx(workbook, { extensions: [drawings, ...] });
 * ```
 *
 * On writing, each contributor returns its anchors (whole
 * `xdr:twoCellAnchor` elements, which `anchorXml` builds), keyed by the
 * object's `cNvPr` id; the part holds them in id order, which is their
 * stacking order. Parts the anchors point at (a chart, an image) are added
 * through `ctx.pkg` and linked with `ctx.addDrawingRel`. On reading, every
 * anchor is offered to each contributor in turn until one takes it.
 */

export const NS_XDR = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';
export const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
export const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
export const REL_DRAWING =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing';
export const DRAWING_TYPE = 'application/vnd.openxmlformats-officedocument.drawing+xml';

export interface DrawingWriteContext extends SheetWriteContext {
  /** The drawing part's path, as `xl/drawings/drawing1.xml`. */
  drawingPath: string;
  /** A relationship from the drawing part (to a chart or image), for `r:id` and `r:embed`. */
  addDrawingRel: (type: string, target: string, external?: boolean) => string;
}

export interface DrawingReadContext extends SheetReadContext {
  drawingPath: string;
  /** The drawing part's relationships, by id. */
  drawingRels: Map<string, Rel>;
}

/** One object's anchor, ready for the drawing part. */
export interface AnchorMarkup {
  /** The object's `cNvPr` id; anchors are written in id order. */
  id: number;
  markup: Markup;
}

/** A feature's share of a sheet's drawing part. */
export interface DrawingContributor {
  name: string;
  /** The sheet's objects of this feature, as anchors. */
  writeAnchors?: (ctx: DrawingWriteContext) => AnchorMarkup[];
  /**
   * Offered each anchor of the sheet's drawing (`twoCellAnchor`,
   * `oneCellAnchor` or `absoluteAnchor`); returns true when it took it.
   */
  readAnchor?: (anchor: Element, ctx: DrawingReadContext) => boolean;
}

const ANCHORS = ['twoCellAnchor', 'oneCellAnchor', 'absoluteAnchor'];

const emu = (px: number) => Math.round(px * EMU_PER_PX);
const px = (value: number | undefined) => Math.round((value ?? 0) / EMU_PER_PX);

function corner(name: string, point: AnchorPoint): string {
  return el(
    `xdr:${name}`,
    {},
    el('xdr:col', {}, String(point.col)),
    el('xdr:colOff', {}, String(emu(point.colOffset))),
    el('xdr:row', {}, String(point.row)),
    el('xdr:rowOff', {}, String(emu(point.rowOffset))),
  );
}

/**
 * An object's `xdr:twoCellAnchor`: its corners, then `body` (the
 * `graphicFrame`, `pic` or `sp`), then the client data Excel requires.
 * Excel writes every anchor this way, with `editAs` for objects that
 * don't stretch with their cells.
 */
export function anchorXml(anchor: DrawingAnchor, body: Markup): string {
  const editAs = anchor.editAs && anchor.editAs !== 'twoCell' ? anchor.editAs : undefined;
  return el(
    'xdr:twoCellAnchor',
    { editAs },
    corner('from', anchor.from),
    corner('to', anchor.to),
    body,
    el('xdr:clientData'),
  );
}

const number = (parent: Element | undefined, name: string) => {
  const value = Number(textOf(kid(parent, name)));
  return Number.isFinite(value) ? value : 0;
};

function readCorner(element: Element | undefined): AnchorPoint {
  return {
    col: number(element, 'col'),
    colOffset: px(number(element, 'colOff')),
    row: number(element, 'row'),
    rowOffset: px(number(element, 'rowOff')),
  };
}

/**
 * Where an anchor read from a drawing pins its object. One-cell and
 * absolute anchors carry a size rather than a second corner, which is
 * turned into one against the sheet's rows and columns.
 */
export function readAnchorPosition(anchor: Element, ctx: SheetReadContext): DrawingAnchor {
  const extent = kid(anchor, 'ext');
  const width = px(numAttr(extent, 'cx'));
  const height = px(numAttr(extent, 'cy'));
  if (anchor.localName === 'oneCellAnchor') {
    const from = readCorner(kid(anchor, 'from'));
    const start = anchorPoint(ctx.sheet, from);
    return {
      from,
      to: pointAnchor(ctx.sheet, start.x + width, start.y + height),
      editAs: 'oneCell',
    };
  }
  if (anchor.localName === 'absoluteAnchor') {
    const pos = kid(anchor, 'pos');
    const rect = { x: px(numAttr(pos, 'x')), y: px(numAttr(pos, 'y')), width, height };
    return rectAnchor(ctx.sheet, rect, 'absolute');
  }
  const result: DrawingAnchor = {
    from: readCorner(kid(anchor, 'from')),
    to: readCorner(kid(anchor, 'to')),
  };
  const editAs = attr(anchor, 'editAs');
  if (editAs === 'oneCell' || editAs === 'absolute') result.editAs = editAs;
  return result;
}

/** Each anchored object's non-visual properties, which hold its `cNvPr`. */
const NON_VISUAL: Record<string, string> = {
  graphicFrame: 'nvGraphicFramePr',
  pic: 'nvPicPr',
  sp: 'nvSpPr',
  grpSp: 'nvGrpSpPr',
  cxnSp: 'nvCxnSpPr',
};

/** The `cNvPr` (id and name) of an anchor's object, whatever kind it is. */
export function anchorObject(anchor: Element): { id?: number; name?: string } {
  for (const child of kids(anchor)) {
    const props = kid(kid(child, NON_VISUAL[child.localName] ?? ''), 'cNvPr');
    if (props) return { id: numAttr(props, 'id'), name: attr(props, 'name') ?? undefined };
  }
  return {};
}

/** One extension for the sheet's `<drawing>`, holding every contributor's anchors. */
export function drawingsXlsx(contributors: readonly DrawingContributor[]): XlsxExtension {
  return {
    name: `drawings (${contributors.map((c) => c.name).join(', ')})`,
    worksheet: {
      drawing: {
        write: (ctx) => {
          const drawingPath = ctx.pkg.freePath('xl/drawings/drawing', '.xml');
          const drawingCtx: DrawingWriteContext = {
            ...ctx,
            drawingPath,
            addDrawingRel: (type, target, external) =>
              ctx.pkg.addRel(drawingPath, type, target, external),
          };
          const anchors = contributors
            .flatMap((c) => c.writeAnchors?.(drawingCtx) ?? [])
            .sort((a, b) => a.id - b.id);
          if (!anchors.length) return null;
          ctx.pkg.addPart(
            drawingPath,
            DRAWING_TYPE,
            part(
              el(
                'xdr:wsDr',
                { 'xmlns:xdr': NS_XDR, 'xmlns:a': NS_A },
                anchors.map((a) => a.markup),
              ),
            ),
          );
          return el('drawing', { 'r:id': ctx.addRel(REL_DRAWING, drawingPath) });
        },
        read: ([drawing], ctx) => {
          const rel = ctx.rels.get(relAttr(drawing) ?? '');
          if (!rel || rel.external) return;
          const root = ctx.pkg.xml(rel.target)?.documentElement;
          if (!root) return;
          const drawingCtx: DrawingReadContext = {
            ...ctx,
            drawingPath: rel.target,
            drawingRels: ctx.pkg.rels(rel.target),
          };
          for (const anchor of kids(root).filter((k) => ANCHORS.includes(k.localName)))
            for (const contributor of contributors)
              if (contributor.readAnchor?.(anchor, drawingCtx)) break;
        },
      },
    },
  };
}
