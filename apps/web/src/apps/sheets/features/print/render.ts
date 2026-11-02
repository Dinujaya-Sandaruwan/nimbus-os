import { getFontEmbedCSS, toCanvas } from 'html-to-image';
import type { ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';

import { picturePdf, type PdfFileInfo, type PdfPagePicture } from './pdfFile';

/** Picture pixels per CSS pixel: 2 x 96 dpi. */
const PIXEL_RATIO = 2;
const QUALITY = 0.9;

/** One page to draw, and its paper in inches. */
export interface PageToDraw {
  element: ReactElement;
  paper: { width: number; height: number };
}

/** A page's turn to wait, so a long job leaves the window alive and its progress showing. */
const breathe = () => new Promise((resolve) => setTimeout(resolve));

/** Draws off screen, where the window's stylesheets still reach it, then cleans up. */
async function offScreen<T>(work: (host: HTMLElement) => Promise<T>): Promise<T> {
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  Object.assign(host.style, {
    position: 'fixed',
    top: '0',
    left: '-100000px',
    pointerEvents: 'none',
  });
  document.body.append(host);
  try {
    return await work(host);
  } finally {
    host.remove();
  }
}

/** Runs `work` with `element` drawn into `host`, and takes it away after. */
async function withDrawn<T>(
  host: HTMLElement,
  element: ReactElement,
  work: (drawn: HTMLElement) => Promise<T> | T,
): Promise<T> {
  const holder = document.createElement('div');
  host.append(holder);
  const root = createRoot(holder);
  flushSync(() => root.render(element));
  try {
    return await work(holder.firstElementChild as HTMLElement);
  } finally {
    root.unmount();
    holder.remove();
  }
}

async function jpegOf(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', QUALITY);
  });
  if (!blob) throw new Error('A page couldn’t be drawn.');
  return new Uint8Array(await blob.arrayBuffer());
}

/**
 * The pages as a PDF: each drawn as a picture, as sharp as a 192 dpi print.
 * Pictures keep the pages' look exactly; their text can't be selected.
 */
export async function pagesPdf(
  pages: readonly PageToDraw[],
  info: PdfFileInfo,
  progress: (done: number) => void,
): Promise<Uint8Array> {
  return offScreen(async (host) => {
    let fontEmbedCSS: string | undefined;
    const pictures: PdfPagePicture[] = [];
    for (const [index, page] of pages.entries()) {
      progress(index);
      await breathe();
      pictures.push(
        await withDrawn(host, page.element, async (drawn) => {
          fontEmbedCSS ??= await getFontEmbedCSS(drawn).catch(() => '');
          const canvas = await toCanvas(drawn, {
            pixelRatio: PIXEL_RATIO,
            backgroundColor: '#fff',
            cacheBust: false,
            fontEmbedCSS,
          });
          const jpeg = await jpegOf(canvas);
          const picture = {
            width: page.paper.width * 72,
            height: page.paper.height * 72,
            jpeg,
            pixelWidth: canvas.width,
            pixelHeight: canvas.height,
          };
          // Big pictures add up: let go of this one's pixels straight away.
          canvas.width = 0;
          canvas.height = 0;
          return picture;
        }),
      );
    }
    return picturePdf(pictures, info);
  });
}

/** The name of a paper size's `@page` rule. */
const paperName = ({ width, height }: PageToDraw['paper']) =>
  `paper-${String(width)}-${String(height)}`.replace(/\./g, '_');

function paperCss(pages: readonly PageToDraw[]): string {
  const papers = new Map(pages.map((page) => [paperName(page.paper), page.paper]));
  const named = [...papers.entries()].map(
    ([name, { width, height }]) =>
      `@page ${name} { size: ${String(width)}in ${String(height)}in; margin: 0; }`,
  );
  return `${named.join('\n')}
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

/**
 * Prints the pages through the browser's print window. They're put in a
 * hidden frame of their own, with the window's stylesheets, so only the
 * pages print and not the desktop around them, one sheet of paper each.
 */
export async function printThroughBrowser(
  pages: readonly PageToDraw[],
  title: string,
  progress: (done: number) => void,
): Promise<void> {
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
    throw new Error('The print window couldn’t be opened.');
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
  paperStyle.textContent = paperCss(pages);
  doc.head.append(paperStyle);

  await offScreen(async (host) => {
    for (const [index, page] of pages.entries()) {
      if (index % 10 === 0) {
        progress(index);
        await breathe();
      }
      await withDrawn(host, page.element, (drawn) => {
        const copy = doc.importNode(drawn, true);
        copy.style.setProperty('page', paperName(page.paper));
        doc.body.append(copy);
      });
    }
  });

  await Promise.all(loading);
  await doc.fonts.ready;
  win.addEventListener('afterprint', () => setTimeout(() => frame.remove()), { once: true });
  win.focus();
  win.print();
}
