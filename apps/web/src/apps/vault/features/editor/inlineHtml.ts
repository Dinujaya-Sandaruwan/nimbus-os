import { Decoration, WidgetType } from '@codemirror/view';

import { closingTag, readHtmlTag, safeHref, type HtmlTag } from '../../shared/markdown/inline';

const LOOK: Partial<Record<string, string>> = {
  code: 'cm-vInlineCode',
  kbd: 'cm-vKbd',
  mark: 'cm-vMark',
};

const cssText = (style: Record<string, string>) =>
  Object.entries(style)
    .map(([key, value]) => `${key.replace(/[A-Z]/g, (cap) => `-${cap.toLowerCase()}`)}: ${value}`)
    .join('; ');

/** What a tag makes of the text it holds. */
export function htmlMark({ name, tag, style, title, attributes }: HtmlTag): Decoration | null {
  const shown: Record<string, string> = {};
  if (style) shown.style = cssText(style);
  if (title) shown.title = title;
  if (name === 'a') {
    const href = safeHref(attributes.get('href')?.trim() ?? '');
    return href
      ? Decoration.mark({ class: 'cm-vLink', attributes: { ...shown, 'data-href': href } })
      : null;
  }
  if (!tag) return null;
  const className = LOOK[tag];
  return Decoration.mark({
    tagName: tag,
    ...(className && { class: className }),
    attributes: shown,
  });
}

export interface HtmlSpan {
  tag: HtmlTag;
  /** Where the text in it ends, and where the closing tag, if there is one, ends. */
  textEnd: number;
  end: number;
  closed: boolean;
}

/** Reads a written tag. Null for what stays as text, as the reader leaves it. */
export function htmlTagOf(raw: string): HtmlTag | null {
  const tag = readHtmlTag(raw.slice(1, -1));
  return tag && (tag.tag || tag.name === 'a') ? tag : null;
}

/** How far an opening tag reaches. Only along its own line: a mark can't cross lines here. */
export function htmlSpanEnd(
  tag: HtmlTag,
  lineText: string,
  lineFrom: number,
  tagTo: number,
): HtmlSpan {
  const { start, next } = closingTag(lineText, tag.name, tagTo - lineFrom);
  return {
    tag,
    textEnd: lineFrom + start,
    end: lineFrom + next,
    closed: start < lineText.length,
  };
}

export const isLineBreakTag = (raw: string) => /^<br\s*\/?>$/i.test(raw);

class BreakWidget extends WidgetType {
  override eq() {
    return true;
  }
  toDOM() {
    return document.createElement('br');
  }
}

export const LINE_BREAK = Decoration.replace({ widget: new BreakWidget() });
