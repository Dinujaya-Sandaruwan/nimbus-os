/**
 * Prints page copies through the browser's print window. They're put in
 * a hidden frame of their own, with the window's stylesheets, so only the
 * pages print and not the desktop around them, one sheet of paper each.
 */

/** The page's size, in points. */
export interface PaperSize {
  width: number;
  height: number;
}

function paperCss({ width, height }: PaperSize): string {
  return `
@page { size: ${String(width)}pt ${String(height)}pt; margin: 0; }
html, body { margin: 0; padding: 0; background: none; }
body > * { break-after: page; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
body > :last-child { break-after: auto; }
`;
}

const loaded = (link: HTMLLinkElement) =>
  new Promise<void>((resolve) => {
    link.addEventListener('load', () => resolve(), { once: true });
    link.addEventListener('error', () => resolve(), { once: true });
  });

export async function printPages(pages: readonly HTMLElement[], paper: PaperSize, title: string) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  // Not display: none, which some browsers won't print from.
  Object.assign(frame.style, {
    position: 'fixed',
    right: '0',
    bottom: '0',
    width: '0',
    height: '0',
    border: '0',
    visibility: 'hidden',
  });
  frame.srcdoc = '<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>';
  const ready = new Promise<void>((resolve) => {
    frame.addEventListener('load', () => resolve(), { once: true });
  });
  document.body.append(frame);
  await ready;
  const win = frame.contentWindow;
  const doc = frame.contentDocument;
  if (!win || !doc) {
    frame.remove();
    return;
  }
  doc.title = title;
  for (const attr of document.documentElement.attributes)
    doc.documentElement.setAttribute(attr.name, attr.value);

  const loading: Promise<void>[] = [];
  for (const sheet of document.querySelectorAll('style, link[rel="stylesheet"]')) {
    const copy = doc.importNode(sheet, true);
    if (copy instanceof HTMLLinkElement) loading.push(loaded(copy));
    doc.head.append(copy);
  }
  const paperStyle = doc.createElement('style');
  paperStyle.textContent = paperCss(paper);
  doc.head.append(paperStyle);
  for (const page of pages) doc.body.append(doc.importNode(page, true));

  await Promise.all(loading);
  await doc.fonts.ready;
  await Promise.all([...doc.images].map((image) => image.decode().catch(() => undefined)));

  win.addEventListener('afterprint', () => setTimeout(() => frame.remove()), { once: true });
  win.focus();
  win.print();
}
