import { WidgetType, type EditorView } from '@codemirror/view';

import type { Drawing } from '../../shared/drawing/drawing';
import { drawMath, mathDrawn } from '../../shared/drawing/math';

/** A formula in a line. Its source until KaTeX has arrived; after the first time, no wait. */
export function mathElement(text: string, whenDrawn?: () => void): HTMLElement {
  const element = document.createElement('span');
  element.className = 'cm-vMath';
  const show = (drawing: Drawing) => {
    if ('error' in drawing) {
      element.className = 'cm-vMath cm-vMathFailed';
      element.title = drawing.error;
      element.textContent = `$${text}$`;
    } else {
      element.className = 'cm-vMath';
      element.innerHTML = drawing.html;
    }
  };
  const ready = mathDrawn(text, false);
  if (ready) {
    show(ready);
    return element;
  }
  element.className = 'cm-vMath cm-vMathPending';
  element.textContent = text;
  void drawMath(text, false).then((drawing) => {
    show(drawing);
    whenDrawn?.();
  });
  return element;
}

/** $x$ drawn in live preview. Clicking puts the caret in, which brings the source back. */
export class MathWidget extends WidgetType {
  constructor(readonly text: string) {
    super();
  }
  override eq(other: MathWidget) {
    return other.text === this.text;
  }
  toDOM(view: EditorView) {
    return mathElement(this.text, () => view.requestMeasure());
  }
  override ignoreEvent() {
    return false;
  }
}
