/**
 * The mark an empty editor shows. VS Code's own is a large grey logo that fills
 * the space; this is the small papaya of Pepol OS, tinted by the theme.
 */
import { MARK } from '@/components/brand/logo-paths';

const LETTERPRESS =
  '.monaco-workbench .part.editor > .content .editor-group-container .editor-group-watermark .letterpress';

/** The papaya as an image for a CSS mask, so the theme's colour can fill it. */
export function markImage(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MARK.width} ${MARK.height}"><path fill-rule="evenodd" d="${MARK.d}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export function watermarkCss(image = markImage()): string {
  return `${LETTERPRESS} {
  width: 44px !important;
  max-width: 44px !important;
  aspect-ratio: ${MARK.width} / ${MARK.height} !important;
  margin: 0 auto 28px;
  background-image: none !important;
  background-color: var(--vscode-foreground);
  opacity: 0.16;
  mask: ${image} center / contain no-repeat;
  -webkit-mask: ${image} center / contain no-repeat;
}`;
}

export function installWatermark(): void {
  const style = document.createElement('style');
  style.textContent = watermarkCss();
  document.head.append(style);
}
