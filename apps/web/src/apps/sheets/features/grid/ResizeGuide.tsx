import styles from './Grid.module.css';
import { resizeTip, type ResizeDrag } from './resizing';

/**
 * The dashed line across the cells where the dragged boundary would go,
 * with the tip giving the size. `head` is where the cells start.
 */
export function ResizeGuide({
  drag,
  head,
  scale,
}: {
  drag: ResizeDrag;
  head: { width: number; height: number };
  scale: number;
}) {
  const edge = drag.start + drag.size * scale;
  const cols = drag.axis === 'cols';
  return (
    <>
      <div
        className={cols ? styles.guideCol : styles.guideRow}
        style={cols ? { left: head.width + edge } : { top: head.height + edge }}
        aria-hidden
      />
      <div
        className={styles.resizeTip}
        role="tooltip"
        style={
          cols
            ? { left: head.width + drag.pointer + 8, top: 0 }
            : { left: head.width + 4, top: head.height + drag.pointer - 26 }
        }
      >
        {resizeTip(drag)}
      </div>
    </>
  );
}
