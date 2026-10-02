import type { CSSProperties } from 'react';

import type { ParaProps } from '../../shared/model/types';

import styles from './ParagraphDialog.module.css';

/** Pixels per point across the preview: a 6.5" column in 300px. */
const ACROSS = 300 / 468;
/** Pixels per point down it, where space between paragraphs is shown smaller. */
const DOWN = 0.4;
/** One single-spaced line of the preview's text, in pixels. */
const SINGLE = 6;
/** Pixels per point of line spacing, a single 11 pt line being 13.4 pt. */
const LINE = SINGLE / 13.4;

const repeat = (text: string, times: number) => Array.from({ length: times }, () => text).join(' ');

function sampleStyle(para: ParaProps): CSSProperties {
  const rule = para.lineRule ?? 'auto';
  const line = para.line ?? 1;
  return {
    textAlign: para.align ?? 'left',
    marginLeft: (para.indentLeft ?? 0) * ACROSS,
    marginRight: (para.indentRight ?? 0) * ACROSS,
    textIndent: (para.indentFirst ?? 0) * ACROSS,
    marginTop: (para.spaceBefore ?? 0) * DOWN,
    marginBottom: (para.spaceAfter ?? 0) * DOWN,
    lineHeight: `${rule === 'auto' ? SINGLE * line : Math.max(line * LINE, rule === 'atLeast' ? SINGLE : 1)}px`,
  };
}

/**
 * The Paragraph dialog's preview, as Word draws it: the paragraph as set,
 * in black, between grey paragraphs before and after it.
 */
export function ParagraphPreview({ para }: { para: ParaProps }) {
  return (
    <div className={styles.preview} aria-hidden>
      <p className={styles.ghost}>{repeat('Previous Paragraph', 14)}</p>
      <p className={styles.sample} style={sampleStyle(para)}>
        {repeat('Sample Text', 22)}
      </p>
      <p className={styles.ghost}>{repeat('Following Paragraph', 14)}</p>
    </div>
  );
}
