/** Text bodies: paragraphs, runs and the level styles they inherit. */
import type {
  Align,
  BodyProps,
  Bullet,
  LevelStyle,
  Para,
  ParaProps,
  Run,
  RunProps,
  Spacing,
  TextBody,
} from '../../shared/model/types';

import type { PartReader } from './readContext';
import { readColor } from './schemeColors';
import { attr, boolAttr, kid, kids, numAttr, points, relAttr } from './xml';

function spacing(el: Element | null): Spacing | undefined {
  const pct = numAttr(kid(el, 'spcPct'), 'val');
  if (pct !== undefined) return { pct: pct / 1000 };
  const pts = numAttr(kid(el, 'spcPts'), 'val');
  if (pts !== undefined) return { pts: pts / 100 };
  return undefined;
}

function bullet(pPr: Element, part: PartReader): Bullet | undefined {
  if (kid(pPr, 'buNone')) return { type: 'none' };
  const number = kid(pPr, 'buAutoNum');
  if (number) {
    const start = numAttr(number, 'startAt');
    return {
      type: 'num',
      scheme: attr(number, 'type') ?? 'arabicPeriod',
      ...(start === undefined ? {} : { start }),
    };
  }
  const char = kid(pPr, 'buChar');
  if (char) {
    const font = attr(kid(pPr, 'buFont'), 'typeface');
    const color = readColor(kid(pPr, 'buClr'), part.clrMap)?.color;
    const size = numAttr(kid(pPr, 'buSzPct'), 'val');
    return {
      type: 'char',
      char: attr(char, 'char') ?? '•',
      ...(font ? { font } : {}),
      ...(color ? { color } : {}),
      ...(size === undefined ? {} : { size: size / 1000 }),
    };
  }
  if (kid(pPr, 'buBlip')) return { type: 'char', char: '•' };
  return undefined;
}

const ALIGN: Record<string, Align> = {
  l: 'l',
  ctr: 'ctr',
  r: 'r',
  just: 'just',
  justLow: 'just',
  dist: 'just',
  thaiDist: 'just',
};

function paraProps(pPr: Element | null, part: PartReader): ParaProps {
  if (!pPr) return {};
  const out: ParaProps = {};
  const marL = numAttr(pPr, 'marL');
  if (marL !== undefined) out.marL = points(marL);
  const indent = numAttr(pPr, 'indent');
  if (indent !== undefined) out.indent = points(indent);
  const align = ALIGN[attr(pPr, 'algn') ?? ''];
  if (align) out.align = align;
  const line = spacing(kid(pPr, 'lnSpc'));
  if (line) out.lineSpacing = line;
  const before = spacing(kid(pPr, 'spcBef'));
  if (before) out.spaceBefore = before;
  const after = spacing(kid(pPr, 'spcAft'));
  if (after) out.spaceAfter = after;
  const mark = bullet(pPr, part);
  if (mark) out.bullet = mark;
  return out;
}

function runProps(rPr: Element | null, part: PartReader): RunProps {
  if (!rPr) return {};
  const out: RunProps = {};
  const size = numAttr(rPr, 'sz');
  if (size !== undefined) out.size = size / 100;
  const bold = boolAttr(rPr, 'b');
  if (bold !== undefined) out.bold = bold;
  const italic = boolAttr(rPr, 'i');
  if (italic !== undefined) out.italic = italic;
  const underline = attr(rPr, 'u');
  if (underline !== undefined) out.underline = underline !== 'none';
  const strike = attr(rPr, 'strike');
  if (strike !== undefined) out.strike = strike !== 'noStrike';
  const baseline = numAttr(rPr, 'baseline');
  if (baseline) out.baseline = baseline / 1000;
  const solid = kid(rPr, 'solidFill');
  const gradient = kid(kid(rPr, 'gradFill'), 'gsLst');
  const color = solid
    ? readColor(solid, part.clrMap)
    : gradient
      ? readColor(kids(gradient, 'gs')[0], part.clrMap)
      : null;
  if (color) out.color = color.color;
  const highlight = readColor(kid(rPr, 'highlight'), part.clrMap);
  if (highlight) out.highlight = highlight.color;
  const font = attr(kid(rPr, 'latin'), 'typeface');
  if (font) out.font = font;
  const linkId = relAttr(kid(rPr, 'hlinkClick'), 'id');
  const rel = linkId ? part.rels.get(linkId) : undefined;
  if (rel?.external) out.link = rel.target;
  return out;
}

export function readLevels(list: Element | null, part: PartReader): LevelStyle[] | undefined {
  if (!list) return undefined;
  const out: LevelStyle[] = [];
  let any = false as boolean;
  for (let level = 1; level <= 9; level++) {
    const el = kid(list, `lvl${level}pPr`);
    if (el) any = true;
    out.push(el ? { ...paraProps(el, part), ...runProps(kid(el, 'defRPr'), part) } : {});
  }
  return any ? out : undefined;
}

function readBodyProps(el: Element | null): BodyProps {
  const out: BodyProps = {};
  if (!el) return out;
  const anchor = attr(el, 'anchor');
  if (anchor === 't' || anchor === 'ctr' || anchor === 'b') out.anchor = anchor;
  if (['lIns', 'tIns', 'rIns', 'bIns'].some((name) => attr(el, name) !== undefined)) {
    const inset = (name: string, fallback: number) => {
      const value = numAttr(el, name);
      return value === undefined ? fallback : points(value);
    };
    out.insets = {
      l: inset('lIns', 7.2),
      t: inset('tIns', 3.6),
      r: inset('rIns', 7.2),
      b: inset('bIns', 3.6),
    };
  }
  const wrap = attr(el, 'wrap');
  if (wrap) out.wrap = wrap !== 'none';
  const vert = attr(el, 'vert');
  if (vert && vert !== 'horz') out.vert = vert;
  if (kid(el, 'noAutofit')) out.autofit = 'none';
  else if (kid(el, 'spAutoFit')) out.autofit = 'resize';
  const shrink = kid(el, 'normAutofit');
  if (shrink) {
    out.autofit = 'shrink';
    const scale = numAttr(shrink, 'fontScale');
    if (scale !== undefined) out.fontScale = scale / 100000;
    const reduction = numAttr(shrink, 'lnSpcReduction');
    if (reduction !== undefined) out.lineReduction = reduction / 100000;
  }
  return out;
}

function readPara(el: Element, part: PartReader): Para {
  const pPr = kid(el, 'pPr');
  const para: Para = { ...paraProps(pPr, part), runs: [] };
  const level = numAttr(pPr, 'lvl');
  if (level) para.level = level;
  const push = (run: Run) => {
    para.runs.push(run);
  };
  for (const child of kids(el)) {
    if (child.localName === 'r')
      push({ ...runProps(kid(child, 'rPr'), part), text: kid(child, 't')?.textContent ?? '' });
    else if (child.localName === 'br') push({ ...runProps(kid(child, 'rPr'), part), text: '\n' });
    else if (child.localName === 'fld') {
      const field = attr(child, 'type');
      push({
        ...runProps(kid(child, 'rPr'), part),
        text: kid(child, 't')?.textContent ?? '',
        ...(field ? { field } : {}),
      });
    }
  }
  const end = kid(el, 'endParaRPr');
  if (end) {
    const props = runProps(end, part);
    if (Object.keys(props).length) para.end = props;
  }
  return para;
}

export function readTextBody(el: Element | null, part: PartReader): TextBody | undefined {
  if (!el) return undefined;
  const list = readLevels(kid(el, 'lstStyle'), part);
  const paras = kids(el, 'p').map((para) => readPara(para, part));
  return {
    body: readBodyProps(kid(el, 'bodyPr')),
    ...(list ? { list } : {}),
    paras: paras.length ? paras : [{ runs: [] }],
  };
}

/** Plain text of a body, a line to each paragraph, for speaker notes. */
export function plainText(el: Element | null): string {
  return kids(el, 'p')
    .map((para) =>
      kids(para)
        .map((child) => {
          if (child.localName === 'r' || child.localName === 'fld')
            return kid(child, 't')?.textContent ?? '';
          return child.localName === 'br' ? '\n' : '';
        })
        .join(''),
    )
    .join('\n');
}
