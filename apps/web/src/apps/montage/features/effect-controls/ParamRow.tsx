/**
 * One setting in Effect Controls: the stopwatch that animates it, its name
 * and value, the Go to / Add-Remove Keyframe buttons once it's animated,
 * and its keyframes in the lane, which drag to move and right-click for
 * their interpolation. An animated number opens its value and velocity
 * graphs below.
 */
import { ChartSpline, ChevronLeft, ChevronRight, Diamond, Timer } from 'lucide-react';
import { useRef, useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';

import { setPlayhead } from '../../shared/commands/sequence';
import { adjacentKeyframe, keyframeAt, type KeyframeShape } from '../../shared/effects/keyframes';
import { choiceOptions, isAnimatable, type ParamDef } from '../../shared/effects/types';
import type { Clip, Keyframe, Param, ParamValue, Sequence } from '../../shared/model/types';
import { useMontageStore } from '../../shared/store/store';
import * as act from './actions';
import { ValueControl } from '../../shared/ui/ValueControl';
import styles from './EffectControls.module.css';
import { frameOfTime, laneFraction, secondsPerFrame } from './lane';
import { ValueGraph } from './ValueGraph';

interface Props {
  def: ParamDef;
  /** Shown instead of the definition's name, e.g. Scale Height. */
  name?: string;
  param: Param | undefined;
  /** The value at the playhead. */
  value: ParamValue;
  fallback: ParamValue;
  target: act.ParamRef;
  /** The playhead in the clip's source seconds. */
  time: number;
  clip: Clip;
  sequence: Sequence;
  depth: number;
  disabled?: boolean;
  /** Keyframes only, no field (a mask's path, which is drawn in the Program monitor). */
  noField?: boolean;
}

const SHAPES: { label: string; shape: KeyframeShape }[] = [
  { label: 'Linear', shape: 'linear' },
  { label: 'Bezier', shape: 'bezier' },
  { label: 'Auto Bezier', shape: 'auto-bezier' },
  { label: 'Hold', shape: 'hold' },
  { label: 'Ease In', shape: 'ease-in' },
  { label: 'Ease Out', shape: 'ease-out' },
];

function KeyframeMark({ keyframe, props }: { keyframe: Keyframe; props: Props }) {
  const store = useMontageStore();
  const { clip, sequence, target, fallback } = props;
  const drag = useRef<{ x: number; width: number; move: ((by: number) => void) | null } | null>(
    null,
  );
  const frame = frameOfTime(clip, sequence, keyframe.time);
  const at = laneFraction(clip, frame);
  if (at < 0 || at > 1) return null;
  return (
    <button
      type="button"
      className={styles.keyframe}
      style={{ left: `${String(at * 100)}%` }}
      data-shape={keyframe.interpolation}
      aria-label={`Keyframe at ${keyframe.time.toFixed(2)}s`}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        const lane = event.currentTarget.parentElement?.getBoundingClientRect().width ?? 1;
        drag.current = { x: event.clientX, width: lane, move: null };
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (!current) return;
        const frames = Math.round(((event.clientX - current.x) / current.width) * clip.duration);
        if (!current.move && !frames) return;
        current.move ??= act.dragKeys(store, target, fallback, [keyframe.time]);
        current.move(frames * secondsPerFrame(clip, sequence));
      }}
      onPointerUp={() => {
        const moved = drag.current?.move;
        drag.current = null;
        if (!moved) setPlayhead(store, Math.round(frame));
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        openContextMenu(event, [
          ...SHAPES.map(({ label, shape }) => ({
            label,
            onSelect: () => {
              act.shapeKeys(store, target, fallback, [keyframe.time], shape);
            },
          })),
          { type: 'separator' as const },
          {
            label: 'Delete',
            onSelect: () => {
              act.removeKeys(store, target, fallback, [keyframe.time]);
            },
          },
        ]);
      }}
    />
  );
}

export function ParamRow(props: Props) {
  const store = useMontageStore();
  const { def, param, value, fallback, target, time, clip, sequence, depth, disabled } = props;
  const name = props.name ?? def.name;
  const animatable = isAnimatable(def);
  const animated = Boolean(param?.keyframes);
  const here = param ? keyframeAt(param, time) : null;
  const [graphs, setGraphs] = useState(false);
  const graphable = def.kind === 'number' && Boolean(param?.keyframes?.length);
  const seekTo = (to: number | null) => {
    if (to !== null) setPlayhead(store, Math.round(frameOfTime(clip, sequence, to)));
  };
  // Clips playing backwards meet their later source keyframes first.
  const ahead: 1 | -1 = secondsPerFrame(clip, sequence) < 0 ? -1 : 1;

  return (
    <>
      <div className={styles.row} data-disabled={disabled || undefined}>
        <div className={styles.setting} style={{ paddingLeft: 8 + depth * 14 }}>
          {animatable ? (
            <button
              type="button"
              className={styles.stopwatch}
              aria-label={`Toggle animation for ${name}`}
              title="Toggle animation"
              aria-pressed={animated}
              disabled={disabled}
              onClick={() => {
                act.toggleStopwatch(store, target, name, fallback, time);
              }}
            >
              <Timer size={12} />
            </button>
          ) : (
            <span className={styles.stopwatchSpace} />
          )}
          <span className={styles.name} title={name}>
            {name}
          </span>
          <span className={styles.value}>
            {!props.noField && (
              <ValueControl
                def={def.tracks ? { ...def, options: choiceOptions(def, sequence) } : def}
                value={value}
                disabled={disabled}
                onScrub={() => act.dragParam(store, target, name, fallback, time)}
                onSet={(next) => {
                  act.setParamValue(store, target, name, fallback, next, time);
                }}
              />
            )}
          </span>
          {animated && param && (
            <span className={styles.keyNav}>
              <button
                type="button"
                aria-label="Go to Previous Keyframe"
                title="Go to Previous Keyframe"
                onClick={() => {
                  seekTo(adjacentKeyframe(param, time, ahead === 1 ? -1 : 1));
                }}
              >
                <ChevronLeft size={11} />
              </button>
              <button
                type="button"
                aria-label="Add/Remove Keyframe"
                title="Add/Remove Keyframe"
                aria-pressed={here !== null}
                onClick={() => {
                  act.toggleKey(store, target, name, fallback, time);
                }}
              >
                <Diamond size={10} fill={here ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                aria-label="Go to Next Keyframe"
                title="Go to Next Keyframe"
                onClick={() => {
                  seekTo(adjacentKeyframe(param, time, ahead));
                }}
              >
                <ChevronRight size={11} />
              </button>
              {graphable && (
                <button
                  type="button"
                  aria-label="Show Value and Velocity Graphs"
                  title="Value and velocity graphs"
                  aria-pressed={graphs}
                  onClick={() => {
                    setGraphs(!graphs);
                  }}
                >
                  <ChartSpline size={11} />
                </button>
              )}
            </span>
          )}
        </div>
        <div className={styles.lane}>
          {param?.keyframes?.map((k) => (
            <KeyframeMark key={k.time} keyframe={k} props={props} />
          ))}
        </div>
      </div>
      {graphs && graphable && param && (
        <ValueGraph
          def={def}
          name={name}
          param={param}
          fallback={fallback}
          target={target}
          clip={clip}
          sequence={sequence}
        />
      )}
    </>
  );
}
