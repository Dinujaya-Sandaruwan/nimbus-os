/**
 * Snapshots of windows for the genie effect, rendered with html-to-image.
 * Web fonts are embedded once and reused, which keeps captures fast.
 */
import { getFontEmbedCSS, toCanvas } from 'html-to-image';

let fontCss: Promise<string> | null = null;

/**
 * Embeds the web fonts once, ahead of the first capture, so minimising a
 * window does not wait for font files to be inlined.
 */
export function warmUpCapture(element: HTMLElement): void {
  fontCss ??= getFontEmbedCSS(element).catch(() => '');
}

export async function captureElement(
  element: HTMLElement,
  timeoutMs = 400,
): Promise<HTMLCanvasElement | null> {
  try {
    warmUpCapture(element);
    const css = (await fontCss) ?? '';
    const capture = toCanvas(element, {
      pixelRatio: Math.min(window.devicePixelRatio || 1, 1.25),
      fontEmbedCSS: css,
      cacheBust: false,
      // The window's own position is a transform; without resetting it the
      // clone would be drawn shifted inside the snapshot.
      style: { transform: 'none', left: '0', top: '0' },
      // Iframes cannot be serialised; they appear as blank panels.
      filter: (node) => !(node instanceof HTMLIFrameElement),
    });
    const t0 = performance.now();
    void capture.then(
      () => console.warn('DEBUG capture ms', performance.now() - t0),
      (e: unknown) => console.warn('DEBUG capture failed', e),
    );
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs));
    return await Promise.race([capture, timeout]);
  } catch {
    return null;
  }
}
