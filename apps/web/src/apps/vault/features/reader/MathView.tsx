import { useEffect, useState } from 'react';

import type { Drawing } from '../../shared/drawing/drawing';
import { drawMath, mathDrawn } from '../../shared/drawing/math';

import styles from './Drawing.module.css';
import readerStyles from './Reader.module.css';

/** The source shows until KaTeX has arrived; after the first time that's no wait at all. */
function useMath(text: string, display: boolean): Drawing | null {
  const ready = mathDrawn(text, display);
  const [late, setLate] = useState<{ text: string; drawing: Drawing } | null>(null);
  useEffect(() => {
    if (ready) return;
    let cancelled = false;
    void drawMath(text, display).then((drawing) => {
      if (!cancelled) setLate({ text, drawing });
    });
    return () => {
      cancelled = true;
    };
  }, [text, display, ready]);
  return ready ?? (late?.text === text ? late.drawing : null);
}

export function InlineMath({ text }: { text: string }) {
  const drawing = useMath(text, false);
  if (!drawing) return <code className={readerStyles.inlineMath}>{text}</code>;
  if ('error' in drawing) {
    return (
      <code className={`${readerStyles.inlineMath} ${styles.inlineFailed}`} title={drawing.error}>
        ${text}$
      </code>
    );
  }
  return <span className={styles.inline} dangerouslySetInnerHTML={{ __html: drawing.html }} />;
}

/** A drawing that couldn't be made: why, then what was written, for mending. */
export function DrawingFailed(props: {
  what: string;
  error: string;
  detail?: string | undefined;
  text: string;
  line: number;
}) {
  return (
    <div data-line={props.line} className={styles.failed}>
      <div className={styles.failedMessage}>
        Couldn’t draw this {props.what}. {props.error}
      </div>
      {props.detail && (
        <details className={styles.failedDetail}>
          <summary>What the parser said</summary>
          <pre>{props.detail}</pre>
        </details>
      )}
      <pre className={styles.failedSource}>
        <code>{props.text}</code>
      </pre>
    </div>
  );
}

export function BlockMath({ text, line }: { text: string; line: number }) {
  const drawing = useMath(text, true);
  if (!drawing) {
    return (
      <pre data-line={line} className={readerStyles.mathBlock}>
        <code>{text}</code>
      </pre>
    );
  }
  if ('error' in drawing) {
    return <DrawingFailed what="formula" error={drawing.error} text={text} line={line} />;
  }
  return (
    <div
      data-line={line}
      className={styles.block}
      dangerouslySetInnerHTML={{ __html: drawing.html }}
    />
  );
}
