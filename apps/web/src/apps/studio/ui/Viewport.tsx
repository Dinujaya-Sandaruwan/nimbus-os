/**
 * The document on screen: a canvas the size of the document, scaled by the
 * view, with an overlay for selections and tool feedback on top. Turns
 * pointer events into tool calls.
 */
import { useEffect, useRef } from 'react';

import { useWindow } from '@/shell/window/WindowContext';

import { dragHasFiles, dropOnCanvas } from '../commands/place';
import type { Point } from '../engine/pixels';
import { useStudio, useStudioStore, type Studio } from '../state/store';
import { clampZoom, fitView, toImage, zoomAt, type Size } from '../state/view';
import { activeTool } from '../tools';
import { panSession } from '../tools/navigate';
import type { ToolApi, ToolPointer, ToolSession } from '../tools/types';
import { drawOverlay } from './overlay';
import { CanvasRenderer } from './renderer';
import { TextEditor } from './TextEditor';
import styles from './Viewport.module.css';

/** Interactions whose outline moves, so the overlay keeps redrawing. */
const animated = (state: Studio): boolean =>
  (state.doc.selection !== null && state.showSelection) ||
  (state.interaction !== null && state.interaction.kind !== 'transform');

interface Live {
  size: Size;
  hover: Point | null;
  last: ToolPointer | null;
  session: ToolSession | null;
  space: boolean;
  phase: number;
  fitted: boolean;
}

export function Viewport({ api, onResize }: { api: ToolApi; onResize: (size: Size) => void }) {
  const store = useStudioStore();
  const window = useWindow();
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const view = useStudio((s) => s.view);
  const width = useStudio((s) => (s.preview.doc ?? s.doc).width);
  const height = useStudio((s) => (s.preview.doc ?? s.doc).height);

  // Mutable pointer state shared by the handlers below.
  const live = useRef<Live>({
    size: { width: 0, height: 0 },
    hover: null,
    last: null,
    session: null,
    space: false,
    phase: 0,
    fitted: false,
  });

  const pointerOf = (event: React.PointerEvent | PointerEvent): ToolPointer => {
    const rect = rootRef.current?.getBoundingClientRect();
    const screen = { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
    return {
      point: toImage(store.getState().view, screen),
      screen,
      pressure: event.pointerType === 'pen' ? event.pressure : 1,
      shift: event.shiftKey,
      alt: event.altKey,
      mod: event.ctrlKey || event.metaKey,
      detail: event.detail,
    };
  };

  const updateCursor = () => {
    const root = rootRef.current;
    if (!root) return;
    if (live.current.space) {
      root.style.cursor = live.current.session ? 'grabbing' : 'grab';
      return;
    }
    const state = store.getState();
    root.style.cursor = activeTool(state).cursor?.(state, live.current.last) ?? 'default';
  };

  /* Redraw the overlay whenever something it shows changes. */
  const drawRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    const overlay = overlayRef.current;
    const ctx = overlay?.getContext('2d');
    if (!overlay || !ctx) return;
    let frame = 0;
    const draw = () => {
      frame = 0;
      const { size, hover, phase } = live.current;
      const scale = globalThis.devicePixelRatio || 1;
      const w = Math.round(size.width * scale);
      const h = Math.round(size.height * scale);
      if (overlay.width !== w || overlay.height !== h) {
        overlay.width = w;
        overlay.height = h;
      }
      const state = store.getState();
      drawOverlay(ctx, {
        state,
        hover: live.current.space ? null : hover,
        phase,
        width: size.width,
        height: size.height,
        scale,
      });
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    drawRef.current = schedule;
    const unsubscribe = store.subscribe(schedule);
    const ants = setInterval(() => {
      if (!animated(store.getState())) return;
      live.current.phase = (live.current.phase + 1) % 8;
      schedule();
    }, 90);
    schedule();
    return () => {
      unsubscribe();
      clearInterval(ants);
      cancelAnimationFrame(frame);
    };
  }, [store]);

  /* The document canvas. */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new CanvasRenderer(canvas, store);
    return () => renderer.dispose();
  }, [store]);

  /* Track the viewport's size; fit the picture the first time it's known. */
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const observer = new ResizeObserver(() => {
      const size = { width: root.clientWidth, height: root.clientHeight };
      const previous = live.current.size;
      live.current.size = size;
      onResize(size);
      if (size.width === 0 || size.height === 0) return;
      const state = store.getState();
      if (!live.current.fitted) {
        live.current.fitted = true;
        state.setView(fitView(state.doc, size));
      } else if (previous.width && previous.height) {
        // Keep the middle of the picture in the middle.
        const { view: v } = state;
        state.setView({
          ...v,
          x: v.x + (size.width - previous.width) / 2,
          y: v.y + (size.height - previous.height) / 2,
        });
      }
      drawRef.current();
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, [store, onResize]);

  /* Refit when the canvas changes size (crop, image size, rotate). */
  const sizeRef = useRef({ width, height });
  useEffect(() => {
    const before = sizeRef.current;
    sizeRef.current = { width, height };
    if (before.width === width && before.height === height) return;
    const { size } = live.current;
    if (size.width && store.getState().preview.doc === null) {
      store.getState().setView(fitView({ width, height }, size));
    }
  }, [store, width, height]);

  /* Wheel: scroll pans, pinch or Ctrl/Alt + wheel zooms at the pointer. */
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const state = store.getState();
      const rect = root.getBoundingClientRect();
      const at = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      const dx = event.deltaX * unit;
      const dy = event.deltaY * unit;
      if (event.ctrlKey || event.metaKey || event.altKey) {
        const factor = Math.exp(-dy * (event.ctrlKey ? 0.01 : 0.002));
        state.setView(zoomAt(state.view, clampZoom(state.view.zoom * factor), at));
      } else {
        const { view: v } = state;
        state.setView(
          event.shiftKey && dx === 0 ? { ...v, x: v.x - dy } : { ...v, x: v.x - dx, y: v.y - dy },
        );
      }
    };
    root.addEventListener('wheel', onWheel, { passive: false });
    return () => root.removeEventListener('wheel', onWheel);
  }, [store]);

  /* Space held: the hand tool, whatever the current tool. */
  useEffect(() => {
    if (!window.focused) return;
    const root = rootRef.current;
    const typing = (target: EventTarget | null) =>
      target instanceof HTMLElement &&
      (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
    const onDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space' || typing(event.target) || event.repeat) return;
      if (store.getState().interaction?.kind === 'text') return;
      event.preventDefault();
      live.current.space = true;
      if (root) root.style.cursor = 'grab';
      drawRef.current();
    };
    const onUp = (event: KeyboardEvent) => {
      if (event.code !== 'Space') return;
      live.current.space = false;
      updateCursor();
      drawRef.current();
    };
    globalThis.addEventListener('keydown', onDown);
    globalThis.addEventListener('keyup', onUp);
    return () => {
      globalThis.removeEventListener('keydown', onDown);
      globalThis.removeEventListener('keyup', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, window.focused]);

  useEffect(() => {
    updateCursor();
    return store.subscribe((state, previous) => {
      if (state.tool !== previous.tool || state.interaction !== previous.interaction)
        updateCursor();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.button !== 0 && event.button !== 1) return;
    if (live.current.session) return;
    event.preventDefault();
    rootRef.current?.focus({ preventScroll: true });
    const pointer = pointerOf(event);
    live.current.last = pointer;
    const state = store.getState();
    const panning = event.button === 1 || live.current.space;
    const session = panning ? panSession(api, pointer) : activeTool(state).down(api, pointer);
    if (!session) return;
    live.current.session = session;
    event.currentTarget.setPointerCapture(event.pointerId);
    updateCursor();
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const pointer = pointerOf(event);
    live.current.last = pointer;
    live.current.hover = pointer.screen;
    const { session } = live.current;
    if (session) {
      // Coalesced events keep fast strokes smooth.
      const events = event.nativeEvent.getCoalescedEvents();
      if (events.length > 1) for (const e of events) session.move?.(pointerOf(e));
      else session.move?.(pointer);
    } else {
      const state = store.getState();
      activeTool(state).hover?.(api, pointer);
      store.getState().set({ pointer: pointer.point });
      updateCursor();
    }
    drawRef.current();
  };

  const end = (event: React.PointerEvent, cancelled: boolean) => {
    const { session } = live.current;
    if (!session) return;
    live.current.session = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (cancelled) session.cancel?.();
    else session.up?.(pointerOf(event));
    updateCursor();
    drawRef.current();
  };

  const onPointerLeave = () => {
    if (live.current.session) return;
    live.current.hover = null;
    store.getState().set({ pointer: null });
    drawRef.current();
  };

  const left = view.x;
  const top = view.y;
  const pixelated = view.zoom >= 2;
  return (
    <div
      ref={rootRef}
      className={styles.viewport}
      tabIndex={-1}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(event) => end(event, false)}
      onPointerCancel={(event) => end(event, true)}
      onLostPointerCapture={(event) => end(event, false)}
      onPointerLeave={onPointerLeave}
      onContextMenu={(event) => event.preventDefault()}
      onDragOver={(event) => {
        if (!dragHasFiles(event.dataTransfer)) return;
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = 'copy';
      }}
      onDrop={(event) => {
        if (!dragHasFiles(event.dataTransfer)) return;
        event.preventDefault();
        event.stopPropagation();
        void dropOnCanvas(api, event.dataTransfer);
      }}
    >
      <div
        className={styles.checker}
        style={{ left, top, width: width * view.zoom, height: height * view.zoom }}
      />
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        data-pixelated={pixelated || undefined}
        style={{ left, top, width: width * view.zoom, height: height * view.zoom }}
      />
      <canvas ref={overlayRef} className={styles.overlay} />
      <TextEditor api={api} />
    </div>
  );
}
