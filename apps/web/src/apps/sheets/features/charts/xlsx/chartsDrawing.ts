import { nextChartId } from '../../../shared/model/charts';
import {
  NS_R,
  anchorObject,
  anchorXml,
  readAnchorPosition,
  type DrawingContributor,
} from '../../../shared/ooxml/drawing';
import { attr, el, findAll, relAttr } from '../../../shared/ooxml/xml';
import { CHART_TYPE, NS_C, REL_CHART } from './chartXml';
import { readChartPart } from './readChart';
import { chartPartXml } from './writeChart';

/**
 * Charts in a sheet's drawing: each a `graphicFrame` anchored over the
 * grid, pointing at its own chart part (`xl/charts/chartN.xml`).
 */
export const chartsDrawing: DrawingContributor = {
  name: 'charts',
  writeAnchors: (ctx) =>
    (ctx.sheet.charts ?? []).map((chart) => {
      const path = ctx.pkg.freePath('xl/charts/chart', '.xml');
      ctx.pkg.addPart(path, CHART_TYPE, chartPartXml(ctx.workbook, chart));
      const rid = ctx.addDrawingRel(REL_CHART, path);
      const frame = el(
        'xdr:graphicFrame',
        { macro: '' },
        el(
          'xdr:nvGraphicFramePr',
          {},
          el('xdr:cNvPr', { id: chart.id + 1, name: chart.name }),
          el('xdr:cNvGraphicFramePr'),
        ),
        el('xdr:xfrm', {}, el('a:off', { x: 0, y: 0 }), el('a:ext', { cx: 0, cy: 0 })),
        el(
          'a:graphic',
          {},
          el(
            'a:graphicData',
            { uri: NS_C },
            el('c:chart', { 'xmlns:c': NS_C, 'xmlns:r': NS_R, 'r:id': rid }),
          ),
        ),
      );
      return { id: chart.id, markup: anchorXml(chart.anchor, frame) };
    }),
  readAnchor: (anchor, ctx) => {
    const reference = findAll(anchor, 'graphicData')
      .filter((g) => attr(g, 'uri') === NS_C)
      .flatMap((g) => findAll(g, 'chart'))[0];
    if (!reference) return false;
    const rel = ctx.drawingRels.get(relAttr(reference) ?? '');
    const root = rel && !rel.external ? ctx.pkg.xml(rel.target)?.documentElement : undefined;
    if (!root) return true;
    const object = anchorObject(anchor);
    const charts = ctx.sheet.charts ?? [];
    const wanted = (object.id ?? 0) - 1;
    const id =
      wanted > 0 && !charts.some((c) => c.id === wanted) ? wanted : nextChartId(charts);
    const chart = readChartPart(
      root,
      { id, name: object.name ?? `Chart ${String(id)}`, anchor: readAnchorPosition(anchor, ctx) },
      ctx.workbook,
    );
    if (chart) ctx.sheet.charts = [...charts, chart];
    return true;
  },
};
