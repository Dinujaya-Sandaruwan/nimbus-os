/**
 * The Type tool's text field, lined up over the text layer it edits so the
 * caret and selection sit on the letters drawn in the picture.
 */
import { useEffect, useRef, type CSSProperties } from 'react';

import { str, type Values } from '../../shared/effects/types';
import { cssColor, fontOf, textBlock } from '../../shared/graphics/draw';
import { letterSpacing } from '../../shared/graphics/layout';
import { multiply, type Matrix } from '../../shared/render/layers';
import styles from './Monitor.module.css';

const css = (m: Matrix) => `matrix(${m.map(String).join(', ')})`;

/** A text field over a text layer, `matrix` taking its own pixels to the screen's. */
export function TypeField({
  values,
  matrix,
  onType,
  onDone,
}: {
  values: Values;
  matrix: Matrix;
  onType: (text: string) => void;
  onDone: () => void;
}) {
  const node = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const field = node.current;
    if (!field) return;
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
  }, []);
  const block = textBlock(values);
  const size = typeof values.size === 'number' ? values.size : 100;
  // Room either side for the caret, which keeps centred text where it's drawn.
  const pad = size * 0.1;
  const place = multiply(matrix, [1, 0, 0, 1, block.left - pad, block.top]);
  const style: CSSProperties = {
    transform: css(place),
    width: block.width + pad * 2,
    height: block.height,
    padding: `0 ${String(pad)}px`,
    font: fontOf(values),
    letterSpacing: letterSpacing({
      size,
      tracking: Number(values.tracking) || 0,
      leading: 0,
      align: 'left',
    }),
    lineHeight: `${String(block.lineHeight)}px`,
    textAlign: str(values, 'align', 'center') as CSSProperties['textAlign'],
    caretColor: cssColor(values, 'fillColor', [1, 1, 1]),
  };
  return (
    <textarea
      className={styles.typeField}
      style={style}
      value={str(values, 'text')}
      wrap="off"
      spellCheck={false}
      aria-label="Text"
      ref={node}
      onChange={(event) => {
        onType(event.currentTarget.value);
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') event.currentTarget.blur();
      }}
      onPointerDown={(event) => {
        event.stopPropagation();
      }}
      onBlur={onDone}
    />
  );
}
