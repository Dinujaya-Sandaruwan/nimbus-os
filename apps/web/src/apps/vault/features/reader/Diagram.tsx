import { useEffect, useState } from 'react';

import { useNearScreen } from '@/hooks/useNearScreen';

import { diagramDrawn, drawDiagram } from '../../shared/drawing/diagram';
import type { Drawing } from '../../shared/drawing/drawing';
import { useDarkTheme } from '../../shared/drawing/useDarkTheme';
import { Spinner } from '../../shared/ui';

import { useReaderEnv } from './env';
import { DrawingFailed } from './MathView';
import styles from './Drawing.module.css';

/** A \`\`\`mermaid block as a picture, drawn as it nears the screen, in the desktop's colours. */
export function Diagram({ text, line }: { text: string; line: number }) {
  const { scroller } = useReaderEnv();
  const [ref, near] = useNearScreen(scroller, '600px');
  const [wanted, setWanted] = useState(false);
  // A preview outside the reader has no scroller to watch, and is on screen anyway.
  if ((near || !scroller) && !wanted) setWanted(true);
  const dark = useDarkTheme();

  const ready = diagramDrawn(text, dark);
  const [last, setLast] = useState<Drawing | null>(null);
  useEffect(() => {
    if (!wanted || ready) return;
    let cancelled = false;
    void drawDiagram(text, dark).then((drawing) => {
      if (!cancelled) setLast(drawing);
    });
    return () => {
      cancelled = true;
    };
  }, [wanted, ready, text, dark]);

  // While an edit or a change of theme is being drawn, the last picture stays, without a jump.
  const drawing = ready ?? last;
  if (drawing && 'error' in drawing) {
    return (
      <DrawingFailed
        what="diagram"
        error={drawing.error}
        detail={drawing.detail}
        text={text}
        line={line}
      />
    );
  }
  if (!drawing) {
    return (
      <div
        ref={ref}
        data-line={line}
        className={styles.diagramPending}
        role="status"
        aria-label="Drawing the diagram"
      >
        <Spinner />
      </div>
    );
  }
  return (
    <div
      ref={ref}
      data-line={line}
      className={styles.diagram}
      dangerouslySetInnerHTML={{ __html: drawing.html }}
    />
  );
}
