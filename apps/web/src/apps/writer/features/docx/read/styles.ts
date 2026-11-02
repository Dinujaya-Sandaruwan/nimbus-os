import { defaultStyles, DOC_DEFAULTS } from '../../../shared/model/styles';
import type {
  NumRef,
  StyleDef,
  Styles,
  StyleType,
  TableRegion,
  TableRegionProps,
} from '../../../shared/model/types';
import { attr, childVal, kid, kids, numAttr, onOff } from '../xml';

import { readParagraph, readRun, readShading, readTableBorders } from './properties';

/**
 * `styles.xml` back to Writer's styles: the document's defaults, then its
 * styles over Writer's built-in ones, so a style the file only names
 * still looks as Word's does. A paragraph style's list (as Word numbers
 * headings) is kept aside for the paragraphs wearing it.
 */

const TYPES = new Set<string>(['paragraph', 'character', 'table']);

const REGIONS = new Set<string>([
  'firstRow',
  'lastRow',
  'firstCol',
  'lastCol',
  'band1Horz',
  'band2Horz',
  'band1Vert',
  'band2Vert',
]);

function region(node: Element): TableRegionProps | undefined {
  const tcPr = kid(node, 'w:tcPr');
  const props: TableRegionProps = {};
  const para = readParagraph(kid(node, 'w:pPr')).props;
  const run = readRun(kid(node, 'w:rPr')).run;
  if (Object.keys(para).length) props.para = para;
  if (Object.keys(run).length) props.run = run;
  const shading = readShading(kid(tcPr, 'w:shd'));
  if (shading) props.shading = shading;
  const borders = readTableBorders(kid(tcPr, 'w:tcBorders'));
  if (borders) props.borders = borders;
  return Object.keys(props).length ? props : undefined;
}

function tableRegions(node: Element): StyleDef['table'] {
  const table: Partial<Record<TableRegion, TableRegionProps>> = {};
  // The whole table's text formatting stays the style's own, where Word keeps it too.
  const borders = readTableBorders(kid(kid(node, 'w:tblPr'), 'w:tblBorders'));
  const shading = readShading(kid(kid(node, 'w:tcPr'), 'w:shd'));
  if (borders ?? shading)
    table.wholeTable = { ...(borders ? { borders } : {}), ...(shading ? { shading } : {}) };
  for (const part of kids(node, 'w:tblStylePr')) {
    const type = attr(part, 'w:type') ?? '';
    const props = REGIONS.has(type) ? region(part) : undefined;
    if (props) table[type as TableRegion] = props;
  }
  return Object.keys(table).length ? table : undefined;
}

function readStyle(node: Element, styleLists: Map<string, NumRef>): StyleDef | null {
  const type = attr(node, 'w:type') ?? 'paragraph';
  const id = attr(node, 'w:styleId');
  if (!id || !TYPES.has(type)) return null;
  const def: StyleDef = { id, name: childVal(node, 'w:name') ?? id, type: type as StyleType };
  const basedOn = childVal(node, 'w:basedOn');
  const next = childVal(node, 'w:next');
  const link = childVal(node, 'w:link');
  const priority = numAttr(kid(node, 'w:uiPriority'), 'w:val');
  if (basedOn) def.basedOn = basedOn;
  if (next) def.next = next;
  if (link) def.link = link;
  if (priority !== undefined) def.priority = priority;
  if (onOff(node, 'w:semiHidden')) def.semiHidden = true;
  if (onOff(node, 'w:unhideWhenUsed')) def.unhideWhenUsed = true;
  if (onOff(node, 'w:qFormat')) def.quick = true;
  const custom = attr(node, 'w:customStyle');
  if (custom === '1' || custom === 'true') def.custom = true;

  if (type !== 'character') {
    const para = readParagraph(kid(node, 'w:pPr'));
    if (Object.keys(para.props).length) def.para = para.props;
    if (para.num) styleLists.set(id, para.num);
  }
  const run = readRun(kid(node, 'w:rPr')).run;
  if (Object.keys(run).length) def.run = run;
  if (type === 'table') {
    const table = tableRegions(node);
    if (table) def.table = table;
  }
  return def;
}

/** Word's own defaults when `w:docDefaults` doesn't say: Times New Roman at 10 points. */
function readDefaults(styles: Element): Styles['defaults'] {
  const defaults = kid(styles, 'w:docDefaults');
  if (!defaults) return DOC_DEFAULTS;
  const run = readRun(kid(kid(defaults, 'w:rPrDefault'), 'w:rPr')).run;
  const para = readParagraph(kid(kid(defaults, 'w:pPrDefault'), 'w:pPr')).props;
  return { para, run: { font: 'Times New Roman', size: 10, ...run } };
}

export function readStyles(doc: Document | null, styleLists: Map<string, NumRef>): Styles {
  const builtIn = defaultStyles();
  const root = doc?.documentElement;
  if (!root) return builtIn;
  const byId = { ...builtIn.byId };
  for (const node of kids(root, 'w:style')) {
    const def = readStyle(node, styleLists);
    if (def) byId[def.id] = def;
  }
  return { defaults: readDefaults(root), byId };
}

/** The language `w:docDefaults` spells in, the one Writer checks spelling in. */
export function readLang(doc: Document | null): string | undefined {
  const rPr = kid(kid(kid(doc?.documentElement, 'w:docDefaults'), 'w:rPrDefault'), 'w:rPr');
  return attr(kid(rPr, 'w:lang'), 'w:val') ?? undefined;
}
