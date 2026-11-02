import type {
  ParaProps,
  RunProps,
  StyleDef,
  Styles,
  TableBorders,
  TableRegion,
  TableRegionProps,
  TabStop,
} from './types';

/**
 * Works out the formatting a style gives, following `basedOn` back to the
 * document defaults, as Word does. Later layers override earlier ones
 * property by property; tab stops add up, and a stop marked `clear`
 * removes the inherited one at the same position.
 */

export function mergeTabs(
  base: TabStop[] | undefined,
  over: TabStop[] | undefined,
): TabStop[] | undefined {
  if (!over) return base;
  const byPos = new Map<number, TabStop>();
  for (const tab of base ?? []) byPos.set(Math.round(tab.pos * 10), tab);
  for (const tab of over) {
    const key = Math.round(tab.pos * 10);
    if (tab.clear) byPos.delete(key);
    else byPos.set(key, tab);
  }
  return [...byPos.values()].sort((a, b) => a.pos - b.pos);
}

/** Drops undefined values so spreading doesn't erase inherited ones. */
function defined<T extends object>(props: T | undefined): Partial<T> {
  const out: Partial<T> = {};
  if (!props) return out;
  for (const key of Object.keys(props) as (keyof T)[]) {
    if (props[key] !== undefined) out[key] = props[key];
  }
  return out;
}

export function mergePara(base: ParaProps, over: ParaProps | undefined): ParaProps {
  if (!over) return base;
  const merged: ParaProps = { ...base, ...defined(over) };
  const tabs = mergeTabs(base.tabs, over.tabs);
  if (tabs) merged.tabs = tabs;
  if (over.borders) merged.borders = { ...base.borders, ...defined(over.borders) };
  return merged;
}

export function mergeRun(base: RunProps, over: RunProps | undefined): RunProps {
  return over ? { ...base, ...defined(over) } : base;
}

/** A style and the styles it is based on, the style itself first. */
export function styleChain(styles: Styles, id: string | undefined): StyleDef[] {
  const chain: StyleDef[] = [];
  const seen = new Set<string>();
  let current = id ? styles.byId[id] : undefined;
  while (current && !seen.has(current.id)) {
    chain.push(current);
    seen.add(current.id);
    current = current.basedOn ? styles.byId[current.basedOn] : undefined;
  }
  return chain;
}

export interface ResolvedParagraph {
  para: ParaProps;
  run: RunProps;
}

/** Formatting of a paragraph style, from the document defaults up. */
export function resolveParagraphStyle(styles: Styles, id: string | undefined): ResolvedParagraph {
  let para = { ...styles.defaults.para };
  let run = { ...styles.defaults.run };
  let chain = styleChain(styles, id ?? 'Normal');
  if (chain[0]?.type !== 'paragraph') chain = styleChain(styles, 'Normal');
  for (const style of chain.reverse()) {
    para = mergePara(para, style.para);
    run = mergeRun(run, style.run);
  }
  return { para, run };
}

export interface ResolvedTable {
  /** Formatting the style gives the paragraphs in its cells. */
  para: ParaProps;
  run: RunProps;
  borders: TableBorders;
  shading?: string;
}

/**
 * The whole-table formatting of a table style and the styles it is based
 * on: its own paragraph and run formatting with its whole-table region's
 * on top, and the borders side by side.
 */
export function resolveTableStyle(styles: Styles, id: string): ResolvedTable {
  const resolved: ResolvedTable = { para: {}, run: {}, borders: {} };
  const chain = styleChain(styles, id).filter((style) => style.type === 'table');
  for (const style of chain.reverse()) {
    const whole = style.table?.wholeTable;
    resolved.para = mergePara(mergePara(resolved.para, style.para), whole?.para);
    resolved.run = mergeRun(mergeRun(resolved.run, style.run), whole?.run);
    if (whole?.borders) resolved.borders = { ...resolved.borders, ...defined(whole.borders) };
    if (whole?.shading) resolved.shading = whole.shading;
  }
  return resolved;
}

/** A table style's formatting of one region, such as its header row, from the styles it's based on up. */
export function resolveTableRegion(
  styles: Styles,
  id: string,
  region: Exclude<TableRegion, 'wholeTable'>,
): TableRegionProps | null {
  const parts = styleChain(styles, id)
    .filter((style) => style.type === 'table')
    .reverse()
    .flatMap((style) => style.table?.[region] ?? []);
  return parts.length
    ? parts.reduce<TableRegionProps>(
        (out, part) => ({
          para: mergePara(out.para ?? {}, part.para),
          run: mergeRun(out.run ?? {}, part.run),
          borders: { ...out.borders, ...defined(part.borders ?? {}) },
          shading: part.shading ?? out.shading,
        }),
        {},
      )
    : null;
}

/** Run formatting a character style adds on top of its paragraph. */
export function resolveCharacterStyle(styles: Styles, id: string | undefined): RunProps {
  let run: RunProps = {};
  const chain = styleChain(styles, id).filter((style) => style.type === 'character');
  for (const style of chain.reverse()) run = mergeRun(run, style.run);
  return run;
}

/** The full formatting of a run: defaults, paragraph style, character style, direct. */
export function resolveRun(
  styles: Styles,
  paragraphStyle: string | undefined,
  characterStyle: string | undefined,
  direct: RunProps,
): RunProps {
  const { run } = resolveParagraphStyle(styles, paragraphStyle);
  return mergeRun(mergeRun(run, resolveCharacterStyle(styles, characterStyle)), direct);
}

/** The style Enter gives the next paragraph. */
export function nextStyle(styles: Styles, id: string): string {
  const style = styles.byId[id];
  if (!style?.next || !styles.byId[style.next]) return id in styles.byId ? id : 'Normal';
  return style.next;
}

/** The name Word shows for a style ("heading 1" is shown as "Heading 1"). */
export function displayName(style: StyleDef): string {
  const builtIn: Record<string, string> = {
    caption: 'Caption',
    header: 'Header',
    footer: 'Footer',
    'footnote text': 'Footnote Text',
    'endnote text': 'Endnote Text',
    'annotation text': 'Comment Text',
    'table of figures': 'Table of Figures',
    'footnote reference': 'Footnote Reference',
    'endnote reference': 'Endnote Reference',
    'annotation reference': 'Comment Reference',
  };
  if (style.name in builtIn) return builtIn[style.name] ?? style.name;
  return style.name.replace(/^(heading|toc|index) (\d)$/i, (_, word: string, n: string) =>
    word.toLowerCase() === 'toc'
      ? `TOC ${n}`
      : `${word[0]?.toUpperCase() ?? ''}${word.slice(1)} ${n}`,
  );
}

/** Styles for the gallery, in Word's order. */
export function quickStyles(styles: Styles, used: ReadonlySet<string> = new Set()): StyleDef[] {
  return Object.values(styles.byId)
    .filter((style) => style.quick && (!style.unhideWhenUsed || used.has(style.id) || style.custom))
    .sort(
      (a, b) =>
        (a.priority ?? 99) - (b.priority ?? 99) || displayName(a).localeCompare(displayName(b)),
    );
}

/** Heading level (1–9) of a paragraph style, or 0 for body text. */
export function headingLevel(styles: Styles, id: string | undefined, direct?: ParaProps): number {
  const level = direct?.outlineLevel ?? resolveParagraphStyle(styles, id).para.outlineLevel;
  return level !== undefined && level < 9 ? level + 1 : 0;
}
