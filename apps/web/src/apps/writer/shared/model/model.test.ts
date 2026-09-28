import { DOMParser, DOMSerializer, Fragment } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';

import {
  colorLabel,
  contrastText,
  highlightLabel,
  paletteShades,
  resolveColor,
  shadeHex,
} from './color';
import { colorCss, paraDeclarations, runDeclarations, styleSheet } from './css';
import { createDocument, docAttrs, paragraph } from './document';
import { fontStack, resolveFont } from './fonts';
import { mathMarkup } from './math';
import {
  addList,
  bulletLevels,
  formatNumber,
  ListCounter,
  numberLevels,
  outlineLevels,
  restartList,
  emptyNumbering,
} from './numbering';
import { defaultPageSetup, paperOf, withOrientation } from './page';
import {
  headingLevel,
  mergeTabs,
  nextStyle,
  quickStyles,
  resolveParagraphStyle,
  resolveTableStyle,
  resolveRun,
  displayName,
} from './resolve';
import { cssColorToHex, cssSizeToPt, plainText, schema } from './schema';
import { directRun, patchMarks } from './runs';
import { defaultStyles } from './styles';
import { OFFICE_THEME } from './theme';
import { formatLength, parseLength, ptToTwips, twipsToPt } from './units';

describe('units', () => {
  it('converts between points, twips and the units people type', () => {
    expect(twipsToPt(1440)).toBe(72);
    expect(ptToTwips(12.5)).toBe(250);
    expect(formatLength(72, 'in')).toBe('1"');
    expect(formatLength(72, 'cm')).toBe('2.54 cm');
    expect(parseLength('2.54 cm', 'in')).toBeCloseTo(72);
    expect(parseLength('1.5', 'in')).toBe(108);
    expect(parseLength('12pt', 'cm')).toBe(12);
    expect(parseLength('1,5"', 'cm')).toBe(108);
    expect(parseLength('abc', 'in')).toBeNull();
  });
});

describe('colours', () => {
  it('shades theme colours the way Office does', () => {
    expect(resolveColor('accent1', OFFICE_THEME)).toBe('#4472c4');
    expect(resolveColor('accent1-25', OFFICE_THEME)).toBe('#2f5597');
    expect(resolveColor('accent1+40', OFFICE_THEME)).toBe('#8faadc');
    expect(resolveColor('text1+15', OFFICE_THEME)).toBe('#262626');
    expect(resolveColor('auto', OFFICE_THEME)).toBeNull();
    expect(resolveColor('#ABC', OFFICE_THEME)).toBe('#aabbcc');
    expect(shadeHex('#ffffff', -50)).toBe('#808080');
  });

  it('offers darker shades of white and lighter shades of black', () => {
    expect(paletteShades('background1', OFFICE_THEME)[0]).toBeLessThan(0);
    expect(paletteShades('text1', OFFICE_THEME)[0]).toBeGreaterThan(0);
    expect(paletteShades('accent1', OFFICE_THEME)).toEqual([80, 60, 40, -25, -50]);
  });

  it('names colours as the palette ScreenTips do', () => {
    expect(colorLabel('accent1+40')).toBe('Accent 1, Lighter 40%');
    expect(colorLabel('background1-5')).toBe('Background 1, Darker 5%');
    expect(colorLabel('#FF0000')).toBe('Red');
    expect(colorLabel('#123456')).toBe('RGB(18, 52, 86)');
    expect(colorLabel('auto')).toBe('Automatic');
    expect(highlightLabel('darkCyan')).toBe('Teal');
    expect(highlightLabel('yellow')).toBe('Yellow');
  });

  it('picks readable text for a background', () => {
    expect(contrastText('#1f3864')).toBe('#ffffff');
    expect(contrastText('#ffff00')).toBe('#000000');
  });

  it('reads colours and sizes from pasted HTML', () => {
    expect(cssColorToHex('rgb(255, 0, 16)')).toBe('#ff0010');
    expect(cssColorToHex('rgba(0, 0, 0, 0)')).toBeNull();
    expect(cssSizeToPt('16px')).toBe(12);
    expect(cssSizeToPt('1.2em')).toBeNull();
  });
});

describe('fonts', () => {
  it('falls back to the bundled face with the same metrics', () => {
    expect(fontStack('Calibri')).toBe('"Calibri", "Carlito", sans-serif');
    expect(fontStack('Times New Roman')).toBe('"Times New Roman", "Tinos", serif');
    expect(fontStack('Carlito')).toBe('"Carlito", sans-serif');
    expect(fontStack('Fancy Mono')).toBe('"Fancy Mono", "Cousine", monospace');
    expect(resolveFont('+heading', OFFICE_THEME)).toBe('Calibri Light');
  });
});

describe('styles', () => {
  const styles = defaultStyles();

  it('inherits along basedOn from the document defaults', () => {
    const normal = resolveParagraphStyle(styles, 'Normal');
    expect(normal.run).toEqual({ font: '+body', size: 11 });
    expect(normal.para.spaceAfter).toBe(8);
    const h1 = resolveParagraphStyle(styles, 'Heading1');
    expect(h1.run).toMatchObject({ font: '+heading', size: 16, color: 'accent1-25' });
    expect(h1.para).toMatchObject({ spaceBefore: 12, spaceAfter: 0, keepNext: true, line: 1.08 });
    const tocHeading = resolveParagraphStyle(styles, 'TOCHeading');
    expect(tocHeading.run.size).toBe(16);
    expect(tocHeading.para.outlineLevel).toBe(9);
  });

  it('falls back to Normal for unknown or character styles', () => {
    expect(resolveParagraphStyle(styles, 'Missing').run.size).toBe(11);
    expect(resolveParagraphStyle(styles, 'Strong').run.bold).toBeUndefined();
  });

  it('layers character styles and direct formatting over the paragraph', () => {
    expect(resolveRun(styles, 'Heading1', 'Strong', { size: 20 })).toMatchObject({
      bold: true,
      size: 20,
      color: 'accent1-25',
    });
  });

  it('pairs each linked paragraph style with a character style', () => {
    expect(styles.byId.Heading1Char).toMatchObject({
      type: 'character',
      name: 'Heading 1 Char',
      link: 'Heading1',
    });
  });

  it('lists the gallery in Word order, showing Heading 3 once it is used', () => {
    const names = quickStyles(styles).map(displayName);
    expect(names.slice(0, 6)).toEqual([
      'Normal',
      'No Spacing',
      'Heading 1',
      'Heading 2',
      'Title',
      'Subtitle',
    ]);
    expect(names).not.toContain('Heading 3');
    expect(quickStyles(styles, new Set(['Heading3'])).map(displayName)).toContain('Heading 3');
  });

  it('knows the next style and heading levels', () => {
    expect(nextStyle(styles, 'Heading1')).toBe('Normal');
    expect(nextStyle(styles, 'ListParagraph')).toBe('ListParagraph');
    expect(headingLevel(styles, 'Heading2')).toBe(2);
    expect(headingLevel(styles, 'Normal')).toBe(0);
    expect(headingLevel(styles, 'Normal', { outlineLevel: 0 })).toBe(1);
  });

  it('merges tab stops and clears inherited ones', () => {
    const base = [
      { pos: 36, align: 'left' as const, leader: 'none' as const },
      { pos: 72, align: 'left' as const, leader: 'none' as const },
    ];
    const merged = mergeTabs(base, [
      { pos: 72, align: 'left', leader: 'none', clear: true },
      { pos: 50, align: 'right', leader: 'dot' },
    ]);
    expect(merged?.map((tab) => tab.pos)).toEqual([36, 50]);
  });
});

describe('css', () => {
  it('turns theme colours into variables with the Office colour as a fallback', () => {
    expect(colorCss('accent1+40')).toBe('var(--wc-accent1-l40, #8faadc)');
    expect(colorCss('#123456')).toBe('#123456');
    expect(colorCss('auto')).toBeNull();
  });

  it('writes paragraph and run formatting in points', () => {
    expect(
      paraDeclarations({
        indentLeft: 36,
        indentFirst: -18,
        align: 'center',
        line: 2,
        lineRule: 'auto',
      }),
    ).toMatchObject({
      'margin-left': '36pt',
      'text-indent': '-18pt',
      'text-align': 'center',
      'line-height': 'calc(var(--w-single, var(--w-single-minor)) * 2)',
    });
    expect(
      runDeclarations({ bold: false, underline: 'double', strike: true, font: '+heading' }),
    ).toMatchObject({
      'font-weight': '400',
      'text-decoration-line': 'underline line-through',
      'text-decoration-style': 'double',
      'font-family': 'var(--wf-major)',
    });
  });

  it('writes a scoped rule per style', () => {
    const css = styleSheet(defaultStyles(), '.doc');
    expect(css).toContain('.doc .w-p[data-style="Heading1"] {');
    expect(css).toContain('.doc [data-cstyle="Strong"] { font-weight: 700; }');
    expect(css).toContain(':has(+ .w-p[data-style="ListParagraph"])');
  });

  it('draws a table style on its cells and Normal paragraphs', () => {
    const css = styleSheet(defaultStyles(), '.doc');
    const grid = '.doc table[data-style="TableGrid"]';
    expect(css).toContain(`${grid} > tbody > tr > :is(td, th) { border-top: 0.5pt solid`);
    expect(css).toContain(`${grid} > tbody > tr:first-child > :is(td, th) { border-top: 0.5pt`);
    expect(css).toContain(`${grid} .w-p[data-style="Normal"] { margin-bottom: 0pt;`);
    expect(css).toContain(
      '.doc table[data-style="TableNormal"] > tbody > tr > :is(td, th) { border-top: none;',
    );
  });

  it('resolves a table style through the styles it is based on', () => {
    const grid = resolveTableStyle(defaultStyles(), 'TableGrid');
    expect(grid.para.spaceAfter).toBe(0);
    expect(grid.borders.insideV?.width).toBe(0.5);
    expect(resolveTableStyle(defaultStyles(), 'TableNormal').borders).toEqual({});
  });
});

describe('numbering', () => {
  it('formats numbers as Word does', () => {
    expect(formatNumber(4, 'upperRoman')).toBe('IV');
    expect(formatNumber(28, 'lowerLetter')).toBe('bb');
    expect(formatNumber(3, 'decimalZero')).toBe('03');
    expect(formatNumber(22, 'ordinal')).toBe('22nd');
    expect(formatNumber(21, 'ordinalText')).toBe('Twenty-first');
    expect(formatNumber(112, 'cardinalText')).toBe('One hundred twelve');
  });

  it('counts levels, resets deeper levels and restarts on request', () => {
    const outline = addList(emptyNumbering(), outlineLevels());
    const counter = new ListCounter(outline.numbering);
    const { numId } = outline;
    const markers = [0, 1, 1, 2, 0, 1].map((level) => counter.next({ numId, level }));
    expect(markers).toEqual(['1.', '1.1.', '1.2.', '1.2.1.', '2.', '2.1.']);

    const restarted = restartList(outline.numbering, numId, 0);
    expect(restarted).not.toBeNull();
    const again = new ListCounter(restarted!.numbering);
    again.next({ numId, level: 0 });
    again.next({ numId, level: 0 });
    expect(again.next({ numId: restarted!.numId, level: 0 })).toBe('1.');
    expect(again.next({ numId, level: 0 })).toBe('2.');
  });

  it('shows bullets and the numbered list pattern', () => {
    const bullets = addList(emptyNumbering(), bulletLevels());
    expect(new ListCounter(bullets.numbering).next({ numId: bullets.numId, level: 1 })).toBe('o');
    const numbers = numberLevels();
    expect(numbers.slice(0, 3).map((lvl) => lvl.format)).toEqual([
      'decimal',
      'lowerLetter',
      'lowerRoman',
    ]);
    expect(numbers[2]?.align).toBe('right');
    expect(new ListCounter(emptyNumbering()).next({ numId: '9', level: 0 })).toBeNull();
  });

  it('shows the levels a legal level counts in Arabic, keeping its own format', () => {
    const [article, section] = numberLevels();
    const levels = [
      { ...article!, format: 'upperRoman' as const, text: 'Article %1.' },
      { ...section!, format: 'decimalZero' as const, text: 'Section %1.%2', legal: true },
    ];
    const list = addList(emptyNumbering(), levels);
    const counter = new ListCounter(list.numbering);
    const { numId } = list;
    const markers = [0, 1, 1, 0, 1].map((level) => counter.next({ numId, level }));
    expect(markers).toEqual([
      'Article I.',
      'Section 1.01',
      'Section 1.02',
      'Article II.',
      'Section 2.01',
    ]);
  });
});

describe('page setup', () => {
  it('uses Letter in the US and A4 elsewhere, with 1" margins', () => {
    expect(paperOf(defaultPageSetup('en-US'))?.id).toBe('letter');
    expect(paperOf(defaultPageSetup('en-GB'))?.id).toBe('a4');
    expect(defaultPageSetup('de-DE').margins.left).toBe(72);
  });

  it('turns the page and its margins', () => {
    const page = {
      ...defaultPageSetup('en-US'),
      margins: { ...defaultPageSetup('en-US').margins, top: 10, left: 20 },
    };
    const landscape = withOrientation(page, 'landscape');
    expect([landscape.width, landscape.height]).toEqual([792, 612]);
    expect(landscape.margins.top).toBe(20);
    expect(withOrientation(landscape, 'portrait').margins).toEqual(page.margins);
  });
});

describe('schema', () => {
  it('creates a blank document for the locale', () => {
    const doc = createDocument({
      locale: 'en-US',
      author: 'Ada',
      now: new Date('2026-01-02T03:04:05.678Z'),
    });
    const attrs = docAttrs(doc);
    expect(attrs.page.width).toBe(612);
    expect(attrs.settings.lang).toBe('en-US');
    expect(attrs.properties).toMatchObject({ creator: 'Ada', created: '2026-01-02T03:04:05Z' });
    expect(attrs.styles.byId.Normal).toBeDefined();
    expect(doc.childCount).toBe(1);
    doc.check();
  });

  it('round-trips formatting through HTML, as copy and paste does', () => {
    const { marks, nodes } = schema;
    const doc = nodes.doc.create(null, [
      nodes.paragraph.create(
        { style: 'Heading1', props: { align: 'center' }, num: { numId: '1', level: 0 } },
        [
          schema.text('Bold', [marks.bold.create(), marks.color.create({ value: 'accent2' })]),
          nodes.tab.create(),
          schema.text('plain', [
            marks.bold.create({ value: false }),
            marks.size.create({ pt: 14 }),
          ]),
          nodes.field.create({ type: 'PAGE', instr: 'PAGE', result: '3' }),
          nodes.footnote.create({
            content: [{ type: 'paragraph', attrs: { style: 'FootnoteText' } }],
          }),
        ],
      ),
      nodes.page_break.create(),
      nodes.table.create(null, [
        nodes.table_row.create({ header: true }, [
          nodes.table_cell.create({ background: '#ff0000' }, [paragraph('cell')]),
        ]),
      ]),
    ]);
    doc.check();
    const dom = DOMSerializer.fromSchema(schema).serializeFragment(doc.content);
    const host = document.createElement('div');
    host.appendChild(dom);
    const parsed = DOMParser.fromSchema(schema).parse(host);
    expect(parsed.content.toJSON()).toEqual(doc.content.toJSON());
    expect(plainText(parsed)).toBe('Bold\tplain3\ncell');
  });

  it('keeps text effects on runs and draws a shadow and a glow together', () => {
    const shadow = { color: '#000000', alpha: 0.4, blur: 4, distance: 3, angle: 45 };
    const glow = { color: 'accent1', alpha: 0.6, size: 8 };
    const textOutline = { width: 0.5, color: 'accent2' };
    const marks = patchMarks([], { shadow, glow, textOutline }, {});
    expect(directRun(marks)).toEqual({ shadow, glow, textOutline });
    expect(patchMarks(marks, { glow: null }, {}).length).toBe(2);
    expect(patchMarks([], { shadow }, { shadow: { ...shadow } })).toEqual([]);

    const doc = schema.nodes.doc.create(null, [
      schema.nodes.paragraph.create(null, schema.text('Art', [...marks])),
    ]);
    const host = document.createElement('div');
    host.appendChild(DOMSerializer.fromSchema(schema).serializeFragment(doc.content));
    expect(DOMParser.fromSchema(schema).parse(host).content.toJSON()).toEqual(doc.content.toJSON());

    const css = runDeclarations({ shadow, glow, textOutline });
    expect(css['--w-shadow']).toBe(
      '2.12pt 2.12pt 4pt color-mix(in srgb, #000000 40%, transparent)',
    );
    expect(css['--w-glow']).toMatch(/^0 0 4pt color-mix\(in srgb, var\(--wc-accent1/);
    expect(css['text-shadow']).toBe(
      'var(--w-shadow, 0 0 transparent), var(--w-glow, 0 0 transparent)',
    );
    expect(css['-webkit-text-stroke']).toMatch(/^0\.5pt var\(--wc-accent2/);
  });

  it('keeps equations as LaTeX and draws them as MathML', () => {
    const { equation, paragraph: para } = schema.nodes;
    const doc = schema.nodes.doc.create(null, [
      para.create(null, [schema.text('So '), equation.create({ latex: 'x^2' }), equation.create()]),
    ]);
    const host = document.createElement('div');
    host.appendChild(DOMSerializer.fromSchema(schema).serializeFragment(doc.content));
    expect(host.querySelector('.w-eq math msup')).not.toBeNull();
    expect(host.querySelectorAll('.w-eq')[1]?.textContent).toBe('Type equation here.');
    expect(DOMParser.fromSchema(schema).parse(host).content.toJSON()).toEqual(doc.content.toJSON());
    expect(plainText(doc)).toBe('So x^2');
    expect(mathMarkup('r^')).toContain('>r^</mtext>');
    expect(mathMarkup('<b>^')).toContain('&lt;b&gt;^');

    const pasted = document.createElement('div');
    pasted.innerHTML =
      '<p>Area <math><semantics><mi>r</mi><annotation encoding="application/x-tex">r</annotation></semantics></math> <math><mi>q</mi></math></p>';
    const parsed = DOMParser.fromSchema(schema).parse(pasted);
    expect(parsed.firstChild?.child(1).attrs).toEqual({ latex: 'r' });
    expect(parsed.firstChild?.childCount).toBe(3);
  });

  it('draws automatic colour as the page text colour, not the style colour', () => {
    const text = schema.text('auto', [schema.marks.color.create({ value: 'auto' })]);
    const host = document.createElement('div');
    host.appendChild(DOMSerializer.fromSchema(schema).serializeFragment(Fragment.from(text)));
    expect(host.querySelector('[data-color]')?.getAttribute('style')).toBe(
      'color: var(--w-auto-color, #000);',
    );
  });

  it('reads formatting from other programs', () => {
    const host = document.createElement('div');
    host.innerHTML =
      '<h2 style="text-align:center">Title</h2><p><b style="font-weight:normal"><span style="font-size:16px;color:rgb(255,0,0)">red</span></b> <u>under</u><sup>2</sup></p>';
    const parsed = DOMParser.fromSchema(schema).parse(host);
    const [heading, body] = [parsed.child(0), parsed.child(1)];
    expect(heading.attrs).toMatchObject({ style: 'Heading2', props: { align: 'center' } });
    const red = body.child(0);
    expect(red.marks.map((mark) => mark.type.name).sort()).toEqual(['color', 'size']);
    expect(body.child(2).marks[0]?.type.name).toBe('underline');
    expect(body.child(3).marks[0]?.attrs).toEqual({ value: 'superscript' });
  });
});
