import type { Mark, MarkType } from 'prosemirror-model';

import { schema } from './schema';
import type {
  Border,
  RunProps,
  TextGlow,
  TextOutline,
  TextShadow,
  UnderlineStyle,
  VertAlign,
} from './types';

/**
 * Run formatting as marks and back. Each property of `RunProps` is one
 * mark, so setting a property on some text means working out what it
 * would inherit from its styles and adding a mark only where the wanted
 * value differs, as Word keeps direct formatting to what differs.
 */

export type RunKey = keyof RunProps;

/** New values for run properties; `null` turns a property off. */
export type RunPatch = { [K in RunKey]?: RunProps[K] | null };

const BOOLEANS = new Set<RunKey>([
  'bold',
  'italic',
  'strike',
  'dstrike',
  'caps',
  'smallCaps',
  'hidden',
]);

/** Properties that turn each other off, as strikethrough and double strikethrough do. */
const EXCLUSIVE: Partial<Record<RunKey, RunKey>> = {
  strike: 'dstrike',
  dstrike: 'strike',
  caps: 'smallCaps',
  smallCaps: 'caps',
};

const MARKS: Record<Exclude<RunKey, 'underlineColor'>, MarkType> = {
  font: schema.marks.font,
  size: schema.marks.size,
  bold: schema.marks.bold,
  italic: schema.marks.italic,
  underline: schema.marks.underline,
  strike: schema.marks.strike,
  dstrike: schema.marks.dstrike,
  color: schema.marks.color,
  highlight: schema.marks.highlight,
  shading: schema.marks.shading,
  border: schema.marks.text_border,
  vertAlign: schema.marks.vert_align,
  caps: schema.marks.caps,
  smallCaps: schema.marks.small_caps,
  hidden: schema.marks.hidden,
  spacing: schema.marks.char_spacing,
  textOutline: schema.marks.text_outline,
  shadow: schema.marks.text_shadow,
  glow: schema.marks.text_glow,
};

/** Mark types that are run formatting, rather than links, comments or revisions. */
export const FORMAT_MARKS: readonly MarkType[] = [...Object.values(MARKS), schema.marks.char_style];

/** The direct formatting a run's marks give it. */
export function directRun(marks: readonly Mark[]): RunProps {
  const run: RunProps = {};
  for (const mark of marks) {
    const attrs = mark.attrs as Record<string, unknown>;
    switch (mark.type.name) {
      case 'font':
        run.font = String(attrs.family);
        break;
      case 'size':
        run.size = Number(attrs.pt);
        break;
      case 'bold':
        run.bold = attrs.value !== false;
        break;
      case 'italic':
        run.italic = attrs.value !== false;
        break;
      case 'underline':
        run.underline = attrs.style as UnderlineStyle;
        if (typeof attrs.color === 'string') run.underlineColor = attrs.color;
        break;
      case 'strike':
        run.strike = true;
        break;
      case 'dstrike':
        run.dstrike = true;
        break;
      case 'color':
        run.color = String(attrs.value);
        break;
      case 'highlight':
        run.highlight = String(attrs.value);
        break;
      case 'shading':
        run.shading = String(attrs.value);
        break;
      case 'text_border':
        run.border = { ...(attrs as unknown as Border) };
        break;
      case 'vert_align':
        run.vertAlign = attrs.value as VertAlign;
        break;
      case 'caps':
        run.caps = true;
        break;
      case 'small_caps':
        run.smallCaps = true;
        break;
      case 'hidden':
        run.hidden = true;
        break;
      case 'char_spacing':
        run.spacing = Number(attrs.pt);
        break;
      case 'text_outline':
        run.textOutline = { ...(attrs as unknown as TextOutline) };
        break;
      case 'text_shadow':
        run.shadow = { ...(attrs as unknown as TextShadow) };
        break;
      case 'text_glow':
        run.glow = { ...(attrs as unknown as TextGlow) };
        break;
    }
  }
  return run;
}

/** The character style a run's marks apply, if any. */
export function characterStyle(marks: readonly Mark[]): string | undefined {
  const mark = schema.marks.char_style.isInSet(marks);
  return mark ? String(mark.attrs.id) : undefined;
}

/** A property's value in a form that compares: off is `false` or `null`. */
export function runValue(key: RunKey, value: unknown): unknown {
  if (BOOLEANS.has(key)) return value === true;
  if (key === 'underline' && value === 'none') return null;
  if (key === 'color' && value === 'auto') return null;
  if (key === 'spacing' && value === 0) return null;
  return value ?? null;
}

/** Whether two `runValue`s are the same; a border or an effect is an object, compared by its parts. */
const sameValue = (a: unknown, b: unknown): boolean =>
  a === b ||
  (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b));

function createMark(key: Exclude<RunKey, 'underlineColor'>, value: unknown, color: unknown) {
  const type = MARKS[key];
  switch (key) {
    case 'font':
      return typeof value === 'string' ? type.create({ family: value }) : null;
    case 'size':
    case 'spacing':
      return typeof value === 'number' ? type.create({ pt: value }) : null;
    case 'bold':
    case 'italic':
      return type.create({ value: value === true });
    case 'underline':
      return type.create({ style: value ?? 'none', color: color ?? null });
    case 'color':
      // Off is Automatic, which has to be said to undo a style's colour.
      return type.create({ value: typeof value === 'string' ? value : 'auto' });
    case 'highlight':
    case 'shading':
    case 'vertAlign':
      return typeof value === 'string' ? type.create({ value }) : null;
    case 'border':
    case 'textOutline':
    case 'shadow':
    case 'glow':
      return value && typeof value === 'object' ? type.create(value) : null;
    default:
      return value === true ? type.create() : null;
  }
}

/**
 * The marks for a run after `patch`, given what the run inherits from its
 * paragraph and character styles.
 */
export function patchMarks(
  marks: readonly Mark[],
  patch: RunPatch,
  inherited: RunProps,
): readonly Mark[] {
  let out = marks;
  for (const key of Object.keys(patch) as RunKey[]) {
    const want = runValue(key, patch[key]);
    if (key === 'underlineColor') {
      const current = schema.marks.underline.isInSet(out);
      const style = current ? (current.attrs.style as UnderlineStyle) : inherited.underline;
      if (!style || style === 'none') continue;
      out = schema.marks.underline.create({ style, color: want }).addToSet(out);
      continue;
    }
    const type = MARKS[key];
    const color: unknown = type === schema.marks.underline ? type.isInSet(out)?.attrs.color : null;
    out = type.removeFromSet(out);
    if (!sameValue(want, runValue(key, inherited[key]))) {
      const mark = createMark(key, want, color);
      if (mark) out = mark.addToSet(out);
    }
    const other = EXCLUSIVE[key];
    if (other && want === true)
      out = MARKS[other as Exclude<RunKey, 'underlineColor'>].removeFromSet(out);
  }
  return out;
}

/** The properties every run agrees on; the others are left out. */
export function commonRun(runs: readonly RunProps[]): RunProps {
  const [first, ...rest] = runs;
  if (!first) return {};
  const keys = new Set(runs.flatMap((run) => Object.keys(run) as RunKey[]));
  const common: Record<string, unknown> = {};
  for (const key of keys) {
    const value = runValue(key, first[key]);
    if (
      rest.every((run) => sameValue(runValue(key, run[key]), value)) &&
      value !== null &&
      value !== false
    )
      common[key] = first[key];
  }
  return common;
}
