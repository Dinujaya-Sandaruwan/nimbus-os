import { useEffect, useState } from 'react';

import { barsInFrame, barsSettled, readBars, type BarReading } from './bakedBars';

const SAMPLE_EVERY_MS = 3000;
const SIZE = { width: 24, height: 180 };

/** Kept while the page lives, so a film's subtitles only settle the first time it plays. */
const readings = new Map<string, BarReading>();

function sampleFrame(video: HTMLVideoElement, canvas: HTMLCanvasElement): number | null {
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context || video.videoWidth === 0) return null;
  context.drawImage(video, 0, 0, SIZE.width, SIZE.height);
  try {
    const { data } = context.getImageData(0, 0, SIZE.width, SIZE.height);
    return barsInFrame(data, SIZE.width, SIZE.height);
  } catch {
    // A film from another origin can't be read, and is treated as having no bars.
    return 0;
  }
}

/** The share of a film's height that each black bar drawn into its frames takes, once known. */
export function useBakedBars(video: HTMLVideoElement | null, playing: boolean, id: string): number {
  const [found, setFound] = useState<{ id: string; share: number } | null>(null);

  useEffect(() => {
    const before = readings.get(id);
    if (!video || !playing || (before && barsSettled(before))) return;
    const canvas = document.createElement('canvas');
    canvas.width = SIZE.width;
    canvas.height = SIZE.height;
    const timer = setInterval(() => {
      const share = sampleFrame(video, canvas);
      if (share === null) return;
      const reading = readBars(readings.get(id) ?? null, share);
      readings.set(id, reading);
      setFound({ id, share: reading.trusted });
      if (barsSettled(reading)) clearInterval(timer);
    }, SAMPLE_EVERY_MS);
    return () => clearInterval(timer);
  }, [video, playing, id]);

  return found?.id === id ? found.share : (readings.get(id)?.trusted ?? 0);
}
