/** The ribbon's labelled controls, as the Search box finds them by name. */
export const RIBBON_CONTROLS = 'button[aria-label], input[aria-label], select[aria-label]';

/** A split button's arrow, which opens what its button's name already reaches. */
export function isSplitArrow(control: Element): boolean {
  const parent = control.parentElement;
  return !!parent?.hasAttribute('data-split') && parent.firstElementChild !== control;
}
