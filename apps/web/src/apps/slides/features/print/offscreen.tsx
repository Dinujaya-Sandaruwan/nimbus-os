/** Draws sheets of paper off screen, where the window's stylesheets still reach them. */
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import type { Deck } from '../../shared/model/types';

import { SheetView } from './SheetView';
import type { Paper, PrintLayout, Sheet } from './sheets';

export async function withSheets<T>(
  deck: Deck,
  sheets: readonly Sheet[],
  layout: PrintLayout,
  paper: Paper,
  consume: (elements: HTMLElement[]) => Promise<T>,
): Promise<T> {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  Object.assign(host.style, {
    position: 'fixed',
    top: '0',
    left: '-100000px',
    pointerEvents: 'none',
  });
  document.body.append(host);
  const root = createRoot(host);
  try {
    flushSync(() => {
      root.render(
        sheets.map((sheet, index) => (
          <SheetView key={index} deck={deck} sheet={sheet} layout={layout} paper={paper} />
        )),
      );
    });
    await document.fonts.ready;
    const images = [...host.querySelectorAll('img')];
    await Promise.all(images.map((image) => image.decode().catch(() => undefined)));
    return await consume([...host.children] as HTMLElement[]);
  } finally {
    root.unmount();
    host.remove();
  }
}
