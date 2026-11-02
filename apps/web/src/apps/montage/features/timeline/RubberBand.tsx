/**
 * A clip's rubber band, as in Premiere: one setting (a video clip's
 * Opacity, an audio clip's Volume level) drawn across the clip with a dot per keyframe. With the Selection or Pen
 * tool, drag the line to raise or lower it (between keyframes, the two
 * either side), drag a dot to move that keyframe, Ctrl-click the line (or
 * click it with the Pen) to add one, and Alt-click a dot to remove it.
 */
import { useRef, useState } from 'react';

import { editSequence } from '../../shared/commands/sequence';
import { updateParam } from '../../shared/edit/effects';
import { keyframeAt, removeKeyframes, toggleKeyframe } from '../../shared/effects/keyframes';
import { expandSelection } from '../../shared/model/lookup';
import type { Clip, Effect, Param, Sequence } from '../../shared/model/types';
import { paramAt } from '../../shared/render/params';
import { useMontage, useMontageStore } from '../../shared/store/store';
import { bandPath, bandSpace, moveKey, raise, segmentKeys, type BandScale } from './band';
import styles from './Timeline.module.css';

interface Props {
  clip: Clip;
  /** The effect whose setting the band draws. */
  effect: Effect;
  /** The setting, what dragging the line is called in History, and its value when unset. */
  param: { key: string; label: string; fallback: number };
  scale: BandScale;
  sequence: Sequence;
  /** The clip's width, and the visible part of it, in pixels. */
  width: number;
  from: number;
  to: number;
  top: number;
  height: number;
  locked: boolean;
}

type Drag =
  | { kind: 'segment'; times: number[]; grabbed: number; label: string }
  | { kind: 'key'; time: number; bounds: [number, number]; label: string };

export function RubberBand({
  clip,
  effect,
  param: setting,
  scale,
  sequence,
  width,
  from,
  to,
  top,
  height,
  locked,
}: Props) {
  const store = useMontageStore();
  const tool = useMontage((s) => s.tool);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ drag: Drag; start: Param } | null>(null);
  const [draft, setDraft] = useState<Param | null>(null);
  const [readout, setReadout] = useState<{ x: number; text: string } | null>(null);
  const saved = effect.params[setting.key] ?? { value: setting.fallback, keyframes: null };
  const param = draft ?? saved;
  const space = bandSpace(clip, sequence, width / Math.max(1, clip.duration));
  const editable = !locked && (tool === 'selection' || tool === 'pen');
  const frozen = clip.speed === 0;

  /** The pointer's place on the band: pixels from the clip's left, and the value there. */
  const point = (event: React.PointerEvent) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return { x: 0, value: setting.fallback };
    const x = event.clientX - box.left + from;
    return { x, value: scale.value(1 - (event.clientY - box.top) / height) };
  };

  const valueAt = (p: Param, time: number) => {
    const value = paramAt(p, time);
    return typeof value === 'number' ? value : setting.fallback;
  };
  const numberOf = (value: Param['value']) =>
    typeof value === 'number' ? value : setting.fallback;

  const begin = (event: React.PointerEvent<SVGElement>, next: Drag, start: Param) => {
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const state = store.getState();
    if (!state.selectedClips.includes(clip.id))
      state.set({ selectedClips: expandSelection(sequence, [clip.id], state.linkedSelection) });
    drag.current = { drag: next, start };
    setDraft(start);
  };

  const onLineDown = (event: React.PointerEvent<SVGElement>) => {
    if (event.button !== 0 || !editable) return;
    const { x } = point(event);
    const time = space.timeAt(x);
    if ((tool === 'pen' || event.ctrlKey) && !frozen && !keyframeAt(saved, time)) {
      const added = toggleKeyframe(saved, time);
      begin(event, { kind: 'key', time, bounds: bounds(), label: 'Add Keyframe' }, added);
      return;
    }
    const times = segmentKeys(saved, time);
    begin(event, { kind: 'segment', times, grabbed: time, label: setting.label }, saved);
  };

  const onKeyDown = (event: React.PointerEvent<SVGElement>, time: number) => {
    if (event.button !== 0 || !editable) return;
    if (event.altKey) {
      event.stopPropagation();
      commit('Remove Keyframe', removeKeyframes(saved, [time]));
      return;
    }
    begin(event, { kind: 'key', time, bounds: bounds(), label: 'Move Keyframe' }, saved);
  };

  /** The source seconds the clip covers, which keyframes stay inside. */
  const bounds = (): [number, number] => {
    const a = space.timeAt(0);
    const b = space.timeAt(width);
    return [Math.min(a, b), Math.max(a, b)];
  };

  const onPointerMove = (event: React.PointerEvent<SVGElement>) => {
    const current = drag.current;
    if (!current) return;
    const { x, value } = point(event);
    const { drag: gesture, start } = current;
    if (gesture.kind === 'segment') {
      const by = value - valueAt(start, gesture.grabbed);
      const next = raise(start, gesture.times, by, scale);
      setDraft(next);
      setReadout({ x, text: scale.format(valueAt(next, gesture.grabbed)) });
      return;
    }
    const moved = moveKey(start, gesture.time, space.timeAt(x), value, gesture.bounds, scale);
    setDraft(moved.param);
    setReadout({ x: space.xOf(moved.time), text: scale.format(valueAt(moved.param, moved.time)) });
  };

  const commit = (label: string, next: Param) => {
    editSequence(store, label, ({ sequence: current }) =>
      updateParam(current, clip.id, effect.id, setting.key, setting.fallback, () => next),
    );
  };

  const onPointerUp = (event: React.PointerEvent<SVGElement>, cancelled: boolean) => {
    const current = drag.current;
    if (!current) return;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    if (!cancelled && draft && draft !== saved) commit(current.drag.label, draft);
    setDraft(null);
    setReadout(null);
  };

  const shown = Math.max(0, to - from);
  const keys = frozen ? [] : (param.keyframes ?? []);
  const handlers = {
    onPointerMove,
    onPointerUp: (event: React.PointerEvent<SVGElement>) => {
      onPointerUp(event, false);
    },
    onPointerCancel: (event: React.PointerEvent<SVGElement>) => {
      onPointerUp(event, true);
    },
    onDoubleClick: (event: React.MouseEvent) => {
      event.stopPropagation();
    },
  };

  return (
    <>
      <svg
        ref={svg}
        className={styles.band}
        data-editable={editable || undefined}
        data-tool={tool}
        style={{ left: from, top, width: shown, height }}
        width={shown}
        height={height}
      >
        <g transform={`translate(${String(-from)} 0)`}>
          <path className={styles.bandLine} d={bandPath(param, space, from, to, height, scale)} />
          <path
            className={styles.bandHit}
            d={bandPath(param, space, from, to, height, scale)}
            onPointerDown={onLineDown}
            {...handlers}
          />
          {keys.map((key, index) => {
            const x = space.xOf(key.time);
            if (x < from - 4 || x > to + 4) return null;
            const y = height * (1 - scale.fraction(numberOf(key.value)));
            return (
              <circle
                // By position, so a dragged keyframe keeps its element and pointer capture.
                key={index}
                className={styles.bandKey}
                cx={x}
                cy={y}
                r={3}
                onPointerDown={(event) => {
                  onKeyDown(event, key.time);
                }}
                {...handlers}
              >
                <title>{scale.format(numberOf(key.value))}</title>
              </circle>
            );
          })}
        </g>
      </svg>
      {readout && (
        <div className={styles.bandReadout} style={{ left: readout.x + 6, top }}>
          {readout.text}
        </div>
      )}
    </>
  );
}
