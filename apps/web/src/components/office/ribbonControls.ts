/** The ribbon's labelled controls, as the Search box finds them by name. */
export const RIBBON_CONTROLS = 'button[aria-label], input[aria-label], select[aria-label]';

/** Marks a tab or title bar control with the letters Alt shows on it, as the Office apps' key tips. */
export const KEY_TIP_ATTRIBUTE = 'data-keytip';

export const keyTip = (letters: string) => ({ [KEY_TIP_ATTRIBUTE]: letters });

/** A split button's arrow, which opens what its button's name already reaches. */
export function isSplitArrow(control: Element): boolean {
  const parent = control.parentElement;
  return !!parent?.hasAttribute('data-split') && parent.firstElementChild !== control;
}
