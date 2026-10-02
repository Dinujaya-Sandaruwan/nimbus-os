import { el, NS, part } from '../../../shared/ooxml/xml';

/**
 * styles.xml. For now every cell is written in Normal, Calibri 11; the
 * part has what Excel requires of it: a font, the two reserved fills, a
 * border, and the Normal cell style.
 */
export class StylesWriter {
  /** The `cellXfs` index a model style id is written as. */
  xfOf(_styleId: number | undefined): number {
    return 0;
  }

  part(): string {
    return part(
      el(
        'styleSheet',
        { xmlns: NS.main },
        el(
          'fonts',
          { count: 1 },
          el(
            'font',
            {},
            el('sz', { val: 11 }),
            el('color', { theme: 1 }),
            el('name', { val: 'Calibri' }),
            el('family', { val: 2 }),
            el('scheme', { val: 'minor' }),
          ),
        ),
        el(
          'fills',
          { count: 2 },
          el('fill', {}, el('patternFill', { patternType: 'none' })),
          el('fill', {}, el('patternFill', { patternType: 'gray125' })),
        ),
        el('borders', { count: 1 }, el('border', {}, '<left/><right/><top/><bottom/><diagonal/>')),
        el(
          'cellStyleXfs',
          { count: 1 },
          el('xf', { numFmtId: 0, fontId: 0, fillId: 0, borderId: 0 }),
        ),
        el(
          'cellXfs',
          { count: 1 },
          el('xf', { numFmtId: 0, fontId: 0, fillId: 0, borderId: 0, xfId: 0 }),
        ),
        el('cellStyles', { count: 1 }, el('cellStyle', { name: 'Normal', xfId: 0, builtinId: 0 })),
        el('dxfs', { count: 0 }),
        el('tableStyles', {
          count: 0,
          defaultTableStyle: 'TableStyleMedium2',
          defaultPivotStyle: 'PivotStyleLight16',
        }),
      ),
    );
  }
}
