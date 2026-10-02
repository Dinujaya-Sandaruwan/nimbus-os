import { Paintbrush, Plus } from 'lucide-react';
import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';

import type { ColorTheme } from '@/components/office/color';
import { OFFICE_THEME } from '@/components/office/theme';

import type { PixelRect } from '../../shared/model/anchor';
import type { Chart } from '../../shared/model/charts';
import { ChartElementsMenu } from './ChartElementsMenu';
import { ChartStylesMenu } from './ChartStylesMenu';
import { ChartView } from './ChartView';
import { deletePart, type ChartElement } from './editChart';
import { dragRect, HANDLES, SLOP, type Handle } from './dragRect';
import { Flyout } from './Flyout';
import type { ChartPart } from './geometry';
import type { ResolvedChart } from './resolve';
import { chartElements, nextSelection, samePart } from './selection';
import styles from './ChartFrame.module.css';

interface Props {
  chart: Chart;
  data: ResolvedChart;
  /** Where the chart sits, in the pane's pixels. */
  rect: PixelRect;
  theme?: ColorTheme;
  /** The chart is selected: its frame, handles and side buttons show. */
  active: boolean;
  /** The selected part within it, null for the chart as a whole. */
  part: ChartPart | null;
  onActivate: () => void;
  onPartChange: (part: ChartPart | null) => void;
  /** A move or resize, when the pointer is let go. */
  onRectChange: (rect: PixelRect) => void;
  onChange: (chart: Chart) => void;
  /** Delete with nothing within the chart selected. */
  onDelete?: () => void;
  /** Double-click or More Options...: the Format pane for a part. */
  onFormat?: (part: ChartPart) => void;
  onContextMenu?: (event: MouseEvent, part: ChartPart) => void;
  /** Lets the host snap a moving or sizing box to the cells (Excel's Alt-drag). */
  snap?: (rect: PixelRect, toCells: boolean) => PixelRect;
}

interface Drag {
  handle: Handle | 'move';
  pointer: { x: number; y: number };
  start: PixelRect;
  moved: boolean;
}

/** The part the Format pane opens at for an element of the "+" fly-out. */
function elementPart(element: ChartElement): ChartPart {
  switch (element) {
    case 'axes':
      return { kind: 'axis', axis: 'value' };
    case 'axisTitles':
      return { kind: 'axisTitle', axis: 'value' };
    case 'chartTitle':
      return { kind: 'title' };
    case 'dataLabels':
      return { kind: 'dataLabels', series: 0 };
    case 'gridlines':
      return { kind: 'gridlines', axis: 'value' };
    case 'legend':
      return { kind: 'legend' };
    case 'trendline':
      return { kind: 'trendline', series: 0, index: 0 };
  }
}

/**
 * A chart floating over the sheet, as Excel shows one: drawn from its
 * data, and when selected framed with eight sizing handles and the Chart
 * Elements and Chart Styles buttons at its side. Dragging moves it,
 * handles size it (Shift keeps its shape), clicks select its parts,
 * the arrow keys step through them and Delete removes one.
 */
export function ChartFrame({
  chart,
  data,
  rect,
  theme = OFFICE_THEME,
  active,
  part,
  onActivate,
  onPartChange,
  onRectChange,
  onChange,
  onDelete,
  onFormat,
  onContextMenu,
  snap,
}: Props) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const [live, setLive] = useState<PixelRect | null>(null);
  const [preview, setPreview] = useState<Chart | null>(null);
  const [flyout, setFlyout] = useState<{ kind: 'elements' | 'styles'; anchor: HTMLElement } | null>(
    null,
  );
  const frame = useRef<HTMLDivElement>(null);
  const box = live ?? rect;
  const closeFlyout = useCallback(() => {
    setFlyout(null);
    setPreview(null);
  }, []);

  const begin = (event: PointerEvent<HTMLElement>, handle: Handle | 'move') => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDrag({ handle, pointer: { x: event.clientX, y: event.clientY }, start: rect, moved: false });
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!drag) return;
    const dx = event.clientX - drag.pointer.x;
    const dy = event.clientY - drag.pointer.y;
    if (!drag.moved && Math.hypot(dx, dy) < SLOP) return;
    if (!drag.moved) setDrag({ ...drag, moved: true });
    const next = dragRect(drag.start, drag.handle, dx, dy, event.shiftKey);
    setLive(snap ? snap(next, event.altKey) : next);
  };

  const onPointerUp = () => {
    if (drag?.moved && live) onRectChange(live);
    setDrag(null);
    setLive(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && part) {
      event.stopPropagation();
      onPartChange(null);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      event.stopPropagation();
      const next = part && deletePart(chart, part);
      if (next) {
        onChange(next);
        onPartChange(null);
      } else if (!part || part.kind === 'chartArea') onDelete?.();
    } else if (event.key.startsWith('Arrow')) {
      // Excel's arrow keys step through the chart's elements.
      event.preventDefault();
      event.stopPropagation();
      const parts = chartElements(chart, data).map((e) => e.part);
      const at = parts.findIndex((p) => samePart(p, part));
      const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1;
      onPartChange(parts[(at + step + parts.length) % parts.length] ?? null);
    }
  };

  const toggle = (kind: 'elements' | 'styles', anchor: HTMLElement) =>
    setFlyout((open) => (open?.kind === kind ? null : { kind, anchor }));

  return (
    <div
      ref={frame}
      className={styles.frame}
      data-active={active || undefined}
      data-dragging={drag?.moved || undefined}
      style={{ left: box.x, top: box.y, width: box.width, height: box.height }}
      tabIndex={0}
      role="figure"
      aria-label={chart.name}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        frame.current?.focus({ preventScroll: true });
        begin(event, 'move');
      }}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onContextMenu={
        onContextMenu &&
        ((event) => {
          event.preventDefault();
          onContextMenu(event, part ?? { kind: 'chartArea' });
        })
      }
    >
      <ChartView
        chart={preview ?? chart}
        data={data}
        width={box.width}
        height={box.height}
        theme={theme}
        selected={active && !drag?.moved ? part : null}
        onPartClick={(clicked) => {
          if (!active) {
            onActivate();
            onPartChange(null);
            return;
          }
          onPartChange(clicked.kind === 'chartArea' ? null : nextSelection(part, clicked));
        }}
        onPartDoubleClick={(clicked) => onFormat?.(clicked)}
      />
      {active && (
        <>
          {HANDLES.map((handle) => (
            <div
              key={handle}
              className={styles.handle}
              data-handle={handle}
              aria-hidden
              onPointerDown={(event) => {
                event.stopPropagation();
                begin(event, handle);
              }}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
            />
          ))}
          {!drag?.moved && (
            <div className={styles.sideButtons} onPointerDown={(e) => e.stopPropagation()}>
              <button
                type="button"
                className={styles.sideButton}
                aria-label="Chart Elements"
                title="Chart Elements"
                aria-expanded={flyout?.kind === 'elements'}
                onClick={(event) => toggle('elements', event.currentTarget)}
              >
                <Plus size={16} />
              </button>
              <button
                type="button"
                className={styles.sideButton}
                aria-label="Chart Styles"
                title="Chart Styles"
                aria-expanded={flyout?.kind === 'styles'}
                onClick={(event) => toggle('styles', event.currentTarget)}
              >
                <Paintbrush size={15} />
              </button>
            </div>
          )}
        </>
      )}
      {active && flyout && (
        <Flyout anchor={flyout.anchor} onClose={closeFlyout}>
          {flyout.kind === 'elements' ? (
            <ChartElementsMenu
              chart={chart}
              onChange={onChange}
              onPreview={setPreview}
              onMoreOptions={
                onFormat &&
                ((element) => {
                  closeFlyout();
                  onFormat(elementPart(element));
                })
              }
            />
          ) : (
            <ChartStylesMenu
              chart={chart}
              data={data}
              theme={theme}
              onChange={onChange}
              onPreview={setPreview}
            />
          )}
        </Flyout>
      )}
    </div>
  );
}
