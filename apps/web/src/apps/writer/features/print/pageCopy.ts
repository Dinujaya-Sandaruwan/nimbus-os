import type { EditorView } from 'prosemirror-view';

/**
 * Pages as they print, copied out of Print Layout: its sheet with the
 * header, footer and watermark on it, and the part of the body that
 * falls on it, clipped to the paper. What's only there for editing, the
 * selection, formatting marks and search highlights, is left off.
 */

/** Classes drawn for editing, not for paper. */
const SCREEN_CLASSES = [
  'w-marks',
  'w-mark-space',
  'w-mark-nbsp',
  'w-inactive-selection',
  'w-multi-selection',
  'w-found',
  'w-found-current',
  'w-misspelled',
  'ProseMirror-focused',
  'ProseMirror-selectednode',
];
/**
 * ProseMirror's separator is an `img` with no `src` at the end of a line that
 * ends in a field. Drawn as a picture, it asks for the page's own URL and fails.
 */
const SCREEN_ONLY = '.w-mark, .ProseMirror-gapcursor, .ProseMirror-separator';
/** What can be drawn beyond its paragraph, onto a page the paragraph isn't on. */
const LOOSE = '.w-textbox, img';

/** The stack of sheets the view's body is laid over, while Print Layout shows it. */
export const sheetsOf = (view: EditorView): HTMLElement | null =>
  view.dom.closest<HTMLElement>('[data-sheets]');

export const pageCountOf = (view: EditorView): number =>
  sheetsOf(view)?.querySelectorAll(':scope > [data-sheet]').length ?? 0;

function tidy(root: HTMLElement): void {
  for (const el of root.querySelectorAll(SCREEN_ONLY)) el.remove();
  for (const el of root.querySelectorAll('[contenteditable]'))
    el.removeAttribute('contenteditable');
  const marked = root.querySelectorAll(SCREEN_CLASSES.map((name) => `.${name}`).join(', '));
  for (const el of [root, ...marked]) el.classList.remove(...SCREEN_CLASSES);
}

/** The window's custom properties, so a copy outside it is coloured and sized as in it. */
function copyCustomProperties(from: HTMLElement, to: HTMLElement): void {
  const computed = getComputedStyle(from);
  for (let i = 0; i < computed.length; i++) {
    const name = computed.item(i);
    if (name.startsWith('--')) to.style.setProperty(name, computed.getPropertyValue(name));
  }
}

/**
 * Page `index` (from 0) as a paper-sized element, in CSS pixels at 100%,
 * or null when Print Layout isn't showing it.
 */
export function pageCopy(view: EditorView, index: number): HTMLElement | null {
  const sheets = sheetsOf(view);
  const sheet = sheets?.querySelector<HTMLElement>(`:scope > [data-sheet="${String(index)}"]`);
  const body = sheets && [...sheets.children].find((child) => child.contains(view.dom));
  if (!sheets || !sheet || !(body instanceof HTMLElement)) return null;

  // Measured in the sheets' own pixels, whatever the zoom.
  const box = sheets.getBoundingClientRect();
  const scale = box.width / sheets.offsetWidth || 1;
  const top = (sheet.getBoundingClientRect().top - box.top) / scale;
  const width = sheet.offsetWidth;
  const height = sheet.offsetHeight;
  const onPage = (el: Element) => {
    const rect = el.getBoundingClientRect();
    const [from, to] = [(rect.top - box.top) / scale, (rect.bottom - box.top) / scale];
    return to > top && from < top + height;
  };

  const root = sheets.cloneNode(false) as HTMLElement;
  root.removeAttribute('data-sheets');
  root.removeAttribute('data-story-open');
  copyCustomProperties(sheets, root);
  Object.assign(root.style, {
    position: 'absolute',
    top: `${String(-top)}px`,
    left: '0',
    margin: '0',
  });
  const sheetCopy = sheet.cloneNode(true) as HTMLElement;
  sheetCopy.style.boxShadow = 'none';
  root.append(sheetCopy);

  // The body and what holds the view, down to the view, without their content.
  let parent = body.cloneNode(false) as HTMLElement;
  root.append(parent);
  const chain: HTMLElement[] = [];
  for (let el: HTMLElement | null = view.dom; el && el !== body; el = el.parentElement)
    chain.unshift(el);
  for (const el of chain) {
    const copy = el.cloneNode(false) as HTMLElement;
    parent.append(copy);
    parent = copy;
  }

  // Only the blocks on this page, pushed down to where they are by a spacer.
  const blocks = [...view.dom.children].filter(
    (block) => onPage(block) || [...block.querySelectorAll(LOOSE)].some(onPage),
  );
  const first = blocks[0];
  if (first) {
    const style = getComputedStyle(view.dom);
    const origin =
      (body.getBoundingClientRect().top - box.top) / scale +
      parseFloat(style.paddingTop) +
      parseFloat(style.borderTopWidth);
    const at = (first.getBoundingClientRect().top - box.top) / scale;
    const spacer = document.createElement('div');
    spacer.style.height = `${String(Math.max(0, at - origin - parseFloat(getComputedStyle(first).marginTop)))}px`;
    // Its own formatting context, so the first block's margin stays inside it as it was.
    parent.style.display = 'flow-root';
    parent.append(spacer, ...blocks.map((block) => block.cloneNode(true)));
  }
  tidy(root);

  const page = document.createElement('div');
  Object.assign(page.style, {
    position: 'relative',
    overflow: 'hidden',
    width: `${String(width)}px`,
    height: `${String(height)}px`,
  });
  page.append(root);
  return page;
}
