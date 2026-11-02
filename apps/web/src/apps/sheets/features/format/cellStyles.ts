import type { BorderEdge, BorderStyle, CellStyle, Color, Fill } from '../../shared/model/styles';

/** One style of the Cell Styles gallery: what it sets, and a word for it. */
export interface CellStyleEntry {
  name: string;
  patch: Partial<CellStyle>;
}

export interface CellStyleGroup {
  label: string;
  styles: readonly CellStyleEntry[];
}

const solid = (color: Color): Fill => ({ pattern: 'solid', color });
const edge = (style: BorderStyle, color: Color): BorderEdge => ({ style, color });
const box = (style: BorderStyle, color: Color) => ({
  borderTop: edge(style, color),
  borderBottom: edge(style, color),
  borderLeft: edge(style, color),
  borderRight: edge(style, color),
});

/** What every named style resets, so one style applied over another doesn't leave any behind. */
const CLEAN: Partial<CellStyle> = {
  fontName: 'Calibri',
  fontSize: 11,
  bold: false,
  italic: false,
  fontColor: null,
  fill: null,
  borderTop: null,
  borderBottom: null,
  borderLeft: null,
  borderRight: null,
  numFmt: 'General',
};

const named = (name: string, patch: Partial<CellStyle> = {}): CellStyleEntry => ({
  name,
  patch: { ...CLEAN, ...patch },
});

/** Accents are theme colours 4 to 9. */
const accent = (index: number, tint?: number): Color =>
  tint === undefined ? { theme: 3 + index } : { theme: 3 + index, tint };

const ACCENTS = [1, 2, 3, 4, 5, 6];

const tinted = (percent: number, tint: number): CellStyleEntry[] =>
  ACCENTS.map((index) =>
    named(`${String(percent)}% - Accent${String(index)}`, {
      fill: solid(accent(index, tint)),
      fontColor: percent === 60 ? '#FFFFFF' : null,
    }),
  );

const HEADING_TEXT: Color = { theme: 3 };

/** The gallery's styles, grouped as in Excel, with the Office theme's looks. */
export const CELL_STYLE_GROUPS: readonly CellStyleGroup[] = [
  {
    label: 'Good, Bad and Neutral',
    styles: [
      named('Normal'),
      named('Bad', { fill: solid('#FFC7CE'), fontColor: '#9C0006' }),
      named('Good', { fill: solid('#C6EFCE'), fontColor: '#006100' }),
      named('Neutral', { fill: solid('#FFEB9C'), fontColor: '#9C5700' }),
    ],
  },
  {
    label: 'Data and Model',
    styles: [
      named('Calculation', {
        fill: solid('#F2F2F2'),
        fontColor: '#FA7D00',
        bold: true,
        ...box('thin', '#7F7F7F'),
      }),
      named('Check Cell', {
        fill: solid('#A5A5A5'),
        fontColor: '#FFFFFF',
        bold: true,
        ...box('double', '#3F3F3F'),
      }),
      named('Explanatory Text', { fontColor: '#7F7F7F', italic: true }),
      named('Input', { fill: solid('#FFCC99'), fontColor: '#3F3F76', ...box('thin', '#7F7F7F') }),
      named('Linked Cell', { fontColor: '#FA7D00', borderBottom: edge('double', '#FF8001') }),
      named('Note', { fill: solid('#FFFFCC'), ...box('thin', '#B2B2B2') }),
      named('Output', {
        fill: solid('#F2F2F2'),
        fontColor: '#3F3F3F',
        bold: true,
        ...box('thin', '#3F3F3F'),
      }),
      named('Warning Text', { fontColor: '#FF0000' }),
    ],
  },
  {
    label: 'Titles and Headings',
    styles: [
      named('Heading 1', {
        fontSize: 15,
        bold: true,
        fontColor: HEADING_TEXT,
        borderBottom: edge('thick', accent(1)),
      }),
      named('Heading 2', {
        fontSize: 13,
        bold: true,
        fontColor: HEADING_TEXT,
        borderBottom: edge('thick', accent(1, 0.5)),
      }),
      named('Heading 3', {
        bold: true,
        fontColor: HEADING_TEXT,
        borderBottom: edge('medium', accent(1, 0.4)),
      }),
      named('Heading 4', { bold: true, fontColor: HEADING_TEXT }),
      named('Title', { fontName: 'Calibri Light', fontSize: 18, fontColor: HEADING_TEXT }),
      named('Total', {
        bold: true,
        borderTop: edge('thin', accent(1)),
        borderBottom: edge('double', accent(1)),
      }),
    ],
  },
  {
    label: 'Themed Cell Styles',
    styles: [
      ...tinted(20, 0.8),
      ...tinted(40, 0.6),
      ...tinted(60, 0.4),
      ...ACCENTS.map((index) =>
        named(`Accent${String(index)}`, { fill: solid(accent(index)), fontColor: '#FFFFFF' }),
      ),
    ],
  },
  {
    label: 'Number Format',
    styles: [
      { name: 'Comma', patch: { numFmt: '_(* #,##0.00_);_(* \\(#,##0.00\\);_(* "-"??_);_(@_)' } },
      { name: 'Comma [0]', patch: { numFmt: '_(* #,##0_);_(* \\(#,##0\\);_(* "-"_);_(@_)' } },
      {
        name: 'Currency',
        patch: { numFmt: '_("$"* #,##0.00_);_("$"* \\(#,##0.00\\);_("$"* "-"??_);_(@_)' },
      },
      {
        name: 'Currency [0]',
        patch: { numFmt: '_("$"* #,##0_);_("$"* \\(#,##0\\);_("$"* "-"_);_(@_)' },
      },
      { name: 'Percent', patch: { numFmt: '0%' } },
    ],
  },
];
