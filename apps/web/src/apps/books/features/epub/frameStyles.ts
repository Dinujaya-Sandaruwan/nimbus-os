/**
 * The reader's own stylesheet, which goes last in every chapter's frame: page
 * geometry, font and spacing choices, the theme, and the highlight colours.
 * The frame has no scripts, so this is the only way to shape a page from inside.
 */
import type { FontChoice, ReaderPrefs } from '../../shared/prefs';
import { HIGHLIGHT_HEX, type ReaderTheme } from '../../shared/themes';
import { HIGHLIGHT_COLORS } from '../../shared/types';

export const FONT_STACKS: Record<FontChoice, { label: string; stack: string | null }> = {
  publisher: { label: "Publisher's", stack: null },
  iowan: { label: 'Iowan', stack: "'Iowan Old Style', 'Palatino Linotype', Palatino, 'Book Antiqua', serif" },
  georgia: { label: 'Georgia', stack: "Georgia, 'Times New Roman', serif" },
  charter: { label: 'Charter', stack: "Charter, 'Bitstream Charter', 'Sitka Text', Cambria, serif" },
  sans: { label: 'Sans', stack: "'Avenir Next', Avenir, 'Helvetica Neue', 'Segoe UI', Roboto, sans-serif" },
  mono: { label: 'Mono', stack: "'SF Mono', Menlo, Consolas, 'DejaVu Sans Mono', monospace" },
};

/** Stands in for the browser's Times wherever a book doesn't choose a real typeface. */
const BOOK_SERIF = "'Iowan Old Style', 'Palatino Linotype', Palatino, Charter, Georgia, serif";

export interface FrameGeometry {
  mode: 'paged' | 'scroll' | 'fixed';
  /** The frame's inner size in CSS pixels; height is ignored when scrolling. */
  width: number;
  height: number;
  columnWidth: number;
  gap: number;
  rtl: boolean;
}

/** Comes after the rules that colour links. */
const TITLE_LINKS =
  ':is(h1,h2,h3,h4,h5,h6) a[data-nb-spine],:is(h1,h2,h3,h4,h5,h6) a[data-nb-url],a[data-nb-title]{color:inherit!important}';

function hexAlpha(hex: string, alpha: number): string {
  const value = Number.parseInt(hex.slice(1), 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgb(${String(r)} ${String(g)} ${String(b)} / ${String(alpha)})`;
}

function highlightCss(theme: ReaderTheme): string {
  const colours = HIGHLIGHT_COLORS.map(
    (name) =>
      `::highlight(nb-${name}){background-color:${hexAlpha(HIGHLIGHT_HEX[name] ?? '#ffcc00', theme.highlightAlpha)}}`,
  );
  return [
    ...colours,
    `::highlight(nb-search){background-color:${hexAlpha('#f6c90e', 0.34)}}`,
    `::highlight(nb-search-active){background-color:${hexAlpha('#ff9500', 0.72)}}`,
    `::highlight(nb-speech){background-color:${hexAlpha('#56a8f5', 0.3)}}`,
    `::selection{background-color:${theme.selection}}`,
  ].join('');
}

/** Colours, fonts and spacing of a flowing chapter. */
function typographyCss(prefs: ReaderPrefs, theme: ReaderTheme, g: FrameGeometry): string {
  const font = FONT_STACKS[prefs.font].stack;
  const size = String(prefs.fontSize);
  const lines: string[] = [
    `html{font-size:${size}px!important;-webkit-text-size-adjust:none;text-size-adjust:none;--nb-serif:${BOOK_SERIF}}`,
    `:where(html){font-family:var(--nb-serif)}`,
    `body{font-size:${size}px!important;overflow-wrap:break-word;font-kerning:normal;font-variant-ligatures:common-ligatures;text-rendering:optimizeLegibility}`,
    // Not !important and no more specific than `p`, so a publisher's centred
    // class still centres while its plain paragraph rule gives way.
    prefs.justify
      ? 'p,li,dd,blockquote{text-align:justify;hyphens:auto;hyphenate-limit-chars:6 3 3}'
      : 'p,li,dd,blockquote{text-align:start;hyphens:manual;text-wrap:pretty}',
    'h1,h2,h3,h4,h5,h6{hyphens:manual;text-wrap:balance}',
    `p,li,dd,dt,blockquote,div,span,td,th,figcaption{line-height:${String(prefs.lineHeight)}!important}`,
    'sup,sub{line-height:0!important}',
  ];
  if (font) {
    lines.push(
      `html,body,body *:not(pre,code,kbd,samp,tt,svg,svg *){font-family:${font}!important}`,
    );
  }
  const media = g.mode === 'paged' ? `max-height:${String(g.height)}px;` : '';
  lines.push(
    `img,svg,video,canvas{max-width:100%!important;${media}height:auto;object-fit:contain;break-inside:avoid}`,
    'svg{height:revert-layer}',
    'table{max-width:100%;break-inside:auto}',
    'pre{white-space:pre-wrap;overflow-wrap:anywhere}',
    'h1,h2,h3,h4,h5,h6{break-after:avoid}',
    'p{orphans:2;widows:2}',
    'a{cursor:pointer}',
    `a[data-nb-spine],a[data-nb-url]{color:${theme.link}!important;text-decoration:none}`,
    // A chapter's title is often a link back to the contents, not something to click.
    TITLE_LINKS,
  );
  // A publisher's colours can't be trusted on another background; its links
  // and pictures keep theirs.
  if (theme.name !== 'light') {
    lines.push(
      `body *{color:inherit!important;background-color:transparent!important;border-color:${theme.separator}!important}`,
      `a[data-nb-spine],a[data-nb-url]{color:${theme.link}!important}`,
      TITLE_LINKS,
      'body{-webkit-font-smoothing:antialiased}',
    );
  }
  return lines.join('');
}

export function buildUserCss(prefs: ReaderPrefs, theme: ReaderTheme, g: FrameGeometry): string {
  const width = String(g.width);
  const height = String(g.height);
  const base = `html{margin:0!important;padding:0!important;background:${theme.background}!important;color:${theme.text}!important}body{color:${theme.text}!important;background:transparent!important}@media (prefers-reduced-motion:no-preference){html,body{transition:background-color 260ms ease,color 260ms ease}}`;
  if (g.mode === 'fixed') {
    return `${highlightCss(theme)}html,body{margin:0!important;padding:0!important;overflow:hidden!important;background:#fff}`;
  }
  const direction = g.rtl ? 'body{direction:ltr!important}body>*{direction:rtl}' : '';
  const layout =
    g.mode === 'paged'
      ? `html{width:${width}px!important;height:${height}px!important;overflow:hidden!important;max-width:none!important}` +
        `body{margin:0!important;padding:0!important;width:${width}px!important;height:${height}px!important;max-width:none!important;max-height:none!important;min-height:0!important;overflow:visible!important;box-sizing:border-box!important;column-width:${String(g.columnWidth)}px!important;column-count:auto!important;column-gap:${String(g.gap)}px!important;column-fill:auto!important;column-rule:none!important;position:static!important;float:none!important;transform:none!important}`
      : `html{height:auto!important;overflow:hidden!important}body{margin:0!important;padding:0!important;height:auto!important;max-width:none!important;min-height:0!important;columns:auto!important;overflow:hidden!important;display:flow-root!important}`;
  return `${base}${layout}${direction}${typographyCss(prefs, theme, g)}${highlightCss(theme)}`;
}
