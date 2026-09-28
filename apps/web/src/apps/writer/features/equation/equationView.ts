import type { Node as PMNode } from 'prosemirror-model';
import { NodeSelection, TextSelection } from 'prosemirror-state';
import type { Decoration, EditorView, NodeView } from 'prosemirror-view';

import { EQUATION_PLACEHOLDER, mathMarkup } from '../../shared/model/math';

/**
 * An equation as the view draws it: MathML, and while it is selected, its
 * LaTeX in a field to type in with the result drawn under it, as Word's
 * Linear format shows an equation being edited.
 */

/** What structures leave to be filled in, drawn as Word's dotted boxes. */
export const SLOT = '\\square';

/** The equation being typed in, which the Equation tab types into; one at a time. */
const editing = new Set<EquationView>();

/**
 * Types LaTeX into the equation being edited, at its cursor. Text selected
 * there goes in the first slot, as Word puts a selection inside a
 * structure; the first slot left over is selected to type over.
 */
export function typeInEquation(latex: string): boolean {
  const [view] = editing;
  view?.type(latex);
  return view !== undefined;
}

export class EquationView implements NodeView {
  dom: HTMLElement;
  private math: HTMLElement;
  private input: HTMLInputElement | null = null;
  private preview: HTMLElement | null = null;
  private display: boolean;

  constructor(
    private node: PMNode,
    private view: EditorView,
    private getPos: () => number | undefined,
    decorations: readonly Decoration[],
  ) {
    this.dom = document.createElement('span');
    this.dom.className = 'w-eq';
    this.math = document.createElement('span');
    this.dom.append(this.math);
    this.display = isDisplayed(decorations);
    this.render();
  }

  update(node: PMNode, decorations: readonly Decoration[]): boolean {
    if (node.type !== this.node.type) return false;
    this.node = node;
    this.display = isDisplayed(decorations);
    this.render();
    return true;
  }

  selectNode(): void {
    this.dom.classList.add('ProseMirror-selectednode');
    this.startEditing();
  }

  deselectNode(): void {
    this.dom.classList.remove('ProseMirror-selectednode');
    this.stopEditing();
  }

  stopEvent(event: Event): boolean {
    return this.input !== null && event.target instanceof Node && this.dom.contains(event.target);
  }

  ignoreMutation(): boolean {
    return true;
  }

  destroy(): void {
    this.stopEditing();
  }

  private get latex(): string {
    return String(this.node.attrs.latex);
  }

  private render(): void {
    this.dom.dataset.equation = this.latex;
    this.dom.classList.toggle('w-eq-display', this.display);
    const target = this.preview ?? this.math;
    this.math.hidden = this.input !== null;
    if (this.latex) target.innerHTML = mathMarkup(this.latex, this.display);
    else target.textContent = this.preview ? '' : EQUATION_PLACEHOLDER;
    if (this.input && this.input.value !== this.latex) this.input.value = this.latex;
    this.fit();
  }

  private startEditing(): void {
    if (this.input) return;
    editing.clear();
    editing.add(this);
    const input = document.createElement('input');
    input.className = 'w-eq-input';
    input.spellcheck = false;
    input.placeholder = EQUATION_PLACEHOLDER;
    input.setAttribute('aria-label', 'Equation, in LaTeX');
    input.value = this.latex;
    input.addEventListener('input', this.changed);
    input.addEventListener('keydown', this.onKeyDown);
    const preview = document.createElement('span');
    preview.className = 'w-eq-preview';
    preview.contentEditable = 'false';
    this.input = input;
    this.preview = preview;
    this.dom.append(input, preview);
    this.render();
    // After the click or key that selected the equation has finished with focus.
    requestAnimationFrame(() => {
      if (this.input !== input) return;
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    });
  }

  private stopEditing(): void {
    editing.delete(this);
    if (!this.input) return;
    const hadFocus = this.input === document.activeElement;
    this.input.remove();
    this.preview?.remove();
    this.input = null;
    this.preview = null;
    this.render();
    if (hadFocus && !this.view.hasFocus()) this.view.focus();
  }

  /** Sizes the field to its text, so the paragraph flows round it as round the equation. */
  private fit(): void {
    if (this.input) this.input.style.width = `${Math.max(this.input.value.length, 4) + 1}ch`;
  }

  /** Writes the field's LaTeX to the document, keeping the equation selected. */
  private changed = () => {
    const pos = this.getPos();
    if (pos === undefined || !this.input || this.input.value === this.latex) return;
    const tr = this.view.state.tr.setNodeAttribute(pos, 'latex', this.input.value);
    this.view.dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)));
    this.fit();
  };

  /** Puts the cursor before or after the equation, back in the text. */
  private leave(after: boolean): void {
    const pos = this.getPos();
    if (pos === undefined) return;
    const { tr } = this.view.state;
    const at = after ? pos + this.node.nodeSize : pos;
    this.view.dispatch(tr.setSelection(TextSelection.create(tr.doc, at)));
    this.view.focus();
  }

  /** Selects the next slot to fill after the cursor, or before it going back. */
  private toSlot(back: boolean): boolean {
    const input = this.input;
    if (!input) return false;
    const { value } = input;
    const from = back
      ? value.lastIndexOf(SLOT, (input.selectionStart ?? 0) - 1)
      : value.indexOf(SLOT, input.selectionEnd ?? 0);
    if (from < 0) return false;
    input.setSelectionRange(from, from + SLOT.length);
    return true;
  }

  private onKeyDown = (event: KeyboardEvent) => {
    const input = this.input;
    if (!input || event.isComposing) return;
    const start = input.selectionStart ?? 0;
    const end = input.selectionEnd ?? 0;
    const pos = this.getPos();
    let leave: boolean | null = null;
    if (event.key === 'Enter' || event.key === 'Escape') leave = true;
    else if (event.key === 'Tab' && !this.toSlot(event.shiftKey)) leave = !event.shiftKey;
    else if (event.key === 'ArrowLeft' && start === 0 && end === 0) leave = false;
    else if (event.key === 'ArrowRight' && start === input.value.length) leave = true;
    else if ((event.key === 'Backspace' || event.key === 'Delete') && !input.value) {
      event.preventDefault();
      if (pos === undefined) return;
      const tr = this.view.state.tr.delete(pos, pos + this.node.nodeSize);
      this.view.dispatch(tr.setSelection(TextSelection.create(tr.doc, pos)));
      this.view.focus();
      return;
    } else if (event.key === 'Tab') event.preventDefault();
    if (leave === null) return;
    event.preventDefault();
    this.leave(leave);
  };

  type(latex: string): void {
    const input = this.input;
    if (!input) return;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? start;
    const selected = input.value.slice(start, end);
    const text = selected && latex.includes(SLOT) ? latex.replace(SLOT, selected) : latex;
    input.setRangeText(text, start, end, 'end');
    input.focus();
    const slot = input.value.indexOf(SLOT, start);
    if (slot >= 0 && slot < start + text.length) {
      input.setSelectionRange(slot, slot + SLOT.length);
    }
    this.changed();
  }
}

const isDisplayed = (decorations: readonly Decoration[]) =>
  decorations.some((decoration) => (decoration.spec as { display?: boolean }).display);
