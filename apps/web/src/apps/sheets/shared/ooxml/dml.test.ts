import { describe, expect, it } from 'vitest';

import {
  colorXml,
  lineXml,
  readColorIn,
  readLine,
  readRunProps,
  readSpPr,
  runPropsXml,
  spPrXml,
} from './dml';
import { parseXml } from './xml';

const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const NS_C = 'http://schemas.openxmlformats.org/drawingml/2006/chart';

function root(markup: string): Element {
  const doc = parseXml(`<c:root xmlns:c="${NS_C}" xmlns:a="${NS_A}">${markup}</c:root>`);
  if (!doc) throw new Error(`Not XML: ${markup}`);
  return doc.documentElement;
}

describe('DrawingML colours', () => {
  it.each([
    ['accent1', undefined],
    ['accent2-25', undefined],
    ['text1+35', undefined],
    ['background1', undefined],
    ['#4472c4', 0.4],
  ])('writes and reads %s', (color, transparency) => {
    const read = readColorIn(root(colorXml(color, transparency)));
    expect(read).toEqual(transparency === undefined ? { color } : { color, transparency });
  });

  it('writes theme slots under DrawingML names', () => {
    expect(colorXml('text1+35')).toBe(
      '<a:schemeClr val="tx1"><a:lumMod val="65000"/><a:lumOff val="35000"/></a:schemeClr>',
    );
  });
});

describe('DrawingML shape properties', () => {
  it('round-trips fills, outlines and dashes', () => {
    const format = {
      fill: { type: 'solid' as const, color: 'accent3', transparency: 0.25 },
      line: { color: '#ff0000', width: 1.5, dash: 'dashDot' as const },
    };
    const markup = spPrXml(format);
    expect(typeof markup).toBe('string');
    expect(readSpPr(root(String(markup)).firstElementChild ?? undefined)).toEqual(format);
  });

  it('writes nothing for an automatic format and no line for none', () => {
    expect(spPrXml({})).toBeNull();
    expect(readLine(root(String(lineXml({ none: true }))).firstElementChild ?? undefined)).toEqual({
      none: true,
    });
  });

  it('round-trips run properties', () => {
    const font = { size: 14, bold: true, italic: false, color: 'accent1' };
    const props = root(runPropsXml('a:defRPr', font)).firstElementChild ?? undefined;
    expect(readRunProps(props)).toEqual(font);
  });
});
