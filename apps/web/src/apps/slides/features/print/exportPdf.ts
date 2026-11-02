/**
 * File › Export: each sheet drawn as a picture at twice screen sharpness, the
 * pictures put together as a PDF with the words laid invisibly over them,
 * so they can be selected and searched.
 */
import { getFontEmbedCSS, toCanvas } from 'html-to-image';

import type { Deck } from '../../shared/model/types';

import { withSheets } from './offscreen';
import { picturePdf, type PdfFileInfo, type PdfPagePicture, type PdfWord } from './pdfFile';
import type { Paper, PrintLayout, Sheet } from './sheets';

const PIXEL_RATIO = 2;
const QUALITY = 0.9;

async function jpegOf(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', QUALITY);
  });
  if (!blob) throw new Error('A slide couldn’t be drawn.');
  return new Uint8Array(await blob.arrayBuffer());
}

/** How wide text is in Helvetica, whose widths Arimo shares, per point of size. */
function helveticaWidths(): (text: string) => number {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) return () => 0;
  context.font = '100px Arimo, Arial, Helvetica, sans-serif';
  return (text) => context.measureText(text).width / 100;
}

/** Where each word on a sheet lies, in points from its bottom left. */
function wordsOn(copy: HTMLElement, width: number, height: number): PdfWord[] {
  const page = copy.getBoundingClientRect();
  if (!page.width) return [];
  const scale = width / page.width;
  const widthOf = helveticaWidths();
  const words: PdfWord[] = [];
  const range = document.createRange();
  const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    for (const match of (node.textContent ?? '').matchAll(/\S+/g)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const box = range.getBoundingClientRect();
      // Scaled thumbnails' words are drawn at their box's height, which is what shows.
      const size = box.height * scale * 0.82;
      const natural = widthOf(match[0]) * size;
      if (!box.width || !box.height || !natural) continue;
      words.push({
        text: match[0],
        x: (box.left - page.left) * scale,
        y: height - (box.bottom - page.top) * scale + box.height * scale * 0.22,
        size,
        stretch: ((box.width * scale) / natural) * 100,
      });
    }
  }
  return words;
}

export async function sheetsPdf(
  deck: Deck,
  sheets: readonly Sheet[],
  layout: PrintLayout,
  paper: Paper,
  info: PdfFileInfo,
  progress?: (done: number) => void,
): Promise<Uint8Array> {
  return withSheets(deck, sheets, layout, paper, async (elements) => {
    const width = paper.width * paper.pointsPerPixel;
    const height = paper.height * paper.pointsPerPixel;
    const [first] = elements;
    const fontEmbedCSS = first ? await getFontEmbedCSS(first).catch(() => '') : '';
    const pictures: PdfPagePicture[] = [];
    for (const element of elements) {
      const words = wordsOn(element, width, height);
      const canvas = await toCanvas(element, {
        pixelRatio: PIXEL_RATIO,
        backgroundColor: '#fff',
        cacheBust: false,
        fontEmbedCSS,
      });
      pictures.push({
        width,
        height,
        jpeg: await jpegOf(canvas),
        pixelWidth: canvas.width,
        pixelHeight: canvas.height,
        words,
      });
      progress?.(pictures.length);
    }
    return picturePdf(pictures, info);
  });
}
