import type { Mark } from 'prosemirror-model';

import { schema } from '../../../shared/model/schema';
import type { RunProps } from '../../../shared/model/types';

/**
 * Run formatting as the marks that carry it, the way round `directRun`
 * reads them: one mark a property, and bold or italic turned off against
 * a style kept as a mark saying so.
 */

const { marks } = schema;

export function runMarks(run: RunProps, style?: string): Mark[] {
  const out: Mark[] = [];
  const add = (mark: Mark) => out.push(mark);
  if (style) add(marks.char_style.create({ id: style }));
  if (run.font) add(marks.font.create({ family: run.font }));
  if (run.size !== undefined) add(marks.size.create({ pt: run.size }));
  if (run.bold !== undefined) add(marks.bold.create({ value: run.bold }));
  if (run.italic !== undefined) add(marks.italic.create({ value: run.italic }));
  if (run.underline)
    add(marks.underline.create({ style: run.underline, color: run.underlineColor ?? null }));
  if (run.strike) add(marks.strike.create());
  if (run.dstrike) add(marks.dstrike.create());
  if (run.color) add(marks.color.create({ value: run.color }));
  if (run.highlight) add(marks.highlight.create({ value: run.highlight }));
  if (run.shading) add(marks.shading.create({ value: run.shading }));
  if (run.border) add(marks.text_border.create({ ...run.border }));
  if (run.vertAlign) add(marks.vert_align.create({ value: run.vertAlign }));
  if (run.caps) add(marks.caps.create());
  if (run.smallCaps) add(marks.small_caps.create());
  if (run.hidden) add(marks.hidden.create());
  if (run.spacing !== undefined) add(marks.char_spacing.create({ pt: run.spacing }));
  if (run.textOutline) add(marks.text_outline.create({ ...run.textOutline }));
  if (run.shadow) add(marks.text_shadow.create({ ...run.shadow }));
  if (run.glow) add(marks.text_glow.create({ ...run.glow }));
  return out;
}
