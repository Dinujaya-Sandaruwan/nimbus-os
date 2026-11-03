import type { Text } from '@codemirror/state';
import { EditorView, WidgetType } from '@codemirror/view';

const DEFINITION = /^ {0,3}\[\^([^\]\s]+)\]:/;
const FENCE = /^ {0,3}(?:`{3,}|~{3,})/;

const known = new WeakMap<Text, ReadonlyMap<string, number>>();

/** Each definition's number, in the order they're written, as the reader numbers them. */
export function footnoteNumbersOf(doc: Text): ReadonlyMap<string, number> {
  const held = known.get(doc);
  if (held) return held;
  const numbers = new Map<string, number>();
  let fenced = false;
  for (const line of doc.iterLines()) {
    if (FENCE.test(line)) fenced = !fenced;
    const id = fenced ? null : DEFINITION.exec(line)?.[1];
    if (id && !numbers.has(id)) numbers.set(id, numbers.size + 1);
  }
  known.set(doc, numbers);
  return numbers;
}

/** Where the definition of a footnote is, for following a reference to it. */
export function footnoteDefinitionAt(doc: Text, id: string): number | null {
  for (let at = 1; at <= doc.lines; at++) {
    const line = doc.line(at);
    if (DEFINITION.exec(line.text)?.[1] === id) return line.from;
  }
  return null;
}

function footnoteElement(label: string) {
  const sup = document.createElement('sup');
  sup.className = 'cm-vFootnoteRef';
  sup.textContent = label;
  return sup;
}

/** A footnote's number in the text, which goes to its definition when clicked. */
export class FootnoteRefWidget extends WidgetType {
  constructor(
    readonly id: string,
    readonly label: string,
  ) {
    super();
  }
  override eq(other: FootnoteRefWidget) {
    return other.id === this.id && other.label === this.label;
  }
  toDOM(view: EditorView) {
    const sup = footnoteElement(this.label);
    sup.addEventListener('click', (event) => {
      event.preventDefault();
      const at = footnoteDefinitionAt(view.state.doc, this.id);
      if (at === null) return;
      view.dispatch({
        selection: { anchor: at },
        userEvent: 'select.search',
        effects: EditorView.scrollIntoView(at, { y: 'center' }),
      });
      view.focus();
    });
    return sup;
  }
  override ignoreEvent() {
    return true;
  }
}

/** A definition's number, in place of the `[^id]:` it's written as. */
export class FootnoteNumberWidget extends WidgetType {
  constructor(readonly label: string) {
    super();
  }
  override eq(other: FootnoteNumberWidget) {
    return other.label === this.label;
  }
  toDOM() {
    const number = document.createElement('span');
    number.className = 'cm-vFootnoteNumber';
    number.textContent = `${this.label}.`;
    return number;
  }
}
