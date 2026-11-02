/** Handles, guides and frames over the slide, drawn at screen size whatever the zoom. */
import { RotateCw } from 'lucide-react';
import type { CSSProperties } from 'react';

import { isEmptyText } from '../../shared/model/resolve';
import type { PictureElement, SlideElement, Surface } from '../../shared/model/types';
import { mediaUrl } from '../../shared/render/media';
import { unionBox } from '../../shared/store/ops';
import type { Deck } from '../../shared/model/types';
import { isLineGeometry } from '../../shared/render/geometry';

import styles from './Canvas.module.css';
import { lineEnds } from './hit';
import type { PointerExtras } from './usePointer';

const HANDLES: [string, number, number, string][] = [
  ['nw', 0, 0, 'nwse-resize'],
  ['n', 0.5, 0, 'ns-resize'],
  ['ne', 1, 0, 'nesw-resize'],
  ['e', 1, 0.5, 'ew-resize'],
  ['se', 1, 1, 'nwse-resize'],
  ['s', 0.5, 1, 'ns-resize'],
  ['sw', 0, 1, 'nesw-resize'],
  ['w', 0, 0.5, 'ew-resize'],
];

/** Cursors follow a shape's turn: an eighth of a turn takes a handle to the next cursor round. */
const ROUND = ['ns-resize', 'nesw-resize', 'ew-resize', 'nwse-resize'];
const BASE: Record<string, number> = { n: 0, ne: 1, e: 2, se: 3, s: 0, sw: 1, w: 2, nw: 3 };

function cursorFor(handle: string, rot: number): string {
  const steps = Math.round(rot / 45);
  return ROUND[((((BASE[handle] ?? 0) + steps) % 4) + 4) % 4] ?? 'move';
}

function box(
  element: { x: number; y: number; w: number; h: number; rot?: number },
  scale: number,
): CSSProperties {
  return {
    left: element.x * scale,
    top: element.y * scale,
    width: element.w * scale,
    height: element.h * scale,
    ...(element.rot ? { transform: `rotate(${element.rot}deg)` } : {}),
  };
}

function CropOverlay({
  picture,
  deck,
  scale,
}: {
  picture: PictureElement;
  deck: Deck;
  scale: number;
}) {
  const crop = picture.crop ?? { l: 0, t: 0, r: 0, b: 0 };
  const media = deck.media[picture.media];
  const fullW = picture.w / Math.max(0.01, 1 - crop.l - crop.r);
  const fullH = picture.h / Math.max(0.01, 1 - crop.t - crop.b);
  return (
    <>
      {media && (
        <img
          className={styles.cropGhost}
          src={mediaUrl(media)}
          alt=""
          style={{
            left: (picture.x - crop.l * fullW) * scale,
            top: (picture.y - crop.t * fullH) * scale,
            width: fullW * scale,
            height: fullH * scale,
          }}
        />
      )}
      <div className={styles.cropFrame} style={box(picture, scale)} />
      {HANDLES.map(([name, fx, fy, cursor]) => (
        <div
          key={name}
          className={styles.cropHandle}
          data-handle={name}
          style={{
            left: (picture.x + fx * picture.w) * scale,
            top: (picture.y + fy * picture.h) * scale,
            cursor,
          }}
        />
      ))}
    </>
  );
}

export function SelectionOverlay({
  deck,
  surface,
  selected,
  editingId,
  cropId,
  scale,
  extras,
  active,
}: {
  deck: Deck;
  surface: Surface;
  selected: SlideElement[];
  editingId: string | null;
  cropId: string | null;
  scale: number;
  extras: PointerExtras;
  active: boolean;
}) {
  const first = selected[0];
  const single = selected.length === 1 ? first : undefined;
  const line = single?.kind === 'shape' && isLineGeometry(single.geom.prst) ? single : undefined;
  const crop = cropId && single?.kind === 'picture' && single.id === cropId ? single : undefined;
  const editing = editingId !== null;
  const frame =
    single && !line
      ? { x: single.x, y: single.y, w: single.w, h: single.h, rot: single.rot ?? 0 }
      : selected.length > 1
        ? { ...unionBox(selected), rot: 0 }
        : null;
  const fw = (frame?.w ?? 0) * scale;
  const fh = (frame?.h ?? 0) * scale;
  const table = single?.kind === 'table' ? single : undefined;

  return (
    <div className={styles.overlay}>
      {surface.elements.map((element) =>
        element.ph &&
        element.kind === 'shape' &&
        isEmptyText(element.text) &&
        !selected.includes(element) ? (
          <div key={element.id} className={styles.outline} style={box(element, scale)} />
        ) : null,
      )}
      {selected.length > 1 &&
        selected.map((element) => (
          <div key={element.id} className={styles.frame} style={box(element, scale)} />
        ))}
      {crop && <CropOverlay picture={crop} deck={deck} scale={scale} />}
      {!crop && frame && (
        <div
          className={editing ? styles.editFrame : styles.frame}
          style={{
            left: frame.x * scale,
            top: frame.y * scale,
            width: fw,
            height: fh,
            ...(frame.rot ? { transform: `rotate(${frame.rot}deg)` } : {}),
          }}
        >
          {/* While typing or in a table, the edge is what moves it. */}
          {(editing || table) && (
            <>
              <div
                className={styles.moveEdge}
                data-handle="frame"
                style={{ left: -5, right: -5, top: -5, height: 6 }}
              />
              <div
                className={styles.moveEdge}
                data-handle="frame"
                style={{ left: -5, right: -5, bottom: -5, height: 6 }}
              />
              <div
                className={styles.moveEdge}
                data-handle="frame"
                style={{ top: -5, bottom: -5, left: -5, width: 6 }}
              />
              <div
                className={styles.moveEdge}
                data-handle="frame"
                style={{ top: -5, bottom: -5, right: -5, width: 6 }}
              />
            </>
          )}
          {table?.cols.slice(0, -1).map((_, index) => {
            const at = table.cols.slice(0, index + 1).reduce((a, b) => a + b, 0) * scale;
            return (
              <div
                key={`c${index}`}
                className={styles.split}
                data-handle={`col${index}`}
                style={{ left: at - 3, width: 6, top: 0, bottom: 0, cursor: 'col-resize' }}
              />
            );
          })}
          {table?.rows.slice(0, -1).map((_, index) => {
            const at = table.rows.slice(0, index + 1).reduce((a, b) => a + b.h, 0) * scale;
            return (
              <div
                key={`r${index}`}
                className={styles.split}
                data-handle={`row${index}`}
                style={{ top: at - 3, height: 6, left: 0, right: 0, cursor: 'row-resize' }}
              />
            );
          })}
          {active &&
            HANDLES.map(([name, fx, fy]) => (
              <div
                key={name}
                className={styles.handle}
                data-handle={name}
                style={{ left: fx * fw, top: fy * fh, cursor: cursorFor(name, frame.rot) }}
              />
            ))}
          {active && (
            <div className={styles.rotate} data-handle="rotate" style={{ left: fw / 2, top: -22 }}>
              <RotateCw size={10} />
            </div>
          )}
        </div>
      )}
      {line &&
        lineEnds(line).map((end, index) => (
          <div
            key={index}
            className={styles.handle}
            data-handle={index === 0 ? 'start' : 'end'}
            style={{ left: end.x * scale, top: end.y * scale, cursor: 'crosshair' }}
          />
        ))}
      {extras.guides.map((guide, index) => (
        <div
          key={index}
          className={styles.guide}
          style={
            guide.axis === 'x'
              ? {
                  left: guide.at * scale,
                  top: guide.from * scale,
                  width: 1,
                  height: (guide.to - guide.from) * scale,
                }
              : {
                  top: guide.at * scale,
                  left: guide.from * scale,
                  height: 1,
                  width: (guide.to - guide.from) * scale,
                }
          }
        />
      ))}
      {extras.marquee && <div className={styles.marquee} style={box(extras.marquee, scale)} />}
      {extras.ghost &&
        (extras.ghost.line ? (
          <svg className={styles.ghost} style={box(extras.ghost, scale)}>
            <line
              x1={extras.ghost.flipH ? '100%' : 0}
              y1={extras.ghost.flipV ? '100%' : 0}
              x2={extras.ghost.flipH ? 0 : '100%'}
              y2={extras.ghost.flipV ? 0 : '100%'}
              stroke="#4a7fe0"
              strokeWidth={1.5}
            />
          </svg>
        ) : (
          <div className={styles.marquee} style={box(extras.ghost, scale)} />
        ))}
    </div>
  );
}
