import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

import { MIN_TEXT } from '../../shared/editor/pageSetup';
import { paragraphPara, selectedParagraphs } from '../../shared/editor/paragraph';
import { activeEditor, useWriter } from '../../shared/editor/store';
import { docAttrs } from '../../shared/model/document';
import { textWidth } from '../../shared/model/page';
import type { TabAlign, TabStop } from '../../shared/model/types';

import { addStop, moveStop, removeStop, setIndents, setMargin } from './commands';
import { followPointer } from './drag';
import { IndentShape, TabMark, Ticks } from './marks';
import {
  BAND,
  defaultStops,
  DRAG_OFF,
  dragIndent,
  markerAt,
  paragraphIndents,
  rulerTicks,
  shownStops,
  snapTo,
  TAB_MARK_OFFSET,
  tabName,
  type IndentMarker,
  type RulerScale,
} from './ruler';
import styles from './Ruler.module.css';
import { useSheetBox, type RulerFrame } from './useSheetBox';

/** What's being dragged along the ruler. */
type Dragged =
  | { kind: 'indent'; marker: IndentMarker }
  | { kind: 'stop'; stop: TabStop; from: number | null }
  | { kind: 'margin'; side: 'left' | 'right' };

interface Drag {
  what: Dragged;
  /** Where it is, in points from the left margin. */
  at: number;
  /** Dragged off the ruler, to take a stop off. */
  off: boolean;
  /** The dotted line down the desk, where the ruler and desk are on screen. */
  guide: { left: number; top: number; height: number } | null;
}

const INDENT_MARKERS: readonly IndentMarker[] = ['first', 'hanging', 'left', 'right'];

const INDENT_NAMES: Record<IndentMarker, string> = {
  first: 'First Line Indent',
  hanging: 'Hanging Indent',
  left: 'Left Indent',
  right: 'Right Indent',
};

/**
 * The ruler across the top: the page's margins in grey about the white of
 * the text, with the paragraph's indents and tab stops to drag.
 */
export function HorizontalRuler({
  frame,
  scale: units,
  tabKind,
  onTabs,
  onPageSetup,
}: {
  frame: RulerFrame;
  scale: RulerScale;
  /** The kind of stop a click sets, from the box at the corner. */
  tabKind: TabAlign;
  onTabs?: () => void;
  onPageSetup?: () => void;
}) {
  const own = useRef<HTMLDivElement>(null);
  const editor = useWriter(activeEditor);
  const zoom = useWriter((state) => state.zoom);
  const index = useWriter((state) => state.currentPage - 1);
  const run = useWriter((state) => state.run);
  const runBody = useWriter((state) => state.runBody);
  const [drag, setDrag] = useState<Drag | null>(null);
  const { page, styles: docStyles, numbering, settings } = docAttrs(editor.doc);
  const box = useSheetBox(frame, index, own, `${zoom} ${page.width} ${page.height}`);

  const width = textWidth(page);
  const start = page.margins.left + page.margins.gutter;
  const scale = box ? box.width / page.width : 0;
  const origin = box ? box.x + start * scale : 0;
  const px = (pos: number) => origin + pos * scale;

  const [paragraph] = selectedParagraphs(editor);
  const para = paragraph ? paragraphPara(docStyles, paragraph.node) : null;
  const had =
    paragraph && para ? paragraphIndents(paragraph.node, para, docStyles, numbering) : null;
  const stops = para ? shownStops(para) : [];

  // What the ruler shows, with whatever is being dragged where it's been dragged.
  const indents =
    had && drag?.what.kind === 'indent' ? dragIndent(had, drag.what.marker, drag.at, width) : had;
  const moving = drag?.what.kind === 'stop' ? drag.what : null;
  const shown = stops.filter((stop) => stop.pos !== moving?.from);
  const lastStop = Math.max(indents?.left ?? 0, ...shown.map((stop) => stop.pos));

  /** Where the pointer is along the ruler, in points from the margin, snapped unless Alt is held. */
  const pointAt = (event: PointerEvent) => {
    const rect = own.current?.getBoundingClientRect();
    if (!rect || !scale) return 0;
    const pos = (event.clientX - rect.left - origin) / scale;
    return event.altKey ? pos : snapTo(pos, units.snap);
  };
  const isOff = (event: PointerEvent) => {
    const rect = own.current?.getBoundingClientRect();
    return !!rect && Math.abs(event.clientY - (rect.top + rect.height / 2)) > DRAG_OFF;
  };
  const clamp = (what: Dragged, at: number) => {
    if (what.kind === 'margin')
      return what.side === 'left'
        ? Math.min(Math.max(at, -page.margins.left), width - MIN_TEXT)
        : Math.min(Math.max(at, MIN_TEXT), width + page.margins.right);
    if (what.kind === 'stop') return Math.min(Math.max(at, 0), width);
    return Math.min(Math.max(at, -start), width + page.margins.right);
  };

  const begin = (event: ReactPointerEvent, what: Dragged) =>
    followPointer(
      event,
      (next) => {
        const at = clamp(what, pointAt(next));
        const off = isOff(next);
        const rect = own.current?.getBoundingClientRect();
        const desk = frame.desk.getBoundingClientRect();
        const guide =
          rect && !off
            ? { left: rect.left + px(at), top: rect.bottom, height: desk.bottom - rect.bottom }
            : null;
        setDrag({ what, at, off, guide });
      },
      (next) => {
        setDrag(null);
        drop(what, clamp(what, pointAt(next)), isOff(next));
      },
      () => setDrag(null),
    );

  const drop = (what: Dragged, at: number, off: boolean) => {
    if (what.kind === 'indent' && had) run(setIndents(dragIndent(had, what.marker, at, width)));
    else if (what.kind === 'stop') {
      if (off) {
        if (what.from !== null) run(removeStop(what.from));
      } else if (what.from === null) run(addStop(at, what.stop.align));
      else if (Math.abs(at - what.from) > 0.05) run(moveStop(what.from, { ...what.stop, pos: at }));
    } else if (what.kind === 'margin') {
      const { left, right } = page.margins;
      runBody(
        what.side === 'left'
          ? setMargin('left', left + at)
          : setMargin('right', right - (at - width)),
      );
    }
  };

  return (
    <div ref={own} className={styles.horizontal}>
      {box && (
        <>
          <div
            className={styles.band}
            style={{ left: box.x, width: box.width }}
            onDoubleClick={onPageSetup}
          />
          <div
            className={styles.text}
            style={{ left: px(0), width: width * scale }}
            onPointerDown={(event) =>
              begin(event, {
                kind: 'stop',
                stop: { pos: 0, align: tabKind, leader: 'none' },
                from: null,
              })
            }
            onDoubleClick={onTabs}
          />
          <Ticks
            ticks={rulerTicks(units, -start, page.width - start)}
            origin={origin}
            scale={scale}
            length={Math.max(0, box.x + box.width)}
            thick={BAND}
          />
          {(['left', 'right'] as const).map((side) => (
            <div
              key={side}
              className={styles.marginX}
              style={{ left: px(side === 'left' ? 0 : width) }}
              title={side === 'left' ? 'Left Margin' : 'Right Margin'}
              onPointerDown={(event) => begin(event, { kind: 'margin', side })}
              onDoubleClick={onPageSetup}
            />
          ))}
          {defaultStops(settings.defaultTab, lastStop, width).map((pos) => (
            <div key={pos} className={styles.defaultStop} style={{ left: px(pos) }} />
          ))}
          {shown.map((stop) => (
            <div
              key={stop.pos}
              className={styles.stop}
              style={{ left: px(stop.pos) + TAB_MARK_OFFSET[stop.align] }}
              title={tabName(stop.align)}
              onPointerDown={(event) => begin(event, { kind: 'stop', stop, from: stop.pos })}
              onDoubleClick={onTabs}
            >
              <TabMark align={stop.align} />
            </div>
          ))}
          {moving && drag && !drag.off && (
            <div
              className={styles.stop}
              style={{ left: px(drag.at) + TAB_MARK_OFFSET[moving.stop.align] }}
            >
              <TabMark align={moving.stop.align} />
            </div>
          )}
          {indents &&
            INDENT_MARKERS.map((marker) => (
              <div
                key={marker}
                className={styles.indent}
                data-marker={marker}
                style={{ left: px(markerAt(indents, marker, width)) - 4.5 }}
                title={INDENT_NAMES[marker]}
                onPointerDown={(event) => begin(event, { kind: 'indent', marker })}
              >
                <IndentShape marker={marker} />
              </div>
            ))}
        </>
      )}
      {drag?.guide && <div className={styles.guideX} style={drag.guide} />}
    </div>
  );
}
