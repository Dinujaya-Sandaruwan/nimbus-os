/** A slide's, layout's or master's shape tree. */
import type {
  ChartElement,
  ElementBase,
  GroupElement,
  PictureElement,
  ShapeElement,
  SlideElement,
  TableCell,
  TableElement,
} from '../../shared/model/types';

import { chartWorkbook, chartXml } from './writeChart';
import {
  bodyXml,
  cropXml,
  fillXml,
  frameXfrmXml,
  geomXml,
  groupXfrmXml,
  lineXml,
  shadowXml,
  xfrmXml,
  type PartContext,
} from './writeDrawing';
import { colorXml } from './schemeColors';
import { attrs, emu, esc, NS } from './xml';

function cNvPr(element: ElementBase, ctx: PartContext): string {
  return `<p:cNvPr id="${ctx.shapeId(element.id)}" name="${esc(element.name)}"${element.descr ? ` descr="${esc(element.descr)}"` : ''}/>`;
}

function nvPr(element: ElementBase): string {
  if (!element.ph) return '<p:nvPr/>';
  const { type, idx } = element.ph;
  return `<p:nvPr><p:ph${attrs({ type: type === 'obj' ? undefined : type, idx })}/></p:nvPr>`;
}

/** A placeholder that follows its layout says nothing about where it is. */
const boxOf = (element: ElementBase, inherits: boolean): string =>
  inherits && element.ph && !element.ownBox ? '' : xfrmXml(element);

function shapeXml(element: ShapeElement, ctx: PartContext, inherits: boolean): string {
  const properties =
    boxOf(element, inherits) +
    (inherits && element.ph && element.geom.prst === 'rect' && !element.ownBox
      ? ''
      : geomXml(element.geom)) +
    fillXml(element.fill, ctx) +
    lineXml(element.line, ctx) +
    shadowXml(element.shadow);
  const spPr = properties ? `<p:spPr>${properties}</p:spPr>` : '<p:spPr/>';
  const defaultColor = element.text?.defaultColor;
  const style = defaultColor
    ? '<p:style><a:lnRef idx="0"><a:schemeClr val="accent1"/></a:lnRef><a:fillRef idx="0"><a:schemeClr val="accent1"/></a:fillRef>' +
      `<a:effectRef idx="0"><a:schemeClr val="accent1"/></a:effectRef><a:fontRef idx="minor">${colorXml(defaultColor)}</a:fontRef></p:style>`
    : '';
  if (element.connector)
    return (
      `<p:cxnSp><p:nvCxnSpPr>${cNvPr(element, ctx)}<p:cNvCxnSpPr/>${nvPr(element)}</p:nvCxnSpPr>` +
      `${spPr}${style}</p:cxnSp>`
    );
  const text = element.text || element.ph ? bodyXml('p:txBody', element.text, ctx) : '';
  const locks = element.ph ? '<a:spLocks noGrp="1"/>' : '';
  const cNv = `<p:cNvSpPr${element.txBox ? ' txBox="1"' : ''}${locks ? `>${locks}</p:cNvSpPr>` : '/>'}`;
  return `<p:sp><p:nvSpPr>${cNvPr(element, ctx)}${cNv}${nvPr(element)}</p:nvSpPr>${spPr}${style}${text}</p:sp>`;
}

function pictureXml(element: PictureElement, ctx: PartContext): string {
  return (
    `<p:pic><p:nvPicPr>${cNvPr(element, ctx)}<p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr>${nvPr(element)}</p:nvPicPr>` +
    `<p:blipFill><a:blip r:embed="${ctx.media(element.media)}"/>${cropXml(element.crop)}<a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
    `<p:spPr>${xfrmXml(element)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${lineXml(element.line, ctx)}${shadowXml(element.shadow)}</p:spPr></p:pic>`
  );
}

function cellXml(cell: TableCell, ctx: PartContext): string {
  const insets = cell.text.body.insets;
  const props = attrs({
    marL: insets ? emu(insets.l) : undefined,
    marR: insets ? emu(insets.r) : undefined,
    marT: insets ? emu(insets.t) : undefined,
    marB: insets ? emu(insets.b) : undefined,
    anchor: cell.anchor,
  });
  const { borders } = cell;
  const inner =
    lineXml(borders?.l, ctx, 'a:lnL') +
    lineXml(borders?.r, ctx, 'a:lnR') +
    lineXml(borders?.t, ctx, 'a:lnT') +
    lineXml(borders?.b, ctx, 'a:lnB') +
    fillXml(cell.fill, ctx);
  const own = attrs({
    gridSpan: cell.gridSpan && cell.gridSpan > 1 ? cell.gridSpan : undefined,
    rowSpan: cell.rowSpan && cell.rowSpan > 1 ? cell.rowSpan : undefined,
    hMerge: cell.hMerge ? true : undefined,
    vMerge: cell.vMerge ? true : undefined,
  });
  return `<a:tc${own}>${bodyXml('a:txBody', { ...cell.text, body: {} }, ctx)}<a:tcPr${props}>${inner}</a:tcPr></a:tc>`;
}

function tableXml(element: TableElement, ctx: PartContext): string {
  const flags = attrs({
    firstRow: element.firstRow ? true : undefined,
    firstCol: element.firstCol ? true : undefined,
    lastRow: element.lastRow ? true : undefined,
    bandRow: element.bandRow ? true : undefined,
  });
  const style = element.styleId ? `<a:tableStyleId>${esc(element.styleId)}</a:tableStyleId>` : '';
  const grid = element.cols.map((col) => `<a:gridCol w="${emu(col)}"/>`).join('');
  const rows = element.rows
    .map(
      (row) =>
        `<a:tr h="${emu(row.h)}">${row.cells.map((cell) => cellXml(cell, ctx)).join('')}</a:tr>`,
    )
    .join('');
  return (
    `<p:graphicFrame><p:nvGraphicFramePr>${cNvPr(element, ctx)}<p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr>${nvPr(element)}</p:nvGraphicFramePr>` +
    `${frameXfrmXml(element)}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">` +
    `<a:tbl><a:tblPr${flags}>${style}</a:tblPr><a:tblGrid>${grid}</a:tblGrid>${rows}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`
  );
}

function chartFrameXml(element: ChartElement, ctx: PartContext): string {
  const rel = ctx.chart(chartXml(element, 'rId1'), chartWorkbook(element));
  return (
    `<p:graphicFrame><p:nvGraphicFramePr>${cNvPr(element, ctx)}<p:cNvGraphicFramePr/>${nvPr(element)}</p:nvGraphicFramePr>` +
    `${frameXfrmXml(element)}<a:graphic><a:graphicData uri="${NS.c}">` +
    `<c:chart xmlns:c="${NS.c}" r:id="${rel}"/></a:graphicData></a:graphic></p:graphicFrame>`
  );
}

function groupXml(element: GroupElement, ctx: PartContext): string {
  return (
    `<p:grpSp><p:nvGrpSpPr>${cNvPr(element, ctx)}<p:cNvGrpSpPr/>${nvPr(element)}</p:nvGrpSpPr>` +
    `<p:grpSpPr>${groupXfrmXml(element)}</p:grpSpPr>` +
    element.children.map((child) => elementXml(child, ctx, false)).join('') +
    '</p:grpSp>'
  );
}

function elementXml(element: SlideElement, ctx: PartContext, inherits: boolean): string {
  switch (element.kind) {
    case 'shape':
      return shapeXml(element, ctx, inherits);
    case 'picture':
      return pictureXml(element, ctx);
    case 'table':
      return tableXml(element, ctx);
    case 'chart':
      return chartFrameXml(element, ctx);
    case 'group':
      return groupXml(element, ctx);
  }
}

const TREE_HEAD =
  '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
  '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';

/** `inherits` when placeholders here follow one on the layout or master. */
export function shapeTreeXml(
  elements: readonly SlideElement[],
  ctx: PartContext,
  inherits: boolean,
): string {
  return `<p:spTree>${TREE_HEAD}${elements.map((element) => elementXml(element, ctx, inherits)).join('')}</p:spTree>`;
}

export { TREE_HEAD };
