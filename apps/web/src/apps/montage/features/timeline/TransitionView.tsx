/**
 * A transition on the timeline, drawn over the clips it joins: click to
 * select it (it then shows in Effect Controls), drag either end to change
 * its length, and right-click to clear it.
 */
import { useRef } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';

import {
  dragDuration,
  removeSelectedTransition,
  selectTransition,
} from '../../shared/commands/transitions';
import type { TransitionSpan } from '../../shared/model/transitions';
import { transitionDef } from '../../shared/transitions/registry';
import { useMontageStore } from '../../shared/store/store';
import styles from './Timeline.module.css';

interface Props {
  span: TransitionSpan;
  selected: boolean;
  /** Pixels per frame. */
  zoom: number;
  left: number;
  top: number;
  width: number;
  height: number;
}

export function TransitionView({ span, selected, zoom, left, top, width, height }: Props) {
  const store = useMontageStore();
  const drag = useRef<{
    x: number;
    base: number;
    sign: 1 | -1;
    set: (frames: number) => void;
  } | null>(null);
  const { transition } = span;
  const name = transitionDef(transition.type)?.name ?? transition.type;
  const shape = span.from && span.to ? 'cut' : span.from ? 'out' : 'in';

  const grab = (event: React.PointerEvent<HTMLElement>, sign: 1 | -1) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      x: event.clientX,
      base: transition.duration,
      sign,
      set: dragDuration(store, transition.id),
    };
  };

  return (
    <div
      className={styles.transition}
      data-transition={transition.id}
      data-shape={shape}
      data-selected={selected || undefined}
      style={{ left, top, width: Math.max(4, width), height }}
      title={`${name} (${String(transition.duration)} frames)`}
      onPointerDown={(event) => {
        if (event.button !== 0 || store.getState().tool !== 'selection') return;
        event.stopPropagation();
        selectTransition(store, transition.id);
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (!current) return;
        const frames = Math.round((event.clientX - current.x) / zoom) * current.sign;
        current.set(current.base + frames);
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        selectTransition(store, transition.id);
        openContextMenu(event, [
          {
            label: 'Clear',
            onSelect: () => {
              removeSelectedTransition(store);
            },
          },
        ]);
      }}
    >
      {width > 40 && <span className={styles.transitionName}>{name}</span>}
      {(['start', 'end'] as const).map((end) => (
        <span
          key={end}
          className={styles.transitionEdge}
          data-end={end}
          onPointerDown={(event) => {
            if (event.button !== 0 || store.getState().tool !== 'selection') return;
            event.stopPropagation();
            selectTransition(store, transition.id);
            grab(event, end === 'end' ? 1 : -1);
          }}
        />
      ))}
    </div>
  );
}
