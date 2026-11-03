/** Bars that move with the sound of local files. It takes Web Audio, so streams have none. */
import { useEffect, useRef } from 'react';

import { usePlayerStore } from '@/stores/player';

import { existingAudioGraph } from '../../shared/audio/graph';

import styles from './Visualizer.module.css';

const BARS = 48;
const LOWEST = 40;
const HIGHEST = 16000;

/** Bins of the analyser for each bar, spaced the way ears hear pitch. */
export function barRanges(bins: number, sampleRate: number, bars = BARS): [number, number][] {
  const hertzPerBin = sampleRate / 2 / bins;
  const ratio = Math.pow(HIGHEST / LOWEST, 1 / bars);
  return Array.from({ length: bars }, (_, i) => {
    const from = Math.floor((LOWEST * ratio ** i) / hertzPerBin);
    const to = Math.floor((LOWEST * ratio ** (i + 1)) / hertzPerBin);
    return [Math.min(bins - 1, from), Math.min(bins, Math.max(from + 1, to))];
  });
}

export function Visualizer() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const playing = usePlayerStore((s) => s.status === 'playing');

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext('2d');
    if (!element || !context) return;
    const clear = () => context.clearRect(0, 0, element.width, element.height);
    const graph = existingAudioGraph();
    const quiet = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!playing || !graph || quiet) {
      clear();
      return;
    }
    const { analyser } = graph;
    const data = new Uint8Array(analyser.frequencyBinCount);
    const ranges = barRanges(analyser.frequencyBinCount, graph.context.sampleRate);
    let frame = 0;
    let tick = 0;
    let colour = getComputedStyle(element).color;

    const draw = () => {
      frame = requestAnimationFrame(draw);
      // The theme and the cover can change while it runs; no need to check each frame.
      if (++tick % 60 === 0) colour = getComputedStyle(element).color;
      const scale = window.devicePixelRatio || 1;
      const width = Math.round(element.clientWidth * scale);
      const height = Math.round(element.clientHeight * scale);
      if (element.width !== width || element.height !== height) {
        element.width = width;
        element.height = height;
      }
      analyser.getByteFrequencyData(data);
      clear();
      context.fillStyle = colour;
      const step = width / ranges.length;
      const barWidth = Math.max(1, step * 0.62);
      ranges.forEach(([from, to], i) => {
        let peak = 0;
        for (let bin = from; bin < to; bin++) peak = Math.max(peak, data[bin] ?? 0);
        const level = (peak / 255) ** 1.6;
        const barHeight = Math.max(scale * 1.5, level * height);
        context.globalAlpha = 0.35 + level * 0.65;
        context.fillRect(i * step, height - barHeight, barWidth, barHeight);
      });
      context.globalAlpha = 1;
    };
    draw();
    return () => {
      cancelAnimationFrame(frame);
      clear();
    };
  }, [playing]);

  return <canvas ref={canvas} className={styles.visualizer} aria-hidden />;
}
