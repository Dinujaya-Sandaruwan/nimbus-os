import { defineLanguageFacet, Language, languageDataProp } from '@codemirror/language';
import { syntaxHighlighting } from '@codemirror/language';
import type { Text } from '@codemirror/state';
import { tags as t } from '@lezer/highlight';
import {
  GFM,
  parseCode,
  parser as commonmark,
  type BlockContext,
  type InlineContext,
  type Line,
  type MarkdownConfig,
} from '@lezer/markdown';

import { parserForFence } from '../../shared/highlight/engine';
import { codeHighlighter } from '../../shared/highlight/tags';
import { parseFrontmatter, type Frontmatter } from '../../shared/markdown/frontmatter';
import { inlineMathClose } from '../../shared/markdown/inline';

const OPEN_BRACKET = 91;
const BANG = 33;
const EQUALS = 61;
const HASH = 35;
const PERCENT = 37;
const CARET = 94;
const DOLLAR = 36;

const MARKED_TASK = /^\[[^\s\]xX^]\][ \t]/;
const FOOTNOTE_REF = /^\[\^[^\]\s]+\]/;
const FOOTNOTE_MARK = /^\[\^[^\]\s]+\]:[ \t]*/;

/** Where a [[ ]] starting at `open` ends, on the same line and with something in it. */
function closingBrackets(cx: InlineContext, open: number): number {
  const rest = cx.slice(open, cx.end);
  const lineBreak = rest.indexOf('\n');
  const line = lineBreak === -1 ? rest : rest.slice(0, lineBreak);
  const close = line.indexOf(']]');
  return close <= 0 ? -1 : open + close;
}

const PUNCTUATION = /[!-/:-@[-`{-~\p{P}\p{S}]/u;
const HIGHLIGHT_DELIMITER = { resolve: 'Highlight', mark: 'HighlightMark' };
const TAG = /^#[\p{L}\p{M}\p{N}_/-]+/u;

/** Whether this line opens a math block: $$, with a later line or this one to close it. */
function mathStartsAt(cx: BlockContext, line: Line): boolean {
  const text = line.text.slice(line.pos);
  if (!text.startsWith('$$') || line.indent - line.baseIndent >= 4) return false;
  const trimmed = text.trim();
  if (trimmed.length > 4 && trimmed.endsWith('$$')) return true;
  const lineEnd = cx.lineStart + line.text.length;
  // Block parsers can only peek one line ahead by the public API, and this can't be undone.
  const { input } = cx as unknown as {
    input: { read(from: number, to: number): string; length: number };
  };
  const rest = input.read(lineEnd, input.length);
  return rest.split('\n').some((later) => later.trim().endsWith('$$'));
}

/** What Obsidian adds to Markdown that the stock parser reads as plain text. */
const vaultSyntax: MarkdownConfig = {
  defineNodes: [
    { name: 'WikiLink', style: t.link },
    { name: 'WikiEmbed', style: t.link },
    { name: 'WikiMark', style: t.processingInstruction },
    { name: 'Highlight' },
    { name: 'HighlightMark', style: t.processingInstruction },
    { name: 'Tag', style: t.meta },
    { name: 'VaultComment', style: t.comment },
    { name: 'FootnoteRef' },
    { name: 'FootnoteDef', block: true },
    { name: 'FootnoteMark', style: t.processingInstruction },
    { name: 'InlineMath' },
    { name: 'MathBlock', block: true },
  ],
  parseBlock: [
    {
      // The stock parser only takes [ ] and [x], and the reader takes any mark at all.
      name: 'MarkedTask',
      after: 'SetextHeading',
      leaf: (cx, leaf) =>
        MARKED_TASK.test(leaf.content) && cx.parentType().name === 'ListItem'
          ? {
              nextLine: () => false,
              finish(inner, item) {
                inner.addLeafElement(
                  item,
                  inner.elt('Task', item.start, item.start + item.content.length, [
                    inner.elt('TaskMarker', item.start, item.start + 3),
                    ...inner.parser.parseInline(item.content.slice(3), item.start + 3),
                  ]),
                );
                return true;
              },
            }
          : null,
    },
    {
      name: 'MathBlock',
      before: 'LinkReference',
      // As for the reader: it cuts a paragraph short, and only if something closes it.
      endLeaf: (cx, line) => mathStartsAt(cx, line),
      parse(cx, line) {
        if (!mathStartsAt(cx, line)) return false;
        const from = cx.lineStart + line.pos;
        let to = cx.lineStart + line.text.length;
        const first = line.text.slice(line.pos).trim();
        let closed = first.length > 4 && first.endsWith('$$');
        // How the stock fenced block asks if a line is still in its quote or list; it's not in the types.
        while (
          !closed &&
          cx.nextLine() &&
          (line as unknown as { depth: number }).depth >= cx.depth
        ) {
          to = cx.lineStart + line.text.length;
          closed = line.text.trim().endsWith('$$');
        }
        if (closed) cx.nextLine();
        cx.addElement(cx.elt('MathBlock', from, to));
        return true;
      },
    },
    {
      name: 'FootnoteDef',
      before: 'LinkReference',
      // The reader lets a definition cut a paragraph short, so it starts here too.
      endLeaf: (_cx, line) => FOOTNOTE_MARK.test(line.text.slice(line.pos)),
      parse(cx, line) {
        const mark = FOOTNOTE_MARK.exec(line.text.slice(line.pos));
        if (!mark || line.indent - line.baseIndent >= 4) return false;
        const from = cx.lineStart + line.pos;
        const markEnd = from + mark[0].length;
        const children = [
          cx.elt('FootnoteMark', from, markEnd),
          ...cx.parser.parseInline(line.text.slice(line.pos + mark[0].length), markEnd),
        ];
        let to = cx.lineStart + line.text.length;
        // Text indented under it belongs to it, not to a code block. At the top level only,
        // as the parser doesn't say when a line has left a quote or list around it.
        while (cx.nextLine() && cx.depth === 1 && line.next !== -1) {
          if (line.indent < 4) break;
          children.push(
            ...cx.parser.parseInline(line.text.slice(line.pos), cx.lineStart + line.pos),
          );
          to = cx.lineStart + line.text.length;
        }
        cx.addElement(cx.elt('FootnoteDef', from, to, children));
        return true;
      },
    },
  ],
  parseInline: [
    {
      name: 'InlineMath',
      parse(cx, next, pos) {
        if (next !== DOLLAR) return -1;
        const close = inlineMathClose(cx.slice(pos, cx.end), 0);
        return close === -1 ? -1 : cx.addElement(cx.elt('InlineMath', pos, pos + close + 1));
      },
    },
    {
      name: 'VaultComment',
      parse(cx, next, pos) {
        if (next !== PERCENT || cx.char(pos + 1) !== PERCENT) return -1;
        const close = cx.slice(pos + 2, cx.end).indexOf('%%');
        return close === -1 ? -1 : cx.addElement(cx.elt('VaultComment', pos, pos + close + 4));
      },
    },
    {
      name: 'FootnoteRef',
      before: 'Link',
      parse(cx, next, pos) {
        if (next !== OPEN_BRACKET || cx.char(pos + 1) !== CARET) return -1;
        const match = FOOTNOTE_REF.exec(cx.slice(pos, cx.end));
        return match ? cx.addElement(cx.elt('FootnoteRef', pos, pos + match[0].length)) : -1;
      },
    },
    {
      name: 'WikiLink',
      before: 'Link',
      parse(cx, next, pos) {
        if (next !== OPEN_BRACKET || cx.char(pos + 1) !== OPEN_BRACKET) return -1;
        const close = closingBrackets(cx, pos + 2);
        if (close === -1) return -1;
        return cx.addElement(
          cx.elt('WikiLink', pos, close + 2, [
            cx.elt('WikiMark', pos, pos + 2),
            cx.elt('WikiMark', close, close + 2),
          ]),
        );
      },
    },
    {
      name: 'WikiEmbed',
      before: 'Image',
      parse(cx, next, pos) {
        if (next !== BANG || cx.char(pos + 1) !== OPEN_BRACKET) return -1;
        if (cx.char(pos + 2) !== OPEN_BRACKET) return -1;
        const close = closingBrackets(cx, pos + 3);
        if (close === -1) return -1;
        return cx.addElement(
          cx.elt('WikiEmbed', pos, close + 2, [
            cx.elt('WikiMark', pos, pos + 3),
            cx.elt('WikiMark', close, close + 2),
          ]),
        );
      },
    },
    {
      name: 'Highlight',
      after: 'Emphasis',
      parse(cx, next, pos) {
        if (next !== EQUALS || cx.char(pos + 1) !== EQUALS || cx.char(pos + 2) === EQUALS) {
          return -1;
        }
        const before = cx.slice(pos - 1, pos);
        const after = cx.slice(pos + 2, pos + 3);
        const spaceBefore = /\s|^$/.test(before);
        const spaceAfter = /\s|^$/.test(after);
        const markBefore = PUNCTUATION.test(before);
        const markAfter = PUNCTUATION.test(after);
        return cx.addDelimiter(
          HIGHLIGHT_DELIMITER,
          pos,
          pos + 2,
          !spaceAfter && (!markAfter || spaceBefore || markBefore),
          !spaceBefore && (!markBefore || spaceAfter || markAfter),
        );
      },
    },
    {
      name: 'Tag',
      parse(cx, next, pos) {
        if (next !== HASH) return -1;
        const before = cx.slice(pos - 1, pos);
        // The same places the reader takes a tag: "a#b" and "#2" stay text.
        if (before && !/[\s([{,;]/.test(before)) return -1;
        const match = TAG.exec(cx.slice(pos, cx.end));
        if (!match || !/[^\d/-]/.test(match[0].slice(1))) return -1;
        return cx.addElement(cx.elt('Tag', pos, pos + match[0].length));
      },
    },
  ],
};

const data = defineLanguageFacet({ commentTokens: { block: { open: '<!--', close: '-->' } } });

/**
 * Markdown with the vault's own syntax, and fenced code handed to the same
 * parsers the reader colours with, so a block looks the same in both.
 */
export const noteLanguage = new Language(
  data,
  commonmark.configure([
    GFM,
    vaultSyntax,
    parseCode({ codeParser: parserForFence }),
    { props: [languageDataProp.add({ Document: data })] },
  ]),
  [],
  'markdown',
);

/**
 * Colours code only: the note's own structure is drawn by the live preview, and
 * the shared palette would otherwise paint markup like a program.
 */
export const codeColours = syntaxHighlighting({
  style: (tags) => codeHighlighter.style(tags),
  scope: (type) => type.prop(languageDataProp) !== data,
});

export interface FrontmatterBlock extends Frontmatter {
  /** The end of the closing line, before its line break. */
  to: number;
}

/**
 * The YAML block at the top of a note. Read from the text, not the parse tree:
 * Markdown sees a rule and a heading there, and the parser can't look back at
 * the start of the document.
 */
export function frontmatterOf(doc: Text): FrontmatterBlock | null {
  if (doc.line(1).text.trimEnd() !== '---') return null;
  const lines: string[] = [];
  for (const line of doc.iterLines()) {
    lines.push(line);
    if (lines.length > 1 && /^(---|\.\.\.)\s*$/.test(line)) break;
  }
  const parsed = parseFrontmatter(lines);
  if (!parsed) return null;
  return { ...parsed, to: doc.line(parsed.endLine + 1).to };
}
