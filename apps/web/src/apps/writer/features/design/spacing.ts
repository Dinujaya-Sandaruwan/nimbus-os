import type { Command, EditorState } from 'prosemirror-state';

import { docAttrs } from '../../shared/model/document';
import { DOC_DEFAULTS } from '../../shared/model/styles';

/**
 * Design ▸ Paragraph Spacing: Word's sets of space between paragraphs and
 * lines, which it writes into the document's default paragraph formatting
 * so every style not spaced on its own follows.
 */
export interface SpacingPreset {
  name: string;
  before: number;
  after: number;
  /** Lines, a multiple of single spacing. */
  line: number;
}

export const SPACING_PRESETS: SpacingPreset[] = [
  { name: 'Default', before: 0, after: DOC_DEFAULTS.para.spaceAfter ?? 8, line: 1.08 },
  { name: 'No Paragraph Space', before: 0, after: 0, line: 1 },
  { name: 'Compact', before: 0, after: 4, line: 1 },
  { name: 'Tight', before: 0, after: 6, line: 1.15 },
  { name: 'Open', before: 0, after: 10, line: 1.15 },
  { name: 'Relaxed', before: 0, after: 6, line: 1.5 },
  { name: 'Double', before: 0, after: 8, line: 2 },
];

/** The preset the document's default spacing matches, if any. */
export function currentSpacing(state: EditorState): SpacingPreset | undefined {
  const { para } = docAttrs(state.doc).styles.defaults;
  if (para.lineRule && para.lineRule !== 'auto') return undefined;
  return SPACING_PRESETS.find(
    (preset) =>
      preset.before === (para.spaceBefore ?? 0) &&
      preset.after === (para.spaceAfter ?? 0) &&
      preset.line === (para.line ?? 1),
  );
}

export const setParagraphSpacing =
  ({ before, after, line }: SpacingPreset): Command =>
  (state, dispatch) => {
    const styles = docAttrs(state.doc).styles;
    const para = { ...styles.defaults.para, spaceAfter: after, line, lineRule: 'auto' as const };
    if (before) para.spaceBefore = before;
    else delete para.spaceBefore;
    dispatch?.(
      state.tr.setDocAttribute('styles', { ...styles, defaults: { ...styles.defaults, para } }),
    );
    return true;
  };
