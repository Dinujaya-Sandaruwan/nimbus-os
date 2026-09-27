/**
 * Where type is typed: a textarea laid over the canvas in the layer's
 * font, scaled with the view, standing in for the layer until committed.
 * Ctrl+Enter (or Enter on the keypad) commits, Escape cancels.
 */
import { useEffect, useRef } from 'react';

import { layoutText, pointsToPixels, textMeasurer } from '../io/text';
import { useStudio } from '../state/store';
import { cancelText, commitText, editText, editingText } from '../tools/text';
import type { ToolApi } from '../tools/types';
import styles from './TextEditor.module.css';

export function TextEditor({ api }: { api: ToolApi }) {
  const edit = useStudio(editingText);
  const view = useStudio((s) => s.view);
  const resolution = useStudio((s) => s.doc.resolution);
  const ref = useRef<HTMLTextAreaElement>(null);
  const open = edit !== null;

  useEffect(() => {
    const area = ref.current;
    if (!open || !area) return;
    area.focus({ preventScroll: true });
    area.setSelectionRange(area.value.length, area.value.length);
  }, [open]);

  if (!edit) return null;
  const { spec } = edit;
  const px = pointsToPixels(spec.size, resolution);
  const layout = layoutText(spec, px, textMeasurer(spec, px));
  const box = spec.boxWidth !== null;
  // Point text grows as it's typed; leave room for the next letters.
  const width = box ? layout.width : layout.width + px;
  const left = box
    ? spec.x
    : spec.align === 'center'
      ? spec.x - width / 2
      : spec.align === 'right'
        ? spec.x - width
        : spec.x;
  const lines = Math.max(1, layout.lines.length);
  const { r, g, b } = spec.color;

  return (
    <textarea
      ref={ref}
      className={styles.editor}
      data-box={box || undefined}
      value={spec.text}
      spellCheck={false}
      aria-label="Type"
      style={{
        left: view.x + left * view.zoom,
        top: view.y + spec.y * view.zoom,
        width: width * view.zoom,
        height: lines * px * spec.lineHeight * view.zoom,
        font: `${spec.italic ? 'italic ' : ''}${spec.weight} ${px * view.zoom}px ${spec.font}`,
        lineHeight: spec.lineHeight,
        letterSpacing: `${spec.tracking / 1000}em`,
        textAlign: spec.align,
        textDecoration: spec.underline ? 'underline' : undefined,
        color: `rgb(${r} ${g} ${b})`,
        whiteSpace: box ? 'pre-wrap' : 'pre',
      }}
      onChange={(event) => editText(api, { text: event.target.value })}
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        const native = event.nativeEvent;
        if (event.key === 'Escape') {
          event.preventDefault();
          cancelText(api);
        } else if (
          event.key === 'Enter' &&
          (event.ctrlKey ||
            event.metaKey ||
            native.location === KeyboardEvent.DOM_KEY_LOCATION_NUMPAD)
        ) {
          event.preventDefault();
          commitText(api);
        }
      }}
    />
  );
}
