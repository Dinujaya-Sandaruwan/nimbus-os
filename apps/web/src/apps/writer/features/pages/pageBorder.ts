import type { CSSProperties } from 'react';

import { borderCss } from '../../shared/model/css';
import type { PageSetup } from '../../shared/model/types';

/** Where Word puts a page border with no space of its own: 24pt in from the edge. */
const EDGE_SPACE = 24;

const SIDES = ['top', 'right', 'bottom', 'left'] as const;
const PROPERTY = {
  top: 'borderTop',
  right: 'borderRight',
  bottom: 'borderBottom',
  left: 'borderLeft',
} as const;

/**
 * The box a page border draws, laid over the page with each side its
 * space in from the page's edge; null when the page has none.
 */
export function pageBorderStyle(borders: PageSetup['borders']): CSSProperties | null {
  const style: CSSProperties = {};
  let any = false;
  for (const side of SIDES) {
    const border = borders?.[side];
    const css = borderCss(border);
    style[side] = `${css ? (border?.space ?? EDGE_SPACE) : EDGE_SPACE}pt`;
    if (css) {
      style[PROPERTY[side]] = css;
      any = true;
    }
  }
  return any ? style : null;
}
