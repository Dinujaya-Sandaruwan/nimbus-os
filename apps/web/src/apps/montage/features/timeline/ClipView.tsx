/**
 * A clip on the timeline: its name, a strip of pictures for video or the
 * waveform for audio, its markers, its Opacity or Volume rubber band, and
 * whether it's selected, disabled, offline or has effects. Only the part
 * in view is drawn.
 */
import { memo, useEffect, useRef } from 'react';

import { drawWaveform } from '../../shared/media/draw';
import { getThumbnail } from '../../shared/media/thumbnails';
import { getPeaks } from '../../shared/media/waveform';
import { labelColor, markerColor } from '../../shared/model/labels';
import { sourceTime } from '../../shared/model/lookup';
import type { Clip, Sequence, SourceItem, TrackKind } from '../../shared/model/types';
import { dbToGain } from '../../shared/playback/gain';
import { effectOf } from '../../shared/render/params';
import { pictureTime } from '../../shared/render/remap';
import { framesToSeconds } from '../../shared/time';
import { useDocumentTheme } from '../../shared/ui/useDocumentTheme';
import styles from './Timeline.module.css';
import { OPACITY_SCALE, VOLUME_SCALE, type BandScale } from './band';
import { RubberBand } from './RubberBand';

interface Props {
  clip: Clip;
  kind: TrackKind;
  sequence: Sequence;
  item: SourceItem | null;
  offline: boolean;
  selected: boolean;
  /** On a locked track, which keeps its rubber band from being dragged. */
  locked: boolean;
  /** Where the clip starts, in lane pixels. */
  left: number;
  top: number;
  width: number;
  height: number;
  /** The lanes' visible width, to draw only what shows. */
  laneWidth: number;
}

const TITLE = 14;
/** Clips shorter than this show no rubber band. */
const BAND_HEIGHT = 16;

/** Tiles pictures of the clip's source across the canvas, each from the frame at its left. */
function drawPictures(
  canvas: HTMLCanvasElement,
  path: string,
  times: number[],
  tile: number,
  isLive: () => boolean,
) {
  const context = canvas.getContext('2d');
  if (!context) return;
  context.clearRect(0, 0, canvas.width, canvas.height);
  for (const [index, time] of times.entries())
    void getThumbnail(path, time, Math.round(tile)).then((picture) => {
      if (!picture || !isLive()) return;
      const scale = canvas.height / picture.height;
      context.drawImage(picture, index * tile, 0, picture.width * scale, canvas.height);
    });
}

/** The setting a clip's rubber band shows, as in Premiere: Opacity on video, Volume on audio. */
function bandOf(clip: Clip, kind: TrackKind) {
  const effect = effectOf(clip, kind === 'audio' ? 'volume' : 'opacity');
  if (!effect) return null;
  const [param, scale]: [{ key: string; label: string; fallback: number }, BandScale] =
    kind === 'audio'
      ? [{ key: 'level', label: 'Volume Level', fallback: 0 }, VOLUME_SCALE]
      : [{ key: 'opacity', label: 'Opacity', fallback: 100 }, OPACITY_SCALE];
  return { effect, param, scale };
}

export const ClipView = memo(function ClipView({
  clip,
  kind,
  sequence,
  item,
  offline,
  selected,
  locked,
  left,
  top,
  width,
  height,
  laneWidth,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const theme = useDocumentTheme();
  // Only the visible part gets a canvas, so long clips at high zoom stay cheap.
  const from = Math.max(0, -left);
  const to = Math.min(width, laneWidth - left);
  const shown = Math.max(0, Math.round(to - from));
  const pictureHeight = Math.max(0, height - TITLE - 2);
  const path = item?.kind === 'media' && !offline ? item.path : null;
  const scale = window.devicePixelRatio || 1;
  const hasEffects = clip.effects.some((e) => !e.intrinsic);
  const perFrame = width / Math.max(1, clip.duration);
  const band = bandOf(clip, kind);

  useEffect(() => {
    const target = canvas.current;
    if (!target || !path || !shown || pictureHeight < 8 || item?.kind !== 'media') return;
    let live = true;
    const isLive = () => live;
    const frameAt = (x: number) =>
      clip.start + Math.min(clip.duration - 1, Math.floor(x / perFrame));
    if (kind === 'audio') {
      if (clip.speed === 0) return;
      void getPeaks(path).then((peaks) => {
        if (!peaks || !live) return;
        const a = sourceTime(clip, sequence, frameAt(from));
        const b =
          sourceTime(clip, sequence, frameAt(to - 1)) +
          framesToSeconds(1, sequence.rate) * clip.speed;
        drawWaveform(target, peaks, Math.min(a, b), Math.max(a, b), dbToGain(clip.gain));
      });
    } else if (item.info.hasVideo || item.info.still) {
      const aspect = item.info.width / Math.max(1, item.info.height) || 16 / 9;
      const tile = pictureHeight * scale * aspect;
      const count = Math.min(40, Math.ceil((shown * scale) / tile));
      // As played, after any Time Remapping.
      const times = Array.from({ length: count }, (_, i) =>
        pictureTime(clip, sequence, frameAt(from + (i * tile) / scale)),
      );
      drawPictures(target, path, times, tile, isLive);
    }
    return () => {
      live = false;
    };
  }, [clip, kind, sequence, item, path, from, to, shown, pictureHeight, perFrame, scale, theme]);

  const color =
    item?.kind === 'generated' && item.generator === 'color-matte'
      ? item.color
      : labelColor(clip.label);
  const speed = clip.speed !== 1 || clip.reversed;

  return (
    <div
      className={styles.clip}
      data-clip={clip.id}
      data-kind={kind}
      data-selected={selected || undefined}
      data-disabled={!clip.enabled || undefined}
      data-offline={offline || undefined}
      style={{ left, top, width: Math.max(1, width), height, ['--clip' as string]: color }}
    >
      {path && shown > 0 && pictureHeight >= 8 && (
        <canvas
          ref={canvas}
          className={styles.clipCanvas}
          style={{ left: from, width: shown }}
          width={Math.round(shown * scale)}
          height={Math.round(pictureHeight * scale)}
        />
      )}
      {width > 12 && (
        <div className={styles.clipTitle} style={{ paddingLeft: 4 + from }}>
          {hasEffects && <span className={styles.fx}>fx</span>}
          <span>
            {offline ? 'Media Offline' : clip.name}
            {speed && ` [${clip.reversed ? '-' : ''}${String(Math.round(clip.speed * 100))}%]`}
          </span>
        </div>
      )}
      {band && pictureHeight >= BAND_HEIGHT && shown > 0 && (
        <RubberBand
          clip={clip}
          {...band}
          sequence={sequence}
          width={width}
          from={from}
          to={from + shown}
          top={height - pictureHeight}
          height={pictureHeight}
          locked={locked}
        />
      )}
      {clip.markers.map((marker) => {
        const frames =
          (marker.time - clip.sourceIn) / framesToSeconds(1, sequence.rate) / (clip.speed || 1);
        if (frames < 0 || frames > clip.duration) return null;
        return (
          <div
            key={marker.id}
            className={styles.clipMarker}
            style={{ left: frames * perFrame, background: markerColor(marker.color) }}
          />
        );
      })}
    </div>
  );
});
