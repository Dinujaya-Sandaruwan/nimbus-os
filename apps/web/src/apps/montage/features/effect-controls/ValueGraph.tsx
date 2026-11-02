/**
 * The graphs under an animated setting in Effect Controls. The value
 * graph draws the setting across the clip with its keyframes, which drag
 * up and down to change their value (a click goes to one), and Bezier
 * keyframes' handles, which drag to reach further or less far towards
 * the next keyframe. The velocity graph below shows how fast it changes.
 */
import { useMemo, useRef } from 'react';

import { setPlayhead } from '../../shared/commands/sequence';
import type { ParamDef } from '../../shared/effects/types';
import type { Clip, Param, ParamValue, Sequence } from '../../shared/model/types';
import { useMontageStore } from '../../shared/store/store';
import * as act from './actions';
import styles from './EffectControls.module.css';
import {
  graphRange,
  influenceHandles,
  influenceTo,
  timeAtFraction,
  valueSamples,
  velocitySamples,
  type Handle,
  type Sample,
} from './graph';
import { frameOfTime, laneFraction } from './lane';

interface Props {
  def: ParamDef;
  name: string;
  param: Param;
  fallback: ParamValue;
  target: act.ParamRef;
  clip: Clip;
  sequence: Sequence;
}

/** Points along each curve; enough to look smooth at any panel width. */
const SAMPLES = 240;
/** How far the pointer moves before a press on a keyframe drags it. */
const SLOP = 2;

const label = (value: number) => String(Math.round(value * 100) / 100);

/** A curve as an SVG path in a 1 × 1 box, `y` giving each value's height from the top. */
function curve(samples: readonly Sample[], y: (value: number) => number): string {
  return samples.map((s, i) => `${i ? 'L' : 'M'}${String(s.at)} ${String(y(s.value))}`).join(' ');
}

export function ValueGraph({ def, name, param, fallback, target, clip, sequence }: Props) {
  const store = useMontageStore();
  const lane = useRef<HTMLDivElement>(null);
  const samples = useMemo(
    () => valueSamples(param, clip, sequence, SAMPLES),
    [param, clip, sequence],
  );
  const velocity = useMemo(
    () => velocitySamples(samples, clip, sequence),
    [samples, clip, sequence],
  );
  const [min, max] = graphRange(samples.map((s) => s.value));
  // Velocity is drawn about a zero line, as fast either way.
  const [, speed] = graphRange([0, ...velocity.map((v) => Math.abs(v.value))]);
  const y = (value: number) => (max - value) / (max - min);
  const vy = (value: number) => 0.5 - value / (2 * speed);
  const keys = param.keyframes ?? [];
  const at = (time: number) => laneFraction(clip, frameOfTime(clip, sequence, time));
  const handles = influenceHandles(keys);

  /** The value a keyframe dragged `dy` pixels down from `start` takes, held to the setting's limits. */
  const valueBy = (start: number, dy: number, height: number) => {
    const raw = start - (dy / height) * (max - min);
    const step = def.step ?? 0.01;
    const stepped = Math.round(raw / step) * step;
    const held = Math.min(def.hardMax ?? Infinity, Math.max(def.hardMin ?? -Infinity, stepped));
    return Number(held.toFixed(6));
  };

  const dragKey = (event: React.PointerEvent<HTMLElement>, time: number, value: number) => {
    if (event.button !== 0 || !lane.current) return;
    event.preventDefault();
    const grip = event.currentTarget;
    grip.setPointerCapture(event.pointerId);
    const { height } = lane.current.getBoundingClientRect();
    const from = event.clientY;
    let set: ((value: ParamValue) => void) | null = null;
    const move = (e: PointerEvent) => {
      if (!set && Math.abs(e.clientY - from) < SLOP) return;
      set ??= act.dragParam(store, target, name, fallback, time);
      set(valueBy(value, e.clientY - from, height));
    };
    const up = () => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      grip.removeEventListener('pointercancel', up);
      if (!set) setPlayhead(store, Math.round(frameOfTime(clip, sequence, time)));
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  };

  const dragHandle = (event: React.PointerEvent<HTMLElement>, handle: Handle) => {
    if (event.button !== 0 || !lane.current) return;
    event.preventDefault();
    const grip = event.currentTarget;
    grip.setPointerCapture(event.pointerId);
    const rect = lane.current.getBoundingClientRect();
    const set = act.dragInfluence(store, target, fallback, handle.time, handle.side);
    const move = (e: PointerEvent) => {
      const fraction = (e.clientX - rect.left) / Math.max(1, rect.width);
      set(influenceTo(keys, handle, timeAtFraction(clip, sequence, fraction)));
    };
    const up = () => {
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', up);
      grip.removeEventListener('pointercancel', up);
    };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', up);
    grip.addEventListener('pointercancel', up);
  };

  const place = (x: number, top: number) => ({
    left: `${String(x * 100)}%`,
    top: `${String(top * 100)}%`,
  });

  return (
    <>
      <div className={styles.row} data-graph="value">
        <div className={styles.graphScale}>
          <span>{label(max)}</span>
          <span>{label(min)}</span>
        </div>
        <div
          ref={lane}
          className={`${styles.lane} ${styles.graph}`}
          role="group"
          aria-label={`${name} value graph`}
        >
          <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
            <path className={styles.graphCurve} d={curve(samples, y)} />
            {handles.map((h) => (
              <line
                key={`${String(h.time)}${h.side}`}
                className={styles.graphArm}
                x1={at(h.time)}
                y1={y(h.value)}
                x2={at(h.reach)}
                y2={y(h.value)}
              />
            ))}
          </svg>
          {handles.map((h) => (
            <span
              key={`${String(h.time)}${h.side}`}
              className={styles.graphHandle}
              style={place(at(h.reach), y(h.value))}
              aria-label={`Keyframe ${h.side === 'in' ? 'incoming' : 'outgoing'} influence`}
              onPointerDown={(event) => {
                dragHandle(event, h);
              }}
            />
          ))}
          {keys.map((k) => {
            const value = k.value;
            if (typeof value !== 'number') return null;
            return (
              <span
                key={k.time}
                className={styles.graphKey}
                style={place(at(k.time), y(value))}
                aria-label={`Keyframe at ${k.time.toFixed(2)}s: ${label(value)}`}
                onPointerDown={(event) => {
                  dragKey(event, k.time, value);
                }}
              />
            );
          })}
        </div>
      </div>
      <div className={styles.row} data-graph="velocity">
        <div className={styles.graphScale}>
          <span>{label(speed)}/s</span>
          <span>{label(-speed)}/s</span>
        </div>
        <div
          className={`${styles.lane} ${styles.graph}`}
          role="img"
          aria-label={`${name} velocity graph`}
        >
          <svg viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden>
            <line className={styles.graphZero} x1={0} y1={0.5} x2={1} y2={0.5} />
            <path className={styles.graphCurve} d={curve(velocity, vy)} />
          </svg>
        </div>
      </div>
    </>
  );
}
