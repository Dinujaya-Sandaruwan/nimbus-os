/** Format Painter: the look of one shape, put on the next one clicked. */
import { leaves } from '../../shared/model/tree';
import type { Fill, LineStyle, RunProps, Shadow, SlideElement } from '../../shared/model/types';
import { type Store } from '../../shared/store/ops';
import { selectedElements } from '../../shared/store/store';

export interface PaintedLook {
  sourceId: string;
  fill?: Fill;
  line?: LineStyle;
  shadow?: Shadow;
  run?: RunProps;
}

export function lookOf(element: SlideElement | undefined): PaintedLook | null {
  const shape = element ? [...leaves([element])].find((each) => each.kind === 'shape') : undefined;
  if (!element || !shape) return null;
  const first = shape.text?.paras[0]?.runs[0];
  const look: PaintedLook = { sourceId: element.id };
  if (shape.fill) look.fill = shape.fill;
  if (shape.line) look.line = shape.line;
  if (shape.shadow) look.shadow = shape.shadow;
  if (first) {
    const { text: _text, link: _link, field: _field, ...run } = first;
    look.run = run;
  }
  return look;
}

/** Waits for the next selection of something else, and paints it. */
export function armPainter(store: Store, look: PaintedLook, onDone: () => void): () => void {
  const stop = store.subscribe((state, before) => {
    if (state.selection === before.selection) return;
    const [target] = selectedElements(state);
    if (!target || target.id === look.sourceId) return;
    stop();
    state.updateElements(
      state.selection,
      (element) => {
        if (element.kind !== 'shape') return element;
        const { fill: _f, line: _l, shadow: _s, ...rest } = element;
        return {
          ...rest,
          ...(look.fill ? { fill: look.fill } : {}),
          ...(look.line ? { line: look.line } : {}),
          ...(look.shadow ? { shadow: look.shadow } : {}),
          ...(element.text && look.run
            ? {
                text: {
                  ...element.text,
                  paras: element.text.paras.map((para) => ({
                    ...para,
                    runs: para.runs.map((run) => ({ text: run.text, ...look.run })),
                  })),
                },
              }
            : {}),
        };
      },
      'Format Painter',
    );
    onDone();
  });
  return stop;
}
