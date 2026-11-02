/** DrawingML's fills, lines, shadows and geometry, read into the deck's model. */
import type {
  ArrowEnd,
  Crop,
  CustomPath,
  Dash,
  Fill,
  Geometry,
  LineStyle,
  Shadow,
} from '../../shared/model/types';

import type { PartReader } from './readContext';
import { readColor, type ReadColor } from './schemeColors';
import { attr, kid, kids, numAttr, points, relAttr } from './xml';

const FILL_NAMES = ['noFill', 'solidFill', 'gradFill', 'blipFill', 'pattFill'];

export function cropOf(srcRect: Element | null): Crop | undefined {
  if (!srcRect) return undefined;
  const side = (name: string) => (numAttr(srcRect, name) ?? 0) / 100000;
  const crop = { l: side('l'), t: side('t'), r: side('r'), b: side('b') };
  return crop.l || crop.t || crop.r || crop.b ? crop : undefined;
}

export function fillFromElement(
  el: Element,
  part: PartReader,
  placeholder?: ReadColor,
): Fill | undefined {
  switch (el.localName) {
    case 'noFill':
      return { type: 'none' };
    case 'solidFill': {
      const color = readColor(el, part.clrMap, placeholder);
      return color ? { type: 'solid', ...color } : undefined;
    }
    case 'gradFill': {
      const stops = kids(kid(el, 'gsLst'), 'gs')
        .map((stop) => {
          const color = readColor(stop, part.clrMap, placeholder);
          return color && { pos: (numAttr(stop, 'pos') ?? 0) / 100000, ...color };
        })
        .filter((stop) => stop !== null)
        .sort((a, b) => a.pos - b.pos);
      if (!stops.length) return undefined;
      const lin = kid(el, 'lin');
      return {
        type: 'gradient',
        stops,
        angle: (numAttr(lin, 'ang') ?? 0) / 60000,
        ...(kid(el, 'path') ? { radial: true } : {}),
      };
    }
    case 'blipFill': {
      const embed = relAttr(kid(el, 'blip'), 'embed');
      const rel = embed ? part.rels.get(embed) : undefined;
      const media = rel && !rel.external ? part.source.mediaId(rel.target) : null;
      if (!media) return undefined;
      const crop = cropOf(kid(el, 'srcRect'));
      return {
        type: 'picture',
        media,
        ...(crop ? { crop } : {}),
        ...(kid(el, 'tile') ? { tile: true } : {}),
      };
    }
    case 'pattFill': {
      // Patterns aren't kept: the foreground colour is the nearest thing.
      const color = readColor(kid(el, 'fgClr'), part.clrMap, placeholder);
      part.source.warnings.add('Pattern fills were replaced by solid colours.');
      return color ? { type: 'solid', ...color } : undefined;
    }
    default:
      return undefined;
  }
}

/** The fill directly inside `parent`, if it has one. */
export function readFill(
  parent: Element | null | undefined,
  part: PartReader,
  placeholder?: ReadColor,
): Fill | undefined {
  const el = kids(parent).find((child) => FILL_NAMES.includes(child.localName));
  return el && fillFromElement(el, part, placeholder);
}

const DASHES: Record<string, Dash> = {
  solid: 'solid',
  dot: 'dot',
  dash: 'dash',
  lgDash: 'lgDash',
  dashDot: 'dashDot',
  lgDashDot: 'dashDot',
  lgDashDotDot: 'dashDot',
  sysDot: 'sysDot',
  sysDash: 'sysDash',
  sysDashDot: 'dashDot',
  sysDashDotDot: 'dashDot',
};

const ARROWS = new Set<string>(['none', 'triangle', 'stealth', 'arrow', 'oval', 'diamond']);

export function readLine(
  el: Element | null,
  part: PartReader,
  placeholder?: ReadColor,
): LineStyle | undefined {
  if (!el) return undefined;
  const line: LineStyle = {};
  const width = numAttr(el, 'w');
  if (width !== undefined) line.width = points(width);
  const fill = readFill(el, part, placeholder);
  if (fill) line.fill = fill;
  const dash = DASHES[attr(kid(el, 'prstDash'), 'val') ?? ''];
  if (dash) line.dash = dash;
  const head = attr(kid(el, 'headEnd'), 'type');
  if (head && ARROWS.has(head)) line.head = head as ArrowEnd;
  const tail = attr(kid(el, 'tailEnd'), 'type');
  if (tail && ARROWS.has(tail)) line.tail = tail as ArrowEnd;
  return line;
}

export function readShadow(spPr: Element | null, part: PartReader): Shadow | undefined {
  const shadow = kid(kid(spPr, 'effectLst'), 'outerShdw');
  if (!shadow) return undefined;
  const color = readColor(shadow, part.clrMap);
  return {
    blur: points(numAttr(shadow, 'blurRad') ?? 0),
    dist: points(numAttr(shadow, 'dist') ?? 0),
    dir: (numAttr(shadow, 'dir') ?? 0) / 60000,
    color: color?.color ?? '#000000',
    alpha: color?.alpha ?? 1,
  };
}

const round = (value: number) => Math.round(value * 100) / 100;

/** DrawingML's elliptical arc as cubic curves, the path form both ends share. */
function arcToCurves(
  from: { x: number; y: number },
  wR: number,
  hR: number,
  startAngle: number,
  sweep: number,
): { d: string; end: { x: number; y: number } } {
  const start = (startAngle / 60000) * (Math.PI / 180);
  const total = (sweep / 60000) * (Math.PI / 180);
  const cx = from.x - wR * Math.cos(start);
  const cy = from.y - hR * Math.sin(start);
  const steps = Math.max(1, Math.ceil(Math.abs(total) / (Math.PI / 2)));
  const delta = total / steps;
  const k = (4 / 3) * Math.tan(delta / 4);
  let d = '';
  let at = start;
  let end = from;
  for (let i = 0; i < steps; i++) {
    const next = at + delta;
    const x1 = cx + wR * (Math.cos(at) - k * Math.sin(at));
    const y1 = cy + hR * (Math.sin(at) + k * Math.cos(at));
    const x2 = cx + wR * (Math.cos(next) + k * Math.sin(next));
    const y2 = cy + hR * (Math.sin(next) - k * Math.cos(next));
    end = { x: cx + wR * Math.cos(next), y: cy + hR * Math.sin(next) };
    d += `C${round(x1)} ${round(y1)} ${round(x2)} ${round(y2)} ${round(end.x)} ${round(end.y)}`;
    at = next;
  }
  return { d, end };
}

function pathOf(el: Element, w: number, h: number): CustomPath {
  let d = '';
  let at = { x: 0, y: 0 };
  const pointOf = (pt: Element | undefined) => ({
    x: numAttr(pt, 'x') ?? 0,
    y: numAttr(pt, 'y') ?? 0,
  });
  for (const command of kids(el)) {
    const pts = kids(command, 'pt').map(pointOf);
    const last = pts[pts.length - 1];
    const list = pts.map((pt) => `${pt.x} ${pt.y}`).join(' ');
    switch (command.localName) {
      case 'moveTo':
        d += `M${list}`;
        break;
      case 'lnTo':
        d += `L${list}`;
        break;
      case 'cubicBezTo':
        d += `C${list}`;
        break;
      case 'quadBezTo':
        d += `Q${list}`;
        break;
      case 'arcTo': {
        const arc = arcToCurves(
          at,
          numAttr(command, 'wR') ?? 0,
          numAttr(command, 'hR') ?? 0,
          numAttr(command, 'stAng') ?? 0,
          numAttr(command, 'swAng') ?? 0,
        );
        d += arc.d;
        at = arc.end;
        break;
      }
      case 'close':
        d += 'Z';
        break;
      default:
        break;
    }
    if (last) at = last;
  }
  const out: CustomPath = { w: numAttr(el, 'w') ?? w, h: numAttr(el, 'h') ?? h, d };
  if (attr(el, 'fill') === 'none') out.fill = 'none';
  if (attr(el, 'stroke') === '0' || attr(el, 'stroke') === 'false') out.stroke = false;
  return out;
}

export function readGeometry(spPr: Element | null, widthEmu: number, heightEmu: number): Geometry {
  const preset = kid(spPr, 'prstGeom');
  if (preset) {
    const adj: Record<string, number> = {};
    for (const guide of kids(kid(preset, 'avLst'), 'gd')) {
      const name = attr(guide, 'name');
      const value = /^val\s+(-?\d+)/.exec(attr(guide, 'fmla') ?? '')?.[1];
      if (name && value !== undefined) adj[name] = Number(value);
    }
    return {
      prst: attr(preset, 'prst') ?? 'rect',
      ...(Object.keys(adj).length ? { adj } : {}),
    };
  }
  const custom = kid(spPr, 'custGeom');
  if (custom) {
    const paths = kids(kid(custom, 'pathLst'), 'path').map((each) =>
      pathOf(each, widthEmu, heightEmu),
    );
    if (paths.length) return { prst: 'custom', paths };
  }
  return { prst: 'rect' };
}
