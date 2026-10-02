import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

import { MIN_TEXT } from '../../shared/editor/pageSetup';
import { useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';

import { setMargin } from './commands';
import { followPointer } from './drag';
import { Ticks } from './marks';
import { BAND, rulerTicks, snapTo, type RulerScale } from './ruler';
import styles from './Ruler.module.css';
import { useSheetBox, type RulerFrame } from './useSheetBox';

type Side = 'top' | 'bottom';

/**
 * The ruler down the left: the page with the cursor on it, its top and
 * bottom margins in grey about the white of the text, to drag.
 */
export function VerticalRuler({
  frame,
  scale: units,
  onPageSetup,
}: {
  frame: RulerFrame;
  scale: RulerScale;
  onPageSetup?: () => void;
}) {
  const own = useRef<HTMLDivElement>(null);
  const page = useWriter((state) => docAttrs(state.editor.doc).page);
  const zoom = useWriter((state) => state.zoom);
  const index = useWriter((state) => state.currentPage - 1);
  const runBody = useWriter((state) => state.runBody);
  /** The dotted line across the desk as a margin is dragged, where it is on screen. */
  const [guide, setGuide] = useState<{ top: number; left: number; width: number } | null>(null);
  const box = useSheetBox(frame, index, own, `${zoom} ${page.width} ${page.height}`);

  const { top, bottom } = page.margins;
  const height = page.height - top - bottom;
  const scale = box ? box.height / page.height : 0;
  const origin = box ? box.y + top * scale : 0;
  const px = (pos: number) => origin + pos * scale;

  const pointAt = (event: PointerEvent) => {
    const rect = own.current?.getBoundingClientRect();
    if (!rect || !scale) return 0;
    const pos = (event.clientY - rect.top - origin) / scale;
    return event.altKey ? pos : snapTo(pos, units.snap);
  };
  const clamp = (side: Side, at: number) =>
    side === 'top'
      ? Math.min(Math.max(at, -top), height - MIN_TEXT)
      : Math.min(Math.max(at, MIN_TEXT), height + bottom);

  const begin = (event: ReactPointerEvent, side: Side) =>
    followPointer(
      event,
      (next) => {
        const rect = own.current?.getBoundingClientRect();
        const desk = frame.desk.getBoundingClientRect();
        const at = clamp(side, pointAt(next));
        setGuide(
          rect
            ? { top: rect.top + px(at), left: rect.right, width: desk.right - rect.right }
            : null,
        );
      },
      (next) => {
        setGuide(null);
        const at = clamp(side, pointAt(next));
        runBody(
          side === 'top' ? setMargin('top', top + at) : setMargin('bottom', bottom - (at - height)),
        );
      },
      () => setGuide(null),
    );

  return (
    <div ref={own} className={styles.vertical}>
      {box && (
        <>
          <div
            className={styles.bandY}
            style={{ top: box.y, height: box.height }}
            onDoubleClick={onPageSetup}
          />
          <div
            className={styles.textY}
            style={{ top: px(0), height: height * scale }}
            onDoubleClick={onPageSetup}
          />
          <Ticks
            ticks={rulerTicks(units, -top, page.height - top)}
            origin={origin}
            scale={scale}
            length={Math.max(0, box.y + box.height)}
            thick={BAND}
            vertical
          />
          {(['top', 'bottom'] as const).map((side) => (
            <div
              key={side}
              className={styles.marginY}
              style={{ top: px(side === 'top' ? 0 : height) }}
              title={side === 'top' ? 'Top Margin' : 'Bottom Margin'}
              onPointerDown={(event) => begin(event, side)}
              onDoubleClick={onPageSetup}
            />
          ))}
        </>
      )}
      {guide && <div className={styles.guideY} style={guide} />}
    </div>
  );
}
