/** A chart part, and the small workbook inside it that PowerPoint's Edit Data opens. */
import { strToU8, zipSync } from 'fflate';

import type { ChartElement } from '../../shared/model/types';

import { colorXml } from './schemeColors';
import { esc, NS, XML_HEAD } from './xml';

const columnName = (index: number): string => String.fromCharCode(65 + (index % 26));

function dataLabels(on: boolean | undefined, percent = false): string {
  return (
    `<c:dLbls><c:showLegendKey val="0"/><c:showVal val="${on && !percent ? 1 : 0}"/>` +
    `<c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="${on && percent ? 1 : 0}"/>` +
    '<c:showBubbleSize val="0"/></c:dLbls>'
  );
}

function seriesData(chart: ChartElement, index: number): { head: string; tail: string } {
  const series = chart.series[index];
  const rows = chart.categories.length;
  const column = columnName(index + 1);
  const name = series?.name ?? '';
  const values = series?.values ?? [];
  return {
    head:
      `<c:idx val="${index}"/><c:order val="${index}"/><c:tx><c:strRef><c:f>Sheet1!$${column}$1</c:f>` +
      `<c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${esc(name)}</c:v></c:pt></c:strCache></c:strRef></c:tx>`,
    tail:
      `<c:cat><c:strRef><c:f>Sheet1!$A$2:$A$${rows + 1}</c:f><c:strCache><c:ptCount val="${rows}"/>` +
      chart.categories
        .map((category, at) => `<c:pt idx="${at}"><c:v>${esc(category)}</c:v></c:pt>`)
        .join('') +
      '</c:strCache></c:strRef></c:cat>' +
      `<c:val><c:numRef><c:f>Sheet1!$${column}$2:$${column}$${rows + 1}</c:f><c:numCache>` +
      `<c:formatCode>General</c:formatCode><c:ptCount val="${rows}"/>` +
      values
        .map((value, at) =>
          Number.isFinite(value) ? `<c:pt idx="${at}"><c:v>${value}</c:v></c:pt>` : '',
        )
        .join('') +
      '</c:numCache></c:numRef></c:val>',
  };
}

const seriesColor = (chart: ChartElement, index: number): string =>
  chart.series[index]?.color ?? `accent${(index % 6) + 1}`;

const SOLID = (color: string) => `<a:solidFill>${colorXml(color)}</a:solidFill>`;

function seriesXml(chart: ChartElement, index: number): string {
  const { head, tail } = seriesData(chart, index);
  const color = seriesColor(chart, index);
  switch (chart.chartType) {
    case 'column':
    case 'bar':
      return `<c:ser>${head}<c:spPr>${SOLID(color)}</c:spPr><c:invertIfNegative val="0"/>${tail}</c:ser>`;
    case 'line':
      return (
        `<c:ser>${head}<c:spPr><a:ln w="28575" cap="rnd">${SOLID(color)}<a:round/></a:ln></c:spPr>` +
        `<c:marker><c:symbol val="none"/></c:marker>${tail}<c:smooth val="0"/></c:ser>`
      );
    case 'area':
      return `<c:ser>${head}<c:spPr>${SOLID(color)}</c:spPr>${tail}</c:ser>`;
    case 'pie':
    case 'doughnut':
      return `<c:ser>${head}${chart.categories
        .map(
          (_, at) =>
            `<c:dPt><c:idx val="${at}"/><c:bubble3D val="0"/><c:spPr>${SOLID(`accent${(at % 6) + 1}`)}</c:spPr></c:dPt>`,
        )
        .join('')}${tail}</c:ser>`;
  }
}

const AXES = '<c:axId val="111111111"/><c:axId val="222222222"/>';

function plotXml(chart: ChartElement): string {
  const series = chart.series.map((_, index) => seriesXml(chart, index)).join('');
  const grouping = chart.grouping ?? 'clustered';
  const stackedName = grouping === 'percent' ? 'percentStacked' : grouping;
  const flat = grouping === 'clustered' ? 'standard' : stackedName;
  const labels = dataLabels(chart.labels);
  switch (chart.chartType) {
    case 'column':
    case 'bar':
      return (
        `<c:barChart><c:barDir val="${chart.chartType === 'bar' ? 'bar' : 'col'}"/><c:grouping val="${stackedName}"/>` +
        `<c:varyColors val="0"/>${series}${labels}<c:gapWidth val="80"/>` +
        (grouping === 'clustered' ? '' : '<c:overlap val="100"/>') +
        `${AXES}</c:barChart>`
      );
    case 'line':
      return `<c:lineChart><c:grouping val="${flat}"/><c:varyColors val="0"/>${series}${labels}<c:marker val="1"/>${AXES}</c:lineChart>`;
    case 'area':
      return `<c:areaChart><c:grouping val="${flat}"/><c:varyColors val="0"/>${series}${labels}${AXES}</c:areaChart>`;
    case 'pie':
      return `<c:pieChart><c:varyColors val="1"/>${series}${dataLabels(chart.labels, true)}<c:firstSliceAng val="0"/></c:pieChart>`;
    case 'doughnut':
      return `<c:doughnutChart><c:varyColors val="1"/>${series}${dataLabels(chart.labels, true)}<c:firstSliceAng val="0"/><c:holeSize val="55"/></c:doughnutChart>`;
  }
}

function axesXml(chart: ChartElement): string {
  if (chart.chartType === 'pie' || chart.chartType === 'doughnut') return '';
  const horizontal = chart.chartType === 'bar';
  const between = chart.chartType === 'column' || horizontal ? 'between' : 'midCat';
  return (
    `<c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="${horizontal ? 'maxMin' : 'minMax'}"/></c:scaling>` +
    `<c:delete val="0"/><c:axPos val="${horizontal ? 'l' : 'b'}"/><c:numFmt formatCode="General" sourceLinked="1"/>` +
    '<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>' +
    '<c:crossAx val="222222222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/>' +
    '<c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>' +
    `<c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/>` +
    `<c:axPos val="${horizontal ? 't' : 'l'}"/><c:majorGridlines/><c:numFmt formatCode="General" sourceLinked="1"/>` +
    '<c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/>' +
    `<c:crossAx val="111111111"/><c:crosses val="autoZero"/><c:crossBetween val="${between}"/></c:valAx>`
  );
}

/** The chart part, with `workbookRel` as the id of its embedded workbook. */
export function chartXml(chart: ChartElement, workbookRel: string): string {
  const title = chart.title
    ? `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US"/><a:t>${esc(chart.title)}</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>`
    : '<c:autoTitleDeleted val="1"/>';
  const legend =
    chart.legend === 'none'
      ? ''
      : `<c:legend><c:legendPos val="${chart.legend}"/><c:overlay val="0"/></c:legend>`;
  return (
    XML_HEAD +
    `<c:chartSpace xmlns:c="${NS.c}" xmlns:a="${NS.a}" xmlns:r="${NS.r}"><c:roundedCorners val="0"/>` +
    `<c:chart>${title}<c:plotArea><c:layout/>${plotXml(chart)}${axesXml(chart)}</c:plotArea>` +
    `${legend}<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>` +
    `<c:externalData r:id="${workbookRel}"><c:autoUpdate val="0"/></c:externalData></c:chartSpace>`
  );
}

/** The chart's numbers as a one-sheet workbook. */
export function chartWorkbook(chart: ChartElement): Uint8Array {
  const text = (ref: string, value: string) =>
    `<c r="${ref}" t="inlineStr"><is><t>${esc(value)}</t></is></c>`;
  const header =
    text('A1', ' ') +
    chart.series.map((each, index) => text(`${columnName(index + 1)}1`, each.name)).join('');
  const rows = chart.categories
    .map((category, row) => {
      const cells = chart.series
        .map((each, column) => {
          const value = each.values[row];
          return value === undefined || !Number.isFinite(value)
            ? ''
            : `<c r="${columnName(column + 1)}${row + 2}"><v>${value}</v></c>`;
        })
        .join('');
      return `<row r="${row + 2}">${text(`A${row + 2}`, category)}${cells}</row>`;
    })
    .join('');
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const files: Record<string, string> = {
    '[Content_Types].xml':
      `${XML_HEAD}<Types xmlns="${NS.types}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels': `${XML_HEAD}<Relationships xmlns="${NS.rels}"><Relationship Id="rId1" Type="${NS.r}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML_HEAD}<workbook xmlns="${main}" xmlns:r="${NS.r}"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML_HEAD}<Relationships xmlns="${NS.rels}"><Relationship Id="rId1" Type="${NS.r}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': `${XML_HEAD}<worksheet xmlns="${main}"><sheetData><row r="1">${header}</row>${rows}</sheetData></worksheet>`,
  };
  return zipSync(
    Object.fromEntries(Object.entries(files).map(([name, xml]) => [name, strToU8(xml)])),
    { level: 6 },
  );
}
