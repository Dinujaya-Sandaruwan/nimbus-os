import type { Node as PMNode, ResolvedPos } from 'prosemirror-model';
import { NodeSelection, type Command, type EditorState } from 'prosemirror-state';

import { schema } from '../../shared/model/schema';

/**
 * Insert ▸ Equation: equations typed in LaTeX, and the ones Word's gallery
 * puts in ready made.
 */

export interface BuiltInEquation {
  name: string;
  latex: string;
}

/** Word's built-in equations, in its gallery's order. */
export const BUILT_IN_EQUATIONS: BuiltInEquation[] = [
  { name: 'Area of Circle', latex: 'A=\\pi r^2' },
  {
    name: 'Binomial Theorem',
    latex: '(x+a)^n=\\sum_{k=0}^{n}\\binom{n}{k}x^k a^{n-k}',
  },
  {
    name: 'Expansion of a Sum',
    latex: '(1+x)^n=1+\\frac{nx}{1!}+\\frac{n(n-1)x^2}{2!}+\\cdots',
  },
  {
    name: 'Fourier Series',
    latex:
      'f(x)=a_0+\\sum_{n=1}^{\\infty}\\left(a_n\\cos\\frac{n\\pi x}{L}+b_n\\sin\\frac{n\\pi x}{L}\\right)',
  },
  { name: 'Pythagorean Theorem', latex: 'a^2+b^2=c^2' },
  { name: 'Quadratic Formula', latex: 'x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}' },
  {
    name: 'Taylor Expansion',
    latex: 'e^x=1+\\frac{x}{1!}+\\frac{x^2}{2!}+\\frac{x^3}{3!}+\\cdots,\\quad -\\infty<x<\\infty',
  },
  {
    name: 'Trig Identity 1',
    latex:
      '\\sin\\alpha\\pm\\sin\\beta=2\\sin\\frac{1}{2}(\\alpha\\pm\\beta)\\cos\\frac{1}{2}(\\alpha\\mp\\beta)',
  },
  {
    name: 'Trig Identity 2',
    latex:
      '\\cos\\alpha+\\cos\\beta=2\\cos\\frac{1}{2}(\\alpha+\\beta)\\cos\\frac{1}{2}(\\alpha-\\beta)',
  },
];

/** The equation selected, which is the one being typed in, or null. */
export function equationAt(state: EditorState): { node: PMNode; pos: number } | null {
  const { selection } = state;
  if (!(selection instanceof NodeSelection)) return null;
  const { node, from } = selection;
  return node.type === schema.nodes.equation ? { node, pos: from } : null;
}

/**
 * Whether the equation after `$pos` stands alone in its paragraph, which
 * makes it a display equation, centred and full size, as in Word.
 */
export function isDisplay($pos: ResolvedPos): boolean {
  return $pos.parent.childCount === 1 && $pos.nodeAfter?.type === schema.nodes.equation;
}

/** The text selected within one paragraph, which Word turns into the equation. */
function selectedText(state: EditorState): string {
  const { $from, $to, empty } = state.selection;
  if (empty || !$from.sameParent($to)) return '';
  return state.doc.textBetween($from.pos, $to.pos);
}

/**
 * Word's Insert New Equation (Alt+=): an equation where the cursor is,
 * selected so it can be typed in. Selected text becomes the equation.
 */
export function insertEquation(latex?: string): Command {
  return (state, dispatch) => {
    const { $from } = state.selection;
    // With an equation selected, as on the Equation tab, the new one goes after it.
    const after = equationAt(state);
    if (!$from.parent.inlineContent) return false;
    if (state.selection instanceof NodeSelection && !after) return false;
    if (dispatch) {
      const node = schema.nodes.equation.create({
        latex: latex ?? (after ? '' : selectedText(state)),
      });
      const tr = after
        ? state.tr.insert(state.selection.to, node)
        : state.tr.replaceSelectionWith(node, false);
      const pos = after ? state.selection.to : tr.mapping.map(state.selection.from, -1);
      dispatch(tr.setSelection(NodeSelection.create(tr.doc, pos)).scrollIntoView());
    }
    return true;
  };
}

/**
 * One of the gallery's equations, as Word puts them in: on a line of its
 * own, in the empty paragraph the cursor is in or a new one after it.
 */
export function insertBuiltInEquation(latex: string): Command {
  return (state, dispatch) => {
    const { $from } = state.selection;
    if (!$from.parent.inlineContent || state.selection instanceof NodeSelection) return false;
    if ($from.parent.content.size === 0) return insertEquation(latex)(state, dispatch);
    if (dispatch) {
      const node = schema.nodes.equation.create({ latex });
      const at = $from.after();
      const tr = state.tr.insert(at, schema.nodes.paragraph.create(null, node));
      dispatch(tr.setSelection(NodeSelection.create(tr.doc, at + 1)).scrollIntoView());
    }
    return true;
  };
}
