/**
 * Turns a chapter's untrusted markup into HTML safe to show in the reading
 * frame. The frame's sandbox and Content Security Policy are the real wall;
 * this removes what they would only block, so nothing is even attempted, and
 * takes the place of links so the frame has nowhere to navigate.
 */
import { rewriteCss, type CssAssets } from './css';
import { attrLocal, collapseSpace, parseChapter } from './markup';
import { isExternal, resolveHref } from './paths';

const REMOVED =
  'script,iframe,frame,frameset,object,embed,applet,noscript,input,button,select,textarea,meta,base,link,title,head,set,animate,animateTransform,animateMotion';

export interface ChapterContext extends CssAssets {
  /** The file this chapter lives in, which its links are relative to. */
  path: string;
  /** Where in the reading order a file is, or -1. */
  spineOf: (path: string) => number;
}

export interface SanitizedChapter {
  body: string;
  bodyAttributes: string;
  /** Inline and linked stylesheets, in the order the chapter uses them. */
  styles: string[];
  lang: string | null;
  dir: string | null;
  /** The size the page was designed for, from a fixed-layout viewport meta. */
  viewport: { width: number; height: number } | null;
  title: string;
}

function readViewport(doc: Document): SanitizedChapter['viewport'] {
  const meta = [...doc.getElementsByTagName('meta')].find(
    (el) => attrLocal(el, 'name')?.toLowerCase() === 'viewport',
  );
  const content = meta?.getAttribute('content') ?? '';
  const width = /width\s*=\s*(\d+)/i.exec(content)?.[1];
  const height = /height\s*=\s*(\d+)/i.exec(content)?.[1];
  return width && height ? { width: Number(width), height: Number(height) } : null;
}

async function gatherStyles(doc: Document, ctx: ChapterContext): Promise<string[]> {
  const styles: string[] = [];
  for (const el of doc.querySelectorAll('link, style')) {
    if (el.localName === 'style') {
      styles.push(await rewriteCss(el.textContent, ctx.path, ctx));
      continue;
    }
    const href = el.getAttribute('href');
    if (!href || isExternal(href)) continue;
    if (!(el.getAttribute('rel') ?? '').toLowerCase().includes('stylesheet')) continue;
    const path = resolveHref(ctx.path, href).path;
    const text = await ctx.text(path);
    if (text !== null) styles.push(await rewriteCss(text, path, ctx));
  }
  return styles;
}

function rewriteLink(el: Element, ctx: ChapterContext): void {
  const href = attrLocal(el, 'href');
  el.removeAttribute('href');
  for (const attr of [...el.attributes]) {
    if (attr.localName === 'href' || attr.localName === 'target' || attr.localName === 'ping') {
      el.removeAttribute(attr.name);
    }
  }
  if (!href) return;
  if (isExternal(href)) {
    if (/^(https?|mailto):/i.test(href.trim())) el.setAttribute('data-nb-url', href.trim());
    return;
  }
  const target = resolveHref(ctx.path, href);
  const spine = ctx.spineOf(target.path);
  if (spine < 0) return;
  el.setAttribute('data-nb-spine', String(spine));
  if (target.fragment) el.setAttribute('data-nb-frag', target.fragment);
}

async function rewriteResource(el: Element, attr: string, ctx: ChapterContext): Promise<void> {
  const value = attrLocal(el, attr);
  if (value === null) return;
  const qualified = [...el.attributes].find((a) => a.localName.toLowerCase() === attr);
  const name = qualified?.name ?? attr;
  if (value.startsWith('data:image/')) return;
  if (!value || isExternal(value)) {
    el.removeAttribute(name);
    return;
  }
  const url = await ctx.asset(resolveHref(ctx.path, value).path);
  if (url) el.setAttribute(name, url);
  else el.removeAttribute(name);
}

async function cleanElement(el: Element, ctx: ChapterContext): Promise<void> {
  for (const attr of [...el.attributes]) {
    const name = attr.localName.toLowerCase();
    if (name.startsWith('on') || name === 'srcset' || name === 'srcdoc') {
      el.removeAttribute(attr.name);
    } else if (name === 'formaction' || name === 'action' || name === 'background') {
      el.removeAttribute(attr.name);
    }
  }
  const style = el.getAttribute('style');
  if (style) {
    if (/url\(|text-align|font-family/i.test(style)) {
      el.setAttribute('style', await rewriteCss(style, ctx.path, ctx));
    }
  }
  const name = el.localName.toLowerCase();
  if (name === 'a' || name === 'area') {
    rewriteLink(el, ctx);
  } else if (name === 'image' || name === 'feimage') {
    await rewriteResource(el, 'href', ctx);
  } else if (name === 'use') {
    const href = attrLocal(el, 'href');
    if (href && !href.startsWith('#')) el.remove();
  } else if (['img', 'video', 'audio', 'source', 'track'].includes(name)) {
    await rewriteResource(el, 'src', ctx);
    if (name === 'video') await rewriteResource(el, 'poster', ctx);
    if (name === 'video' || name === 'audio') el.setAttribute('controls', '');
  }
}

/** The element whose children are the page, even in a body-less SVG chapter. */
/** How far into a chapter a title can start, and how many a chapter can have. */
const TITLE_REACH = 200;
const TITLE_LIMIT = 4;
/** Note marks are links alone in a `sup` too, so the link must have a whole line to itself. */
const TITLE_LINE = 'p,div,li,center,section,header';

/**
 * Books often link a chapter's title back to the contents, in a plain paragraph rather
 * than a heading. It should read as a title. A page with many lines that are nothing but
 * a link is a list of links, whose colour is the point, so it's left alone.
 */
function markTitleLinks(root: Element): void {
  const whole = [...root.querySelectorAll('a[data-nb-spine],a[data-nb-url]')].filter((link) => {
    const text = link.textContent.trim();
    const line = link.parentElement;
    return text !== '' && line?.matches(TITLE_LINE) === true && line.textContent.trim() === text;
  });
  if (whole.length === 0 || whole.length > TITLE_LIMIT) return;
  const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let before = 0;
  for (let node = walker.nextNode(); node && before <= TITLE_REACH; node = walker.nextNode()) {
    const link = whole.find((candidate) => candidate.contains(node));
    if (link) link.setAttribute('data-nb-title', '');
    else before += node.textContent?.trim().length ?? 0;
  }
}

function pageRoot(doc: Document): Element {
  return doc.querySelector('body') ?? doc.documentElement;
}

/** Sanitises a chapter's source text. */
export async function sanitizeChapter(
  source: string,
  ctx: ChapterContext,
): Promise<SanitizedChapter> {
  const doc = parseChapter(source);
  const viewport = readViewport(doc);
  const title = collapseSpace(doc.title);
  const styles = await gatherStyles(doc, ctx);
  const root = pageRoot(doc);
  for (const el of root.querySelectorAll(REMOVED)) el.remove();
  for (const form of root.querySelectorAll('form')) {
    const div = form.ownerDocument.createElementNS('http://www.w3.org/1999/xhtml', 'div');
    while (form.firstChild) div.appendChild(form.firstChild);
    form.replaceWith(div);
  }
  for (const el of root.querySelectorAll('*')) await cleanElement(el, ctx);
  markTitleLinks(root);

  const out = document.implementation.createHTMLDocument('');
  for (const child of [...root.childNodes]) out.body.appendChild(out.importNode(child, true));
  const keep = [...root.attributes].filter((a) => ['class', 'id', 'lang', 'dir'].includes(a.name));
  for (const attr of keep) out.body.setAttribute(attr.name, attr.value);
  const shell = out.createElement('div');
  for (const attr of keep) shell.setAttribute(attr.name, attr.value);
  const bodyAttributes = shell.outerHTML.replace(/^<div\s*/, '').replace(/><\/div>$/, '');
  const html = doc.documentElement;
  return {
    body: out.body.innerHTML,
    bodyAttributes,
    styles,
    lang: html.getAttribute('lang') ?? attrLocal(html, 'lang'),
    dir: html.getAttribute('dir'),
    viewport,
    title,
  };
}

/** The Content Security Policy every chapter's frame runs under. */
export const FRAME_CSP = [
  "default-src 'none'",
  "style-src 'unsafe-inline' blob:",
  'img-src blob: data:',
  'font-src blob: data:',
  'media-src blob:',
  "form-action 'none'",
  "base-uri 'none'",
].join('; ');

const escapeAttr = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/** The complete page for a frame. `userCss` comes last so the reader's settings win. */
export function frameDocument(chapter: SanitizedChapter, userCss: string, bookLanguage = ''): string {
  // Hyphenation needs to know the language, and few chapters say.
  const language = chapter.lang ?? bookLanguage;
  const lang = language ? ` lang="${escapeAttr(language)}"` : '';
  const dir = chapter.dir ? ` dir="${escapeAttr(chapter.dir)}"` : '';
  const styles = chapter.styles.map((css) => `<style>${css}</style>`).join('');
  return (
    `<!doctype html><html${lang}${dir}><head><meta charset="utf-8">` +
    `<meta http-equiv="Content-Security-Policy" content="${escapeAttr(FRAME_CSP)}">` +
    `${styles}<style id="nb-user">${userCss}</style></head>` +
    `<body ${chapter.bodyAttributes}>${chapter.body}</body></html>`
  );
}
