import { fitTop } from './fitTop';

const MARGIN = 6;

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The box `position: fixed` measures from: the nearest ancestor that makes
 * one, which for an app is its transformed window, or the screen.
 */
export function fixedBox(element: HTMLElement): Box {
  for (let at = element.parentElement; at; at = at.parentElement) {
    const style = getComputedStyle(at);
    const transformed =
      (style.transform !== '' && style.transform !== 'none') ||
      (style.filter !== '' && style.filter !== 'none') ||
      style.willChange.includes('transform');
    if (transformed) return at.getBoundingClientRect();
  }
  return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
}

/**
 * Where a fixed menu `size` big goes to open at screen point `at` and stay
 * whole inside `box`: left and top in the box's own coordinates, the most it
 * may grow to, and whether a submenu `submenuWidth` wide must open leftwards.
 */
export function placeMenu(
  at: { x: number; y: number },
  size: { width: number; height: number },
  box: Box,
  submenuWidth: number,
) {
  const x = at.x - box.left;
  return {
    left: Math.max(MARGIN, Math.min(x, box.width - size.width - MARGIN)),
    top: fitTop(at.y - box.top, size.height, box.height),
    flip: x + size.width + submenuWidth > box.width,
  };
}

/** The tallest a menu may be inside `box`. */
export const menuRoom = (box: Box) => box.height - 2 * MARGIN;
