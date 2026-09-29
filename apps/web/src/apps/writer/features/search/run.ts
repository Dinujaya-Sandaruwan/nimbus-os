import type { SearchAction } from './actions';

const FRAMES = 10;

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** The control an action names on the tab showing, in its group when it has one. */
function controlOf(ribbon: HTMLElement, action: SearchAction): HTMLElement | null {
  const panel = ribbon.querySelector('[role="tabpanel"]');
  if (!panel) return null;
  const label = `[aria-label="${CSS.escape(action.label)}"]`;
  const group = action.group
    ? panel.querySelector(`section[aria-label="${CSS.escape(action.group)}"] ${label}`)
    : null;
  return (group ?? panel.querySelector(label)) as HTMLElement | null;
}

/**
 * Runs a command the Search box found as a click on it would: its tab
 * comes forward, then the control is clicked, or focused when it's a box.
 * A dropdown opens under its button, as Word shows a gallery's choices.
 */
export async function runAction(ribbon: HTMLElement, action: SearchAction): Promise<boolean> {
  const tab = [...ribbon.querySelectorAll<HTMLElement>('[role="tab"]')].find(
    (candidate) => candidate.textContent === action.tabLabel,
  );
  if (!tab) return false;
  if (tab.getAttribute('aria-selected') !== 'true') tab.click();
  for (let frame = 0; frame < FRAMES; frame++) {
    const control = controlOf(ribbon, action);
    if (control) {
      if (control instanceof HTMLButtonElement) control.click();
      else control.focus();
      return true;
    }
    await nextFrame();
  }
  return false;
}
