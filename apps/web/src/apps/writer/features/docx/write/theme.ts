import type { Theme, ThemeColors } from '../../../shared/model/types';
import { wordHex } from '../color';
import { el, part } from '../xml';

/**
 * `theme1.xml`: the theme's colours and fonts, which theme colours and
 * `+body`/`+heading` fonts resolve against. The line, fill and effect
 * styles aren't Writer's to change, so they're Office's plain ones, which
 * Word requires be there.
 */

const SLOTS: (keyof ThemeColors)[] = [
  'dk1',
  'lt1',
  'dk2',
  'lt2',
  'accent1',
  'accent2',
  'accent3',
  'accent4',
  'accent5',
  'accent6',
  'hlink',
  'folHlink',
];

const phClr = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
const line = (width: number) =>
  `<a:ln w="${String(width)}" cap="flat" cmpd="sng" algn="ctr">${phClr}<a:prstDash val="solid"/><a:miter lim="800000"/></a:ln>`;

const FORMATS = [
  '<a:fmtScheme name="Office">',
  `<a:fillStyleLst>${phClr}${phClr}${phClr}</a:fillStyleLst>`,
  `<a:lnStyleLst>${line(6350)}${line(12700)}${line(19050)}</a:lnStyleLst>`,
  '<a:effectStyleLst>',
  '<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3),
  '</a:effectStyleLst>',
  `<a:bgFillStyleLst>${phClr}${phClr}${phClr}</a:bgFillStyleLst>`,
  '</a:fmtScheme>',
].join('');

const font = (name: string, typeface: string) =>
  el(
    name,
    {},
    el('a:latin', { typeface }),
    el('a:ea', { typeface: '' }),
    el('a:cs', { typeface: '' }),
  );

export function themePart(theme: Theme): string {
  return part(
    el(
      'a:theme',
      {
        'xmlns:a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
        name: theme.name,
      },
      el(
        'a:themeElements',
        {},
        el(
          'a:clrScheme',
          { name: theme.name },
          SLOTS.map((slot) =>
            el(`a:${slot}`, {}, el('a:srgbClr', { val: wordHex(theme.colors[slot]) })),
          ),
        ),
        el(
          'a:fontScheme',
          { name: theme.name },
          font('a:majorFont', theme.fonts.major),
          font('a:minorFont', theme.fonts.minor),
        ),
        FORMATS,
      ),
      '<a:objectDefaults/><a:extraClrSchemeLst/>',
    ),
  );
}
