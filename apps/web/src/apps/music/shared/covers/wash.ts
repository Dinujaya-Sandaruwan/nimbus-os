/** The colour wash behind Now Playing and the player: the liveliest colour in the cover. */
import { useEffect, useState } from 'react';

import { generatedAccent } from './generated';

const SAMPLE = 24;

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === red) h = (green - blue) / d + (green < blue ? 6 : 0);
  else if (max === green) h = (blue - red) / d + 2;
  else h = (red - green) / d + 4;
  return [h * 60, s, l];
}

/**
 * The most vivid colour in RGBA pixel data, kept to a lightness and saturation
 * that read in both themes. Groups pixels by hue so a large area beats one
 * bright speck. Null when the picture is all greys.
 */
export function pickWash(pixels: Uint8ClampedArray | number[]): string | null {
  const buckets = new Map<number, { weight: number; h: number; s: number; l: number }>();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const alpha = pixels[i + 3] ?? 0;
    if (alpha < 128) continue;
    const [h, s, l] = rgbToHsl(pixels[i] ?? 0, pixels[i + 1] ?? 0, pixels[i + 2] ?? 0);
    if (s < 0.18 || l < 0.08 || l > 0.94) continue;
    const key = Math.round(h / 24);
    const weight = s * (1 - Math.abs(l - 0.5));
    const bucket = buckets.get(key) ?? { weight: 0, h: 0, s: 0, l: 0 };
    bucket.h += h * weight;
    bucket.s += s * weight;
    bucket.l += l * weight;
    bucket.weight += weight;
    buckets.set(key, bucket);
  }
  let best: { weight: number; h: number; s: number; l: number } | null = null;
  for (const bucket of buckets.values()) if (!best || bucket.weight > best.weight) best = bucket;
  if (!best || best.weight <= 0) return null;
  const hue = Math.round(best.h / best.weight);
  const saturation = Math.round(Math.max(0.45, Math.min(0.85, best.s / best.weight)) * 100);
  const lightness = Math.round(Math.max(0.35, Math.min(0.65, best.l / best.weight)) * 100);
  return `hsl(${hue} ${saturation}% ${lightness}%)`;
}

const cache = new Map<string, string | null>();

function washOfPicture(src: string): Promise<string | null> {
  const known = cache.get(src);
  if (known !== undefined) return Promise.resolve(known);
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      let wash: string | null = null;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = SAMPLE;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (context) {
          context.drawImage(image, 0, 0, SAMPLE, SAMPLE);
          wash = pickWash(context.getImageData(0, 0, SAMPLE, SAMPLE).data);
        }
      } catch {
        // A picture the browser won't let us read just has no wash of its own.
      }
      cache.set(src, wash);
      resolve(wash);
    };
    image.onerror = () => resolve(null);
    image.src = src;
  });
}

/** The wash for a song: from its picture, else a colour of its own. */
export function useWash(src: string | undefined, title: string, artist: string): string {
  const fallback = generatedAccent(title, artist);
  const [washes, setWashes] = useState<Record<string, string | null>>({});
  const readable = src !== undefined && !src.startsWith('data:');
  useEffect(() => {
    if (!readable) return;
    let current = true;
    void washOfPicture(src).then((wash) => {
      if (current) setWashes((w) => ({ ...w, [src]: wash }));
    });
    return () => {
      current = false;
    };
  }, [src, readable]);
  return (readable ? washes[src] : null) ?? fallback;
}
