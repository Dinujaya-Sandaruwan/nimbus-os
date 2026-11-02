/** DrawingML's fills, lines, shadows, geometry and text, written out. */
import type {
  BodyProps,
  Bullet,
  Crop,
  ElementBase,
  Fill,
  Geometry,
  LevelStyle,
  LineStyle,
  ParaProps,
  RunProps,
  Shadow,
  Spacing,
  TextBody,
} from '../../shared/model/types';

import { colorXml } from './schemeColors';
import { attrs, emu, esc } from './xml';

/** What a part hands out as it's written: relationships, mostly. */
export interface PartContext {
  /** The relationship id for a picture in the deck. */
  media(id: string): string;
  /** The relationship id for a hyperlink. */
  link(url: string): string;
  /** The relationship id for a new chart part. */
  chart(xml: string, workbook: Uint8Array): string;
  /** The number a shape goes by in this part. */
  shapeId(elementId: string): number;
}

const pct = (fraction: number) => Math.round(fraction * 100000);

/** An angle as DrawingML has it: 60,000ths of a degree, from 0 up to but not including a full turn. */
export const angleXml = (degrees: number): number =>
  Math.round((((degrees % 360) + 360) % 360) * 60000) % 21600000;

export function fillXml(fill: Fill | undefined, ctx: PartContext): string {
  if (!fill) return '';
  switch (fill.type) {
    case 'none':
      return '<a:noFill/>';
    case 'solid':
      return `<a:solidFill>${colorXml(fill.color, fill.alpha)}</a:solidFill>`;
    case 'gradient': {
      const stops = fill.stops.length >= 2 ? fill.stops : [...fill.stops, ...fill.stops];
      const list = stops
        .map((stop) => `<a:gs pos="${pct(stop.pos)}">${colorXml(stop.color, stop.alpha)}</a:gs>`)
        .join('');
      const shade = fill.radial
        ? '<a:path path="circle"><a:fillToRect l="50000" t="50000" r="50000" b="50000"/></a:path>'
        : `<a:lin ang="${angleXml(fill.angle)}" scaled="0"/>`;
      return `<a:gradFill rotWithShape="1"><a:gsLst>${list}</a:gsLst>${shade}</a:gradFill>`;
    }
    case 'picture':
      return (
        `<a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="${ctx.media(fill.media)}"/>` +
        cropXml(fill.crop) +
        (fill.tile
          ? '<a:tile tx="0" ty="0" sx="100000" sy="100000" flip="none" algn="tl"/>'
          : '<a:stretch><a:fillRect/></a:stretch>') +
        '</a:blipFill>'
      );
  }
}

export function cropXml(crop: Crop | undefined): string {
  if (!crop || (!crop.l && !crop.t && !crop.r && !crop.b)) return '<a:srcRect/>';
  return `<a:srcRect${attrs({ l: pct(crop.l), t: pct(crop.t), r: pct(crop.r), b: pct(crop.b) })}/>`;
}

export function lineXml(line: LineStyle | undefined, ctx: PartContext, tag = 'a:ln'): string {
  if (!line) return '';
  const { fill, width, dash, head, tail } = line;
  return (
    `<${tag}${attrs({ w: width === undefined ? undefined : emu(width) })}>` +
    fillXml(fill, ctx) +
    (dash ? `<a:prstDash val="${dash}"/>` : '') +
    (head ? `<a:headEnd type="${head}"/>` : '') +
    (tail ? `<a:tailEnd type="${tail}"/>` : '') +
    `</${tag}>`
  );
}

export function shadowXml(shadow: Shadow | undefined): string {
  if (!shadow) return '';
  const { blur, dist, dir, color, alpha } = shadow;
  return `<a:effectLst><a:outerShdw${attrs({
    blurRad: emu(blur),
    dist: emu(dist),
    dir: angleXml(dir),
    algn: 'ctr',
    rotWithShape: 0,
  })}>${colorXml(color, alpha)}</a:outerShdw></a:effectLst>`;
}

/** ` rot=… flipH=…` and the off and ext of an element's box. */
function boxAttrs(element: ElementBase): string {
  const rot = element.rot ? angleXml(element.rot) : undefined;
  return attrs({
    rot: rot === 0 ? undefined : rot,
    flipH: element.flipH ? true : undefined,
    flipV: element.flipV ? true : undefined,
  });
}

const offExt = (element: ElementBase): string =>
  `<a:off x="${emu(element.x)}" y="${emu(element.y)}"/>` +
  `<a:ext cx="${emu(Math.max(0, element.w))}" cy="${emu(Math.max(0, element.h))}"/>`;

export const xfrmXml = (element: ElementBase): string =>
  `<a:xfrm${boxAttrs(element)}>${offExt(element)}</a:xfrm>`;

/** A group's own transform: its children are already in slide coordinates. */
export const groupXfrmXml = (element: ElementBase): string =>
  `<a:xfrm${boxAttrs(element)}>${offExt(element)}` +
  `<a:chOff x="${emu(element.x)}" y="${emu(element.y)}"/>` +
  `<a:chExt cx="${emu(Math.max(0, element.w))}" cy="${emu(Math.max(0, element.h))}"/></a:xfrm>`;

/** A table's or chart's frame, which is `p:xfrm` rather than `a:xfrm`. */
export const frameXfrmXml = (element: ElementBase): string =>
  `<p:xfrm${boxAttrs(element)}>${offExt(element)}</p:xfrm>`;

/** An SVG path of M, L, C, Q and Z as DrawingML's path commands. */
function pathCommands(d: string): string {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  let out = '';
  let at = 0;
  const pt = () => {
    const x = Math.round(Number(tokens[at++] ?? 0));
    const y = Math.round(Number(tokens[at++] ?? 0));
    return `<a:pt x="${x}" y="${y}"/>`;
  };
  while (at < tokens.length) {
    const command = tokens[at++];
    if (command === 'M') out += `<a:moveTo>${pt()}</a:moveTo>`;
    else if (command === 'L') out += `<a:lnTo>${pt()}</a:lnTo>`;
    else if (command === 'C') out += `<a:cubicBezTo>${pt()}${pt()}${pt()}</a:cubicBezTo>`;
    else if (command === 'Q') out += `<a:quadBezTo>${pt()}${pt()}</a:quadBezTo>`;
    else if (command === 'Z' || command === 'z') out += '<a:close/>';
  }
  return out;
}

export function geomXml(geom: Geometry): string {
  if (geom.prst === 'custom' && geom.paths) {
    const paths = geom.paths
      .map(
        (each) =>
          `<a:path${attrs({
            w: Math.round(each.w),
            h: Math.round(each.h),
            fill: each.fill === 'none' ? 'none' : undefined,
            stroke: each.stroke === false ? false : undefined,
          })}>${pathCommands(each.d)}</a:path>`,
      )
      .join('');
    return (
      '<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/>' +
      `<a:rect l="0" t="0" r="r" b="b"/><a:pathLst>${paths}</a:pathLst></a:custGeom>`
    );
  }
  const guides = Object.entries(geom.adj ?? {})
    .map(([name, value]) => `<a:gd name="${esc(name)}" fmla="val ${Math.round(value)}"/>`)
    .join('');
  return `<a:prstGeom prst="${esc(geom.prst === 'custom' ? 'rect' : geom.prst)}"><a:avLst>${guides}</a:avLst></a:prstGeom>`;
}

// Text.

function spacingXml(tag: string, spacing: Spacing | undefined): string {
  if (!spacing) return '';
  return 'pct' in spacing
    ? `<a:${tag}><a:spcPct val="${Math.round(spacing.pct * 1000)}"/></a:${tag}>`
    : `<a:${tag}><a:spcPts val="${Math.round(spacing.pts * 100)}"/></a:${tag}>`;
}

function bulletXml(bullet: Bullet | undefined): string {
  if (!bullet) return '';
  if (bullet.type === 'none') return '<a:buNone/>';
  if (bullet.type === 'num')
    return `<a:buAutoNum${attrs({ type: bullet.scheme, startAt: bullet.start })}/>`;
  return (
    (bullet.color ? `<a:buClr>${colorXml(bullet.color)}</a:buClr>` : '') +
    (bullet.size ? `<a:buSzPct val="${Math.round(bullet.size * 1000)}"/>` : '') +
    (bullet.font ? `<a:buFont typeface="${esc(bullet.font)}"/>` : '') +
    `<a:buChar char="${esc(bullet.char)}"/>`
  );
}

function paraAttrs(props: ParaProps): Record<string, string | number | undefined> {
  return {
    marL: props.marL === undefined ? undefined : emu(props.marL),
    indent: props.indent === undefined ? undefined : emu(props.indent),
    algn: props.align,
  };
}

function paraChildren(props: ParaProps): string {
  return (
    spacingXml('lnSpc', props.lineSpacing) +
    spacingXml('spcBef', props.spaceBefore) +
    spacingXml('spcAft', props.spaceAfter) +
    bulletXml(props.bullet)
  );
}

function runAttrs(props: RunProps): string {
  return attrs({
    sz: props.size === undefined ? undefined : Math.round(props.size * 100),
    b: props.bold,
    i: props.italic,
    u: props.underline === undefined ? undefined : props.underline ? 'sng' : 'none',
    strike: props.strike === undefined ? undefined : props.strike ? 'sngStrike' : 'noStrike',
    baseline: props.baseline === undefined ? undefined : Math.round(props.baseline * 1000),
  });
}

function runChildren(props: RunProps, ctx: PartContext): string {
  return (
    (props.color ? `<a:solidFill>${colorXml(props.color)}</a:solidFill>` : '') +
    (props.highlight ? `<a:highlight>${colorXml(props.highlight)}</a:highlight>` : '') +
    (props.font ? `<a:latin typeface="${esc(props.font)}"/>` : '') +
    (props.link ? `<a:hlinkClick r:id="${ctx.link(props.link)}"/>` : '')
  );
}

function runPropsXml(tag: string, props: RunProps | undefined, ctx: PartContext): string {
  const children = props ? runChildren(props, ctx) : '';
  const own = props ? runAttrs(props) : '';
  return `<a:${tag} lang="en-US"${own}${tag === 'rPr' || tag === 'endParaRPr' ? ' dirty="0"' : ''}${children ? `>${children}</a:${tag}>` : '/>'}`;
}

export function levelStylesXml(
  levels: readonly LevelStyle[] | undefined,
  ctx: PartContext,
): string {
  if (!levels) return '';
  return levels
    .map((style, index) => {
      const tag = `a:lvl${index + 1}pPr`;
      const inner = paraChildren(style);
      const run = runChildren(style, ctx);
      const own = runAttrs(style);
      const def = run || own ? `<a:defRPr${own}>${run}</a:defRPr>` : '';
      return `<${tag}${attrs(paraAttrs(style))}>${inner}${def}</${tag}>`;
    })
    .join('');
}

const FIELD_ID = '{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}';

export function bodyXml(tag: string, text: TextBody | undefined, ctx: PartContext): string {
  const paras = text?.paras.length ? text.paras : [{ runs: [] }];
  const list = text?.list
    ? `<a:lstStyle>${levelStylesXml(text.list, ctx)}</a:lstStyle>`
    : '<a:lstStyle/>';
  return `<${tag}>${bodyPropsXml(text?.body)}${list}${paras
    .map((para) => {
      const props: ParaProps & { level?: number } = para;
      const pAttrs = attrs({
        ...paraAttrs(props),
        lvl: props.level === 0 ? undefined : props.level,
      });
      const children = paraChildren(props);
      const pPr = pAttrs || children ? `<a:pPr${pAttrs}>${children}</a:pPr>` : '';
      const runs = para.runs
        .map((run) => {
          if (run.field)
            return `<a:fld id="${FIELD_ID}" type="${esc(run.field)}">${runPropsXml('rPr', run, ctx)}<a:t>${esc(run.text)}</a:t></a:fld>`;
          const pieces = run.text.split('\n');
          return pieces
            .map(
              (piece, index) =>
                (index > 0 ? `<a:br>${runPropsXml('rPr', run, ctx)}</a:br>` : '') +
                (piece ? `<a:r>${runPropsXml('rPr', run, ctx)}<a:t>${esc(piece)}</a:t></a:r>` : ''),
            )
            .join('');
        })
        .join('');
      const end = 'end' in para ? para.end : undefined;
      return `<a:p>${pPr}${runs}${runPropsXml('endParaRPr', end, ctx)}</a:p>`;
    })
    .join('')}</${tag}>`;
}

export function bodyPropsXml(body: BodyProps | undefined): string {
  if (!body) return '<a:bodyPr/>';
  const { insets, wrap, anchor, vert, autofit, fontScale, lineReduction } = body;
  const own = attrs({
    vert,
    wrap: wrap === undefined ? undefined : wrap ? 'square' : 'none',
    lIns: insets ? emu(insets.l) : undefined,
    tIns: insets ? emu(insets.t) : undefined,
    rIns: insets ? emu(insets.r) : undefined,
    bIns: insets ? emu(insets.b) : undefined,
    anchor,
  });
  let fit = '';
  if (autofit === 'none') fit = '<a:noAutofit/>';
  else if (autofit === 'resize') fit = '<a:spAutoFit/>';
  else if (autofit === 'shrink')
    fit = `<a:normAutofit${attrs({
      fontScale: fontScale === undefined || fontScale >= 1 ? undefined : pct(fontScale),
      lnSpcReduction: lineReduction ? pct(lineReduction) : undefined,
    })}/>`;
  return fit ? `<a:bodyPr${own}>${fit}</a:bodyPr>` : `<a:bodyPr${own}/>`;
}
