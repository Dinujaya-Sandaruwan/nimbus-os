import { useEffect, useRef, useState } from 'react';

import { useLatest } from '@/hooks/useLatest';
import { useWindow } from '@/shell/window/WindowContext';

import styles from './Game.module.css';
import { Input } from './input';
import { startLoop } from './loop';
import { usePilot } from './pilot';

/**
 * A game drawn on a canvas. It works in its own coordinates (`width` ×
 * `height`), which are scaled to fit the window; it paints every pixel of
 * that area each frame (the canvas is opaque).
 */
export interface CanvasGame {
  readonly width: number;
  readonly height: number;
  /** Seconds per update (default 1/60). Physics may want 1/120. */
  readonly step?: number;
  update(dt: number, input: Input): void;
  render(ctx: CanvasRenderingContext2D, alpha: number): void;
}

interface GameCanvasProps {
  game: CanvasGame;
  /** Updates run only while true; otherwise the last frame stays up. */
  running: boolean;
  /** Anything that should redraw a stopped game when it changes. */
  redraw?: unknown;
  /** Colour around the game when the window's shape differs from it. */
  background?: string;
  /** Unsmoothed, whole-number scaling where it fits, for crisp pixel art. */
  pixelated?: boolean;
  cursor?: string;
  /** The game's Input, if the component around it needs it too. */
  input?: Input;
}

/** Keys the page would otherwise act on, e.g. by scrolling. */
const CAPTURED = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'Tab',
  'Enter',
  // Quick find in some browsers.
  'Slash',
]);

export function GameCanvas({
  game,
  running,
  redraw,
  background = '#000',
  pixelated = false,
  cursor,
  input: sharedInput,
}: GameCanvasProps) {
  const window = useWindow();
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [ownInput] = useState(() => new Input());
  const input = sharedInput ?? ownInput;
  /** Canvas pixels per game unit. */
  const scaleRef = useRef(1);
  const latestGame = useLatest(game);
  // A pilot plays instead of the player, whose keys and clicks are ignored.
  const pilot = usePilot();
  const latestPilot = useLatest(pilot);

  const draw = (alpha = 0) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d', { alpha: false });
    if (!canvas || !ctx) return;
    const scale = scaleRef.current;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = !pixelated;
    latestGame.current.render(ctx, alpha);
  };
  const latestDraw = useLatest(draw);

  // Fit the game into the window, as large as it goes.
  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const fit = () => {
      const { width, height } = latestGame.current;
      // Layout size: a bounding box would include the window's opening
      // animation, and the observer isn't told when that ends.
      let scale = Math.min(stage.clientWidth / width, stage.clientHeight / height);
      // Whole pixels, unless rounding down would leave much of the window bare.
      if (pixelated && scale >= 1 && Math.floor(scale) / scale > 0.8) scale = Math.floor(scale);
      if (!(scale > 0)) return;
      const ratio = globalThis.devicePixelRatio || 1;
      canvas.style.width = `${Math.round(width * scale)}px`;
      canvas.style.height = `${Math.round(height * scale)}px`;
      canvas.width = Math.round(width * scale * ratio);
      canvas.height = Math.round(height * scale * ratio);
      scaleRef.current = canvas.width / width;
      latestDraw.current();
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [game, pixelated, latestGame, latestDraw]);

  useEffect(() => {
    pilot?.attach(game, input);
  }, [pilot, game, input]);

  // The loop runs only while the game does.
  useEffect(() => {
    if (!running) {
      latestDraw.current();
      return;
    }
    // Keys pressed while it was stopped (e.g. on a title screen) don't count.
    input.endStep();
    return startLoop(game.step ?? 1 / 60, {
      update: (dt) => {
        latestPilot.current?.step(dt);
        game.update(dt, input);
        input.endStep();
      },
      render: (alpha) => latestDraw.current(alpha),
    });
  }, [game, running, input, latestDraw, latestPilot]);

  useEffect(() => {
    if (!running) latestDraw.current();
  }, [redraw, running, latestDraw]);

  // Keys reach the game while its window is focused.
  useEffect(() => {
    if (pilot) return;
    if (!window.focused) {
      input.releaseAll();
      return;
    }
    const ignored = (event: KeyboardEvent) =>
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      (event.target as HTMLElement | null)?.closest('input, textarea, [contenteditable]');
    const onDown = (event: KeyboardEvent) => {
      if (ignored(event)) return;
      // A focused button (an overlay's Play) still takes Enter and Space.
      const button =
        (event.code === 'Enter' || event.code === 'Space') &&
        (event.target as HTMLElement | null)?.closest('button');
      if (CAPTURED.has(event.code) && !button) event.preventDefault();
      if (!event.repeat) input.keyDown(event.code);
    };
    const onUp = (event: KeyboardEvent) => input.keyUp(event.code);
    globalThis.addEventListener('keydown', onDown);
    globalThis.addEventListener('keyup', onUp);
    return () => {
      globalThis.removeEventListener('keydown', onDown);
      globalThis.removeEventListener('keyup', onUp);
    };
  }, [window.focused, input, pilot]);

  const toGame = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return [
      ((event.clientX - box.left) / box.width) * game.width,
      ((event.clientY - box.top) / box.height) * game.height,
    ] as const;
  };

  return (
    <div ref={stageRef} className={styles.stage} style={{ background }}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        data-pixelated={pixelated || undefined}
        style={{ cursor }}
        onPointerDown={(event) => {
          if (pilot) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          input.pointerDown(...toGame(event), event.button);
        }}
        onPointerMove={(event) => {
          if (!pilot) input.pointerMove(...toGame(event));
        }}
        onPointerUp={(event) => {
          if (!pilot) input.pointerUp(...toGame(event));
        }}
        onPointerLeave={(event) => {
          if (!pilot) input.pointerMove(...toGame(event), false);
        }}
        onContextMenu={(event) => event.preventDefault()}
      />
    </div>
  );
}
