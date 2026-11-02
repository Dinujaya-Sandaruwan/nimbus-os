import { defaultPageSetup } from '../../../shared/model/page';
import type {
  DocSettings,
  HeaderKind,
  PageNumberFormat,
  PageSetup,
} from '../../../shared/model/types';
import { roundPt, twipsToPt } from '../../../shared/model/units';
import { attr, childVal, kid, kids, numAttr, onOff } from '../xml';

import { readBorder } from './properties';

/**
 * The section's page (`w:sectPr`) and the document's settings
 * (`settings.xml`). Writer has one section, so the body's last one, the
 * one the document ends in, sets the page.
 */

export interface SectionRefs {
  headers: Partial<Record<HeaderKind, string>>;
  footers: Partial<Record<HeaderKind, string>>;
}

const pt = (twips: number | undefined, fallback: number) =>
  twips === undefined ? fallback : roundPt(twipsToPt(twips));

const PAGE_FORMATS = new Set<string>([
  'decimal',
  'lowerRoman',
  'upperRoman',
  'lowerLetter',
  'upperLetter',
]);

const V_ALIGN = new Set<string>(['top', 'center', 'justify', 'bottom']);

function references(sectPr: Element, name: string): Partial<Record<HeaderKind, string>> {
  const out: Partial<Record<HeaderKind, string>> = {};
  for (const node of kids(sectPr, name)) {
    const kind = attr(node, 'w:type') ?? 'default';
    const id = attr(node, 'r:id');
    if (id && (kind === 'default' || kind === 'first' || kind === 'even')) out[kind] = id;
  }
  return out;
}

export function readSection(
  sectPr: Element | undefined,
  lang: string,
): { page: PageSetup; refs: SectionRefs } {
  const page = defaultPageSetup(lang);
  if (!sectPr) return { page, refs: { headers: {}, footers: {} } };
  const size = kid(sectPr, 'w:pgSz');
  const width = pt(numAttr(size, 'w:w'), page.width);
  const height = pt(numAttr(size, 'w:h'), page.height);
  const mar = kid(sectPr, 'w:pgMar');
  const { margins } = page;
  const cols = kid(sectPr, 'w:cols');
  const pgNum = kid(sectPr, 'w:pgNumType');
  const format = attr(pgNum, 'w:fmt') ?? 'decimal';
  const start = numAttr(pgNum, 'w:start');
  const vAlign = childVal(sectPr, 'w:vAlign') ?? 'top';
  const out: PageSetup = {
    ...page,
    width,
    height,
    orientation:
      attr(size, 'w:orient') === 'landscape' || width > height ? 'landscape' : 'portrait',
    margins: {
      // A negative top or bottom keeps the text there however tall the header grows.
      top: Math.abs(pt(numAttr(mar, 'w:top'), margins.top)),
      bottom: Math.abs(pt(numAttr(mar, 'w:bottom'), margins.bottom)),
      left: pt(numAttr(mar, 'w:left') ?? numAttr(mar, 'w:start'), margins.left),
      right: pt(numAttr(mar, 'w:right') ?? numAttr(mar, 'w:end'), margins.right),
      header: pt(numAttr(mar, 'w:header'), margins.header),
      footer: pt(numAttr(mar, 'w:footer'), margins.footer),
      gutter: pt(numAttr(mar, 'w:gutter'), 0),
    },
    columns: {
      count: Math.max(1, numAttr(cols, 'w:num') ?? 1),
      space: pt(numAttr(cols, 'w:space'), 36),
      separator: ['1', 'true', 'on'].includes(attr(cols, 'w:sep') ?? ''),
    },
    titlePage: onOff(sectPr, 'w:titlePg') ?? false,
    vAlign: V_ALIGN.has(vAlign) ? (vAlign as PageSetup['vAlign']) : 'top',
    pageNumbers: {
      format: PAGE_FORMATS.has(format) ? (format as PageNumberFormat) : 'decimal',
      ...(start !== undefined ? { start } : {}),
    },
  };
  const lines = kid(sectPr, 'w:lnNumType');
  if (lines)
    out.lineNumbers = {
      countBy: numAttr(lines, 'w:countBy') ?? 1,
      restart: attr(lines, 'w:restart') === 'continuous' ? 'continuous' : 'page',
    };
  const pgBorders = kid(sectPr, 'w:pgBorders');
  if (pgBorders) {
    const borders: NonNullable<PageSetup['borders']> = {};
    for (const side of ['top', 'bottom', 'left', 'right'] as const) {
      const border = readBorder(kid(pgBorders, `w:${side}`));
      if (border && border.style !== 'none') borders[side] = border;
    }
    if (Object.keys(borders).length) out.borders = borders;
  }
  return {
    page: out,
    refs: {
      headers: references(sectPr, 'w:headerReference'),
      footers: references(sectPr, 'w:footerReference'),
    },
  };
}

/** What `settings.xml` sets, over the settings Writer starts from. */
export function readSettings(
  doc: Document | null,
  base: DocSettings,
): { settings: DocSettings; mirrorMargins: boolean; evenAndOdd: boolean } {
  const root = doc?.documentElement;
  const protection = kid(root, 'w:documentProtection');
  const enforced = attr(protection, 'w:enforcement');
  const tab = numAttr(kid(root, 'w:defaultTabStop'), 'w:val');
  return {
    settings: {
      ...base,
      trackChanges: onOff(root, 'w:trackRevisions') ?? false,
      readOnly:
        attr(protection, 'w:edit') === 'readOnly' && (enforced === '1' || enforced === 'true'),
      defaultTab: tab ? roundPt(twipsToPt(tab)) : base.defaultTab,
      hyphenation: onOff(root, 'w:autoHyphenation') ?? false,
    },
    mirrorMargins: onOff(root, 'w:mirrorMargins') ?? false,
    evenAndOdd: onOff(root, 'w:evenAndOddHeaders') ?? false,
  };
}
