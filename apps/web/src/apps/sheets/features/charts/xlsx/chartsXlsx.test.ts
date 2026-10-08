import { describe, expect, it } from 'vitest';

import type { Chart } from '../../../shared/model/charts';
import type { Workbook } from '../../../shared/model/workbook';
import { drawingsXlsx } from '../../../shared/ooxml/drawing';
import { roundTrip } from '../../../shared/ooxml/extensionHarness';
import { parseXml } from '../../../shared/ooxml/xml';
import { CHART_KINDS } from '../chartKinds';
import { resolveChart } from '../resolve';
import { testChart } from '../testChart';
import { chartsDrawing } from './chartsDrawing';
import { readChartPart } from './readChart';

const extensions = [drawingsXlsx([chartsDrawing])];

const ROWS = [
  ['', 'North', 'South', 'East'],
  ['Jan', 10, 20, 30],
  ['Feb', 15, -5, 25],
  ['Mar', 12, 18, 9],
];

/** A chart as data, a series' own type left out when it's the chart's. */
function plain(chart: Chart | undefined): unknown {
  if (!chart) return chart;
  const series = chart.series.map((s) => {
    if (s.type !== chart.type) return s;
    const { type: _type, ...rest } = s;
    return rest;
  });
  return JSON.parse(JSON.stringify({ ...chart, series })) as unknown;
}

function saveAndOpen(workbook: Workbook, chart: Chart) {
  const sheet = workbook.sheets[0];
  if (!sheet) throw new Error('no sheet');
  sheet.charts = [chart];
  const result = roundTrip(workbook, extensions);
  return { ...result, chart: result.workbook.sheets[0]?.charts?.[0] };
}

describe('charts in .xlsx', () => {
  it.each(CHART_KINDS.map((kind) => kind.id))('saves and opens a %s chart', (kind) => {
    const { workbook, chart } = testChart(kind, ROWS);
    const opened = saveAndOpen(workbook, chart);
    expect(plain(opened.chart)).toEqual(plain(chart));
    expect(resolveChart(opened.workbook, opened.chart ?? chart)).toEqual(
      resolveChart(workbook, chart),
    );
  });

  it('writes a graphic frame in the drawing and a chart part with cached values', () => {
    const { workbook, chart } = testChart('clustered-column', ROWS);
    const { file } = saveAndOpen(workbook, chart);
    const drawing = file.parts.get('xl/drawings/drawing1.xml');
    expect(String(drawing?.data)).toContain('<xdr:graphicFrame macro="">');
    expect(String(drawing?.data)).toContain('name="Chart 1"');
    const part = file.parts.get('xl/charts/chart1.xml');
    expect(part?.contentType).toBe(
      'application/vnd.openxmlformats-officedocument.drawingml.chart+xml',
    );
    const xml = String(part?.data);
    expect(xml).toContain('<c:f>Sheet1!$B$2:$B$4</c:f>');
    expect(xml).toContain('<c:pt idx="1"><c:v>15</c:v></c:pt>');
    expect(xml).toContain('<c:barDir val="col"/>');
  });

  it('keeps titles, axes, labels, trendlines and formats', () => {
    const { workbook, chart } = testChart('clustered-column', ROWS, (c) => ({
      ...c,
      title: { text: 'Sales & costs\nQ1', font: { size: 16, bold: true, color: 'accent2' } },
      legend: { position: 'right', overlay: true, font: { italic: true } },
      style: 5,
      colors: 'monochromatic3',
      gapWidth: 80,
      overlap: -20,
      emptyCells: 'span',
      plotVisibleOnly: false,
      roundedCorners: true,
      chartArea: { fill: { type: 'solid', color: '#fff2cc' }, line: { none: true } },
      plotArea: { fill: { type: 'none' } },
      font: { size: 9, color: 'text1+35' },
      dataLabels: { showValue: true, position: 'outsideEnd', numberFormat: '0.0' },
      categoryAxis: {
        ...c.categoryAxis,
        title: { text: 'Month' },
        reversed: true,
        crosses: 'max',
        majorTickMark: 'outside',
        kind: 'text',
      },
      valueAxis: {
        ...c.valueAxis,
        title: { ref: 'Sheet1!$A$1' },
        min: -10,
        max: 40,
        majorUnit: 10,
        minorUnit: 2,
        minorGridlines: true,
        gridlines: { color: '#d9d9d9', width: 0.75, dash: 'dash' },
        numberFormat: '#,##0',
        crosses: 5,
        displayUnits: 1000,
        labelPosition: 'low',
        line: { color: 'accent1' },
        font: { size: 8 },
      },
      series: c.series.map((s, i) =>
        i === 0
          ? {
              ...s,
              format: { fill: { type: 'solid', color: 'accent6-25', transparency: 0.3 } },
              invertIfNegative: true,
              points: [{ index: 1, format: { fill: { type: 'solid', color: '#ff0000' } } }],
              dataLabels: { showSeriesName: true, separator: '; ' },
              trendlines: [
                { type: 'polynomial', order: 3, displayEquation: true, name: 'Fit' },
                { type: 'movingAverage', period: 2, line: { color: '#00b050', dash: 'roundDot' } },
                { type: 'linear', forward: 1, intercept: 0, displayRSquared: true },
              ],
            }
          : s,
      ),
    }));
    const opened = saveAndOpen(workbook, chart);
    expect(plain(opened.chart)).toEqual(plain(chart));
  });

  it('keeps line markers, smoothing and a secondary axis', () => {
    const { workbook, chart } = testChart('comboColumnLineSecondary', ROWS, (c) => ({
      ...c,
      markers: undefined,
      secondaryValueAxis: { ...c.valueAxis, majorGridlines: false, max: 100 },
      series: c.series.map((s) =>
        s.type === 'line'
          ? {
              ...s,
              smooth: true,
              marker: { symbol: 'diamond', size: 9, fill: { type: 'solid', color: 'accent4' } },
            }
          : s,
      ),
    }));
    const opened = saveAndOpen(workbook, chart);
    expect(plain(opened.chart)).toEqual(plain(chart));
    expect(opened.chart?.series.map((s) => [s.type, s.secondary])).toEqual(
      chart.series.map((s) => [s.type, s.secondary]),
    );
  });

  it('keeps pie slices, explosion and angles, and doughnut holes', () => {
    const pie = testChart('pie', ROWS, (c) => ({
      ...c,
      firstSliceAngle: 90,
      varyColors: false,
      series: c.series.map((s) => ({
        ...s,
        explosion: 10,
        points: [{ index: 0, format: {}, explosion: 25 }],
      })),
    }));
    expect(plain(saveAndOpen(pie.workbook, pie.chart).chart)).toEqual(plain(pie.chart));
    const doughnut = testChart('doughnut', ROWS, (c) => ({ ...c, holeSize: 50 }));
    expect(plain(saveAndOpen(doughnut.workbook, doughnut.chart).chart)).toEqual(
      plain(doughnut.chart),
    );
  });

  it('keeps the values of references to cells outside the workbook', () => {
    const { workbook, chart } = testChart('clustered-column', ROWS, (c) => ({
      ...c,
      series: [{ name: { text: 'Gone' }, values: { ref: 'Elsewhere!$B$2:$B$4', literal: [4, null, 6] } }],
    }));
    const opened = saveAndOpen(workbook, chart);
    expect(opened.chart?.series[0]?.values).toEqual({
      ref: 'Elsewhere!$B$2:$B$4',
      literal: [4, null, 6],
    });
  });
});

describe('charts from other programs', () => {
  const C = 'http://schemas.openxmlformats.org/drawingml/2006/chart';
  const placement = {
    id: 3,
    name: 'Chart 3',
    anchor: {
      from: { row: 1, col: 1, rowOffset: 0, colOffset: 0 },
      to: { row: 9, col: 6, rowOffset: 0, colOffset: 0 },
    },
  };
  const read = (body: string) => {
    const doc = parseXml(`<c:chartSpace xmlns:c="${C}"><c:chart>${body}</c:chart></c:chartSpace>`);
    const { workbook } = testChart('clustered-column', ROWS);
    return doc && readChartPart(doc.documentElement, placement, workbook);
  };
  const ser = (marker: string) =>
    `<c:ser><c:idx val="0"/><c:order val="0"/>${marker}<c:val><c:numRef><c:f>Sheet1!$B$2:$B$4</c:f></c:numRef></c:val></c:ser>`;

  it('reads 3-D bars flat, with Excel defaults where a file says nothing', () => {
    const chart = read(
      `<c:plotArea><c:bar3DChart><c:barDir val="bar"/><c:grouping val="stacked"/>${ser('')}<c:axId val="1"/><c:axId val="2"/></c:bar3DChart>` +
        `<c:catAx><c:axId val="1"/><c:crossAx val="2"/></c:catAx><c:valAx><c:axId val="2"/><c:crossAx val="1"/></c:valAx></c:plotArea>`,
    );
    expect(chart).toMatchObject({
      id: 3,
      type: 'bar',
      grouping: 'stacked',
      style: 1,
      colors: 'colorful1',
      title: {},
      legend: null,
      emptyCells: 'gap',
      plotVisibleOnly: true,
      roundedCorners: true,
    });
  });

  it('reads lines and radar charts drawn without markers', () => {
    const line = read(
      `<c:autoTitleDeleted val="1"/><c:plotArea><c:lineChart><c:grouping val="standard"/>${ser('<c:marker><c:symbol val="none"/></c:marker>')}<c:marker val="1"/></c:lineChart></c:plotArea>`,
    );
    expect(line?.markers).toBeUndefined();
    expect(line?.series[0]?.marker).toBeUndefined();
    expect(line?.title).toBeNull();
    const radar = read(
      `<c:plotArea><c:radarChart><c:radarStyle val="marker"/>${ser('<c:marker><c:symbol val="none"/></c:marker>')}</c:radarChart></c:plotArea>`,
    );
    expect(radar?.radarStyle).toBe('standard');
  });

  it('reads nothing from a chart part without a chart Sheets draws', () => {
    expect(read('<c:plotArea><c:surfaceChart/></c:plotArea>')).toBeNull();
  });
});
