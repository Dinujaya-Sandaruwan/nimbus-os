/**
 * A monitor's picture: a WebGL canvas showing one frame of a sequence,
 * fitted or magnified, with the safe margins over it. Frames render at the
 * monitor's playback resolution while playing and its paused resolution
 * otherwise, and never finer than the screen can show.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { Compositor } from '../../shared/render/compositor';
import { programFeed, SAMPLE_WIDTH } from '../../shared/render/program-feed';
import { FrameRenderer, type FrameRequest } from '../../shared/render/renderer';
import type { Sequence } from '../../shared/model/types';
import { useMontage, useMontageStore, type MonitorId } from '../../shared/store/store';
import { frameBox, renderScale } from './geometry';
import styles from './Monitor.module.css';

/** Canvases bigger than this on a side are more than any GPU is asked to hold. */
const MAX_CANVAS = 8192;

/** While playing, the scopes follow a few times a second; reading back every frame would stall it. */
const SAMPLE_INTERVAL = 100;

interface Props {
  monitor: MonitorId;
  sequence: Sequence | null;
  frame: number;
  /** Shown when there's nothing to play. */
  empty: ReactNode;
  /** Drawn over the picture, e.g. handles for moving it. */
  children?: ReactNode;
  /** A second picture beside the monitor's own, e.g. the Multi-Camera view: no captions, scopes or safe margins. */
  secondary?: boolean;
}

export function Viewer({ monitor, sequence, frame, empty, children, secondary = false }: Props) {
  const project = useMontage((s) => s.project);
  const settings = useMontage((s) => s.monitors[monitor]);
  const proxies = useMontage((s) => s.proxies);
  const playing = useMontage((s) => s.playback?.monitor === monitor);
  const store = useMontageStore();
  const playingNow = useRef(playing);
  useEffect(() => {
    playingNow.current = playing;
  }, [playing]);
  const viewport = useRef<HTMLDivElement>(null);
  const renderer = useRef<FrameRenderer | null>(null);
  const lastRequest = useRef<FrameRequest | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [failed, setFailed] = useState(false);
  const pixelRatio = window.devicePixelRatio || 1;

  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      setSize({ width: element.clientWidth, height: element.clientHeight });
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  // A callback ref on the frame, so a GPU that can't run WebGL 2 is reported
  // as it mounts. Each attach makes its own canvas: disposing a compositor
  // loses its context for good, and a canvas hands back the same context.
  const attach = useCallback(
    (element: HTMLDivElement | null) => {
      if (!element) return;
      const canvas = document.createElement('canvas');
      canvas.className = styles.canvas ?? '';
      let compositor: Compositor;
      try {
        compositor = new Compositor(canvas);
      } catch (error) {
        console.error('Montage could not start WebGL for a monitor.', error);
        setFailed(true);
        return;
      }
      element.prepend(canvas);
      const frames = new FrameRenderer(compositor, monitor);
      renderer.current = frames;
      const feed = monitor === 'program' && !secondary ? programFeed(store) : null;
      if (feed) {
        let sampledAt = -Infinity;
        frames.onShown = (target) => {
          if (!feed.wanted) return;
          const now = performance.now();
          if (playingNow.current && now - sampledAt < SAMPLE_INTERVAL) return;
          sampledAt = now;
          feed.publish(compositor.readScaled(target, SAMPLE_WIDTH));
        };
        feed.onRequest = () => {
          if (lastRequest.current) frames.show(lastRequest.current);
        };
      }
      return () => {
        if (feed) feed.onRequest = null;
        feed?.publish(null);
        renderer.current = null;
        compositor.dispose();
        canvas.remove();
      };
    },
    [monitor, store, secondary],
  );

  const picture = sequence ?? { width: 16, height: 9 };
  const box = frameBox(size, picture, settings.zoom, pixelRatio);
  const pixels = {
    width: Math.min(MAX_CANVAS, Math.max(1, Math.round(box.width * pixelRatio))),
    height: Math.min(MAX_CANVAS, Math.max(1, Math.round(box.height * pixelRatio))),
  };
  const resolution = playing ? settings.resolution : settings.pausedResolution;
  const scale = sequence ? renderScale(resolution, pixels.width, sequence.width) : 1;

  useEffect(() => {
    const current = renderer.current;
    if (!current) return;
    const { canvas } = current.compositor;
    if (canvas.width !== pixels.width) canvas.width = pixels.width;
    if (canvas.height !== pixels.height) canvas.height = pixels.height;
    if (!sequence || !box.width) {
      current.blank();
      if (monitor === 'program' && !secondary) programFeed(store).publish(null);
      lastRequest.current = null;
    } else {
      // Captions show over the Program monitor, as in Premiere.
      lastRequest.current = {
        project,
        sequence,
        frame,
        scale,
        captions: monitor === 'program' && !secondary,
        proxies,
      };
      current.show(lastRequest.current);
    }
  }, [
    project,
    sequence,
    frame,
    scale,
    proxies,
    pixels.width,
    pixels.height,
    box.width,
    monitor,
    store,
    secondary,
  ]);

  return (
    <div
      ref={viewport}
      className={styles.viewport}
      data-zoomed={settings.zoom !== 'fit' || undefined}
    >
      <div className={styles.stage}>
        <div
          ref={attach}
          className={styles.frame}
          style={{ width: box.width, height: box.height }}
          hidden={!sequence}
        >
          {settings.safeMargins && !secondary && (
            <>
              <div className={styles.safe} style={{ inset: '5%' }} />
              <div className={styles.safe} style={{ inset: '10%' }} />
            </>
          )}
          {children}
        </div>
      </div>
      {!sequence && <div className={styles.empty}>{empty}</div>}
      {failed && (
        <div className={styles.empty}>This monitor needs WebGL 2, which isn’t available.</div>
      )}
    </div>
  );
}
