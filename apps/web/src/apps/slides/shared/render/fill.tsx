import type { CSSProperties, ReactNode } from 'react';

import { colorHex } from '../model/resolve';
import type { Deck, Fill, GradientStop, Master } from '../model/types';

import { mediaUrl } from './media';

function rgba(color: string, alpha: number | undefined, master: Master): string {
  const hex = colorHex(color, master);
  if (alpha === undefined || alpha >= 1) return hex;
  const value = parseInt(hex.slice(1), 16);
  return `rgb(${(value >> 16) & 255} ${(value >> 8) & 255} ${value & 255} / ${alpha})`;
}

/** A fill as CSS, for the slide's background and table cells. */
export function fillCss(fill: Fill | undefined, master: Master, deck: Deck): CSSProperties {
  if (!fill || fill.type === 'none') return {};
  if (fill.type === 'solid') return { backgroundColor: rgba(fill.color, fill.alpha, master) };
  if (fill.type === 'gradient') {
    const stops = fill.stops
      .map((stop) => `${rgba(stop.color, stop.alpha, master)} ${stop.pos * 100}%`)
      .join(', ');
    return {
      backgroundImage: fill.radial
        ? `radial-gradient(circle, ${stops})`
        : `linear-gradient(${fill.angle + 90}deg, ${stops})`,
    };
  }
  const url = mediaUrl(deck.media[fill.media]);
  return {
    backgroundImage: `url("${url}")`,
    backgroundSize: fill.tile ? 'auto' : 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: fill.tile ? 'repeat' : 'no-repeat',
  };
}

const stopElement = (stop: GradientStop, index: number, master: Master) => (
  <stop
    key={index}
    offset={stop.pos}
    stopColor={colorHex(stop.color, master)}
    {...(stop.alpha === undefined ? {} : { stopOpacity: stop.alpha })}
  />
);

/** The paint of an SVG shape, with any definition it needs. */
export function svgPaint(
  fill: Fill | undefined,
  id: string,
  master: Master,
  deck: Deck,
  w: number,
  h: number,
): { paint: string; opacity?: number; defs?: ReactNode } {
  if (!fill || fill.type === 'none') return { paint: 'none' };
  if (fill.type === 'solid')
    return {
      paint: colorHex(fill.color, master),
      ...(fill.alpha === undefined ? {} : { opacity: fill.alpha }),
    };
  if (fill.type === 'gradient') {
    const stops = fill.stops.map((stop, index) => stopElement(stop, index, master));
    return {
      paint: `url(#${id})`,
      defs: fill.radial ? (
        <radialGradient id={id}>{stops}</radialGradient>
      ) : (
        <linearGradient id={id} gradientTransform={`rotate(${fill.angle} 0.5 0.5)`}>
          {stops}
        </linearGradient>
      ),
    };
  }
  const url = mediaUrl(deck.media[fill.media]);
  return {
    paint: `url(#${id})`,
    defs: (
      <pattern id={id} patternUnits="userSpaceOnUse" width={w} height={h}>
        <image href={url} width={w} height={h} preserveAspectRatio="xMidYMid slice" />
      </pattern>
    ),
  };
}
