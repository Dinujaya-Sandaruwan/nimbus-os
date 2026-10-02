import type { StyleDef, Styles, TableRegion, Theme } from '../../../shared/model/types';
import { el, part, val, xmlns, type Markup } from '../xml';

import { paragraphProperties, runProperties, shading, tableBorders } from './properties';

/**
 * `styles.xml`: the formatting every paragraph starts from, then each
 * style. A table style's regions (the header row, banded rows) are its
 * `w:tblStylePr`s, as Word's Table Design gallery writes them.
 */

/** The styles Word falls back to for each kind when none is named. */
const DEFAULTS = new Set(['Normal', 'DefaultParagraphFont', 'TableNormal', 'NoList']);

const REGIONS: Exclude<TableRegion, 'wholeTable'>[] = [
  'firstRow',
  'lastRow',
  'firstCol',
  'lastCol',
  'band1Vert',
  'band2Vert',
  'band1Horz',
  'band2Horz',
];

const wrap = (name: string, body: string): Markup => body && `<${name}>${body}</${name}>`;

function tableParts(style: StyleDef, theme: Theme): Markup[] {
  const whole = style.table?.wholeTable;
  const banded = !!(style.table?.band1Horz ?? style.table?.band1Vert);
  const regions = REGIONS.map((region) => {
    const props = style.table?.[region];
    if (!props) return null;
    return el(
      'w:tblStylePr',
      { 'w:type': region },
      wrap('w:pPr', paragraphProperties(props.para ?? {}, theme)),
      wrap('w:rPr', runProperties(props.run ?? {}, theme)),
      el('w:tblPr'),
      wrap(
        'w:tcPr',
        [tableBorders('w:tcBorders', props.borders, theme), shading(props.shading, theme)]
          .filter(Boolean)
          .join(''),
      ),
    );
  });
  return [
    el(
      'w:tblPr',
      {},
      banded && val('w:tblStyleRowBandSize', 1),
      banded && val('w:tblStyleColBandSize', 1),
      tableBorders('w:tblBorders', whole?.borders, theme),
      // Word's own cell margins, on the style the others are based on.
      !style.basedOn &&
        el(
          'w:tblCellMar',
          {},
          el('w:left', { 'w:w': 108, 'w:type': 'dxa' }),
          el('w:right', { 'w:w': 108, 'w:type': 'dxa' }),
        ),
    ),
    whole?.shading && wrap('w:tcPr', String(shading(whole.shading, theme))),
    ...regions,
  ];
}

function style(def: StyleDef, theme: Theme): string {
  const whole = def.table?.wholeTable;
  const para = { ...def.para, ...whole?.para };
  const run = { ...def.run, ...whole?.run };
  return el(
    'w:style',
    {
      'w:type': def.type,
      'w:default': DEFAULTS.has(def.id) ? 1 : undefined,
      'w:customStyle': def.custom ? 1 : undefined,
      'w:styleId': def.id,
    },
    val('w:name', def.name),
    def.basedOn && val('w:basedOn', def.basedOn),
    def.next && val('w:next', def.next),
    def.link && val('w:link', def.link),
    def.priority !== undefined && val('w:uiPriority', def.priority),
    def.semiHidden && el('w:semiHidden'),
    def.unhideWhenUsed && el('w:unhideWhenUsed'),
    def.quick && el('w:qFormat'),
    def.type !== 'character' && wrap('w:pPr', paragraphProperties(para, theme)),
    wrap('w:rPr', runProperties(run, theme)),
    def.type === 'table' && tableParts(def, theme),
  );
}

export function stylesPart(styles: Styles, theme: Theme, lang: string): string {
  const defaultRun = runProperties(styles.defaults.run, theme, { lang });
  const defaultPara = paragraphProperties(styles.defaults.para, theme);
  return part(
    el(
      'w:styles',
      { ...xmlns('w', 'r', 'mc', 'w14', 'w15'), 'mc:Ignorable': 'w14 w15' },
      el(
        'w:docDefaults',
        {},
        el('w:rPrDefault', {}, wrap('w:rPr', defaultRun)),
        el('w:pPrDefault', {}, wrap('w:pPr', defaultPara)),
      ),
      Object.values(styles.byId).map((def) => style(def, theme)),
    ),
  );
}
