import { syntaxTree } from '@codemirror/language';
import type { EditorState, Range } from '@codemirror/state';
import {
  Decoration,
  ViewPlugin,
  type DecorationSet,
  type EditorView,
  type WidgetType,
  type ViewUpdate,
} from '@codemirror/view';
import type { SyntaxNodeRef } from '@lezer/common';

import { parseInline, parseRef } from '../../shared/markdown/inline';

import { repeatsTitle } from '../../shared/markdown/blocks';

import { editorEnv, refreshPreview } from './env';
import { FootnoteNumberWidget, footnoteNumbersOf, FootnoteRefWidget } from './footnotes';
import { htmlMark, htmlSpanEnd, htmlTagOf, isLineBreakTag, LINE_BREAK } from './inlineHtml';
import {
  isEmbedRevealed,
  isFinding,
  isMarkerRevealed,
  isPieceRevealed,
  isRevealed,
  isSpanRevealed,
  revealField,
} from './reveal';
import { frontmatterOf } from './syntax';
import {
  BulletWidget,
  CheckboxWidget,
  CodeBarWidget,
  isDoneMark,
  embedWidget,
  webImageWidget,
  PlaceWidget,
  releaseImages,
} from './widgets';
import { MathWidget } from './mathWidget';
import { releaseMedia } from './mediaWidget';

const HIDE = Decoration.replace({});
const BULLET = Decoration.replace({ widget: new BulletWidget() });
const PLACE = Decoration.replace({ widget: new PlaceWidget() });
const checkbox = (mark: string) => Decoration.replace({ widget: new CheckboxWidget(mark) });

/** Text styles that stay on whether or not the markup around them shows. */
const MARKS: Record<string, { mark: Decoration; marker: string }> = {
  Emphasis: {
    mark: Decoration.mark({ class: 'cm-vEm' }),
    marker: 'EmphasisMark',
  },
  StrongEmphasis: {
    mark: Decoration.mark({ class: 'cm-vStrong' }),
    marker: 'EmphasisMark',
  },
  Strikethrough: {
    mark: Decoration.mark({ class: 'cm-vStrike' }),
    marker: 'StrikethroughMark',
  },
  Highlight: {
    mark: Decoration.mark({ class: 'cm-vMark' }),
    marker: 'HighlightMark',
  },
};
const INLINE_CODE = Decoration.mark({ class: 'cm-vInlineCode' });
const LINK = Decoration.mark({ class: 'cm-vLink' });
const WIKI = Decoration.mark({ class: 'cm-vWiki' });
const WIKI_MISSING = Decoration.mark({ class: 'cm-vWiki cm-vUnresolved' });
const TAG = Decoration.mark({ class: 'cm-vTag' });
const ORDERED_MARK = Decoration.mark({ class: 'cm-vOrderedMark' });
const COMMENT = Decoration.mark({ class: 'cm-vComment' });
const FOOTNOTE = Decoration.mark({ class: 'cm-vFootnoteSource' });
const MATH_SOURCE = Decoration.mark({ class: 'cm-vMathSource' });

const HEADING = /^ATXHeading([1-6])$/;
const SETEXT = /^SetextHeading([12])$/;

interface LineStyle {
  classes: Set<string>;
  listDepth: number;
  quoteDepth: number;
  /** A list line, whose source indent is replaced by CSS padding. */
  listed: boolean;
}

/**
 * Everything the live preview draws on the text between `from` and `to`, given
 * which lines are revealed. No DOM, so which markup hides where can be tested.
 */
export function buildLiveDecorations(state: EditorState, from: number, to: number): DecorationSet {
  const { doc } = state;
  const env = state.facet(editorEnv).current;
  const out: Range<Decoration>[] = [];
  const lines = new Map<number, LineStyle>();
  const front = frontmatterOf(doc);
  const start = front ? front.to + 1 : 0;

  const styleOf = (lineFrom: number): LineStyle => {
    let style = lines.get(lineFrom);
    if (!style) {
      style = {
        classes: new Set(),
        listDepth: 0,
        quoteDepth: 0,
        listed: false,
      };
      lines.set(lineFrom, style);
    }
    return style;
  };
  /** Runs for each line of a node that's in the part being drawn. */
  const eachLine = (a: number, b: number, run: (lineFrom: number, lineTo: number) => void) => {
    let line = doc.lineAt(Math.max(a, from));
    const end = Math.min(b, to);
    for (;;) {
      run(line.from, line.to);
      if (line.to >= end || line.number === doc.lines) break;
      line = doc.line(line.number + 1);
    }
  };
  // Plugins can't hide a line break, and markup split over lines mustn't try.
  const oneLine = (a: number, b: number) => a < b && doc.lineAt(a).to >= b;
  const hide = (a: number, b: number) => {
    if (oneLine(a, b)) out.push(HIDE.range(a, b));
  };
  /** One piece of a span's markup, showing while the caret is on the span. */
  const hidePiece = (spanFrom: number, spanTo: number, a: number, b: number) => {
    if (!isPieceRevealed(state, spanFrom, spanTo, a, b)) hide(a, b);
  };
  /** Also takes the space after a marker, which would otherwise indent the text. */
  const pastSpace = (at: number) => {
    const after = doc.sliceString(at, Math.min(at + 1, doc.length));
    return after === ' ' || after === '\t' ? at + 1 : at;
  };

  let listDepth = 0;
  let quoteDepth = 0;
  /** Each closing tag of raw HTML found ahead, and where the tag it closes starts. */
  const closers = new Map<number, number>();

  const enter = (node: SyntaxNodeRef): false | undefined => {
    if (node.to <= start && start > 0) return false;
    const { name } = node;

    const heading = HEADING.exec(name);
    if (heading) {
      eachLine(node.from, node.to, (lineFrom) => {
        styleOf(lineFrom)
          .classes.add('cm-vh')
          .add(`cm-vh${heading[1] ?? ''}`);
      });
      for (const mark of node.node.getChildren('HeaderMark')) {
        if (mark.from === node.from) {
          const end = pastSpace(mark.to);
          if (!isMarkerRevealed(state, mark.from, end)) hide(mark.from, end);
        } else {
          let lead = mark.from;
          while (lead > node.from && /[ \t]/.test(doc.sliceString(lead - 1, lead))) lead--;
          hidePiece(lead, mark.to, lead, mark.to);
        }
      }
      return;
    }

    const setext = SETEXT.exec(name);
    if (setext) {
      const underline = node.node.getChild('HeaderMark');
      eachLine(node.from, node.to, (lineFrom, lineTo) => {
        const style = styleOf(lineFrom);
        if (underline && underline.from >= lineFrom && underline.to <= lineTo) {
          if (!isRevealed(state, lineFrom, lineTo)) {
            style.classes.add('cm-vCollapsed');
            hide(lineFrom, lineTo);
          }
        } else {
          style.classes.add('cm-vh').add(`cm-vh${setext[1] ?? ''}`);
        }
      });
      return;
    }

    const styled = MARKS[name];
    if (styled) {
      out.push(styled.mark.range(node.from, node.to));
      for (const mark of node.node.getChildren(styled.marker)) {
        hidePiece(node.from, node.to, mark.from, mark.to);
      }
      return;
    }

    switch (name) {
      case 'InlineCode':
        out.push(INLINE_CODE.range(node.from, node.to));
        for (const mark of node.node.getChildren('CodeMark')) {
          hidePiece(node.from, node.to, mark.from, mark.to);
        }
        return false;

      case 'Escape':
        hidePiece(node.from, node.to, node.from, node.from + 1);
        return false;

      case 'Comment':
      case 'VaultComment': {
        const { from: a, to: b } = node;
        const wholeLine = doc.lineAt(a).from === a && doc.lineAt(b).to === b;
        if (isSpanRevealed(state, a, b) || (wholeLine && isEmbedRevealed(state, a, b))) {
          out.push(COMMENT.range(a, b));
        } else {
          eachLine(a, b, (lineFrom, lineTo) => {
            hide(Math.max(a, lineFrom), Math.min(b, lineTo));
          });
        }
        return false;
      }

      case 'MathBlock':
        out.push(MATH_SOURCE.range(node.from, node.to));
        return false;

      case 'InlineMath': {
        if (isSpanRevealed(state, node.from, node.to)) {
          out.push(MATH_SOURCE.range(node.from, node.to));
          return false;
        }
        const text = doc.sliceString(node.from + 1, node.to - 1);
        out.push(Decoration.replace({ widget: new MathWidget(text) }).range(node.from, node.to));
        return false;
      }

      case 'FootnoteRef': {
        if (isSpanRevealed(state, node.from, node.to)) {
          out.push(FOOTNOTE.range(node.from, node.to));
          return false;
        }
        const id = doc.sliceString(node.from + 2, node.to - 1);
        const label = String(footnoteNumbersOf(doc).get(id) ?? id);
        out.push(
          Decoration.replace({
            widget: new FootnoteRefWidget(id, label),
          }).range(node.from, node.to),
        );
        return false;
      }

      case 'FootnoteDef':
        eachLine(node.from, node.to, (lineFrom) => {
          styleOf(lineFrom).classes.add('cm-vFootnoteDef');
        });
        return;

      case 'FootnoteMark': {
        if (isMarkerRevealed(state, node.from, node.to)) {
          out.push(FOOTNOTE.range(node.from, node.to));
          return false;
        }
        const id = /^\[\^([^\]\s]+)\]/.exec(doc.sliceString(node.from, node.to))?.[1] ?? '';
        const label = String(footnoteNumbersOf(doc).get(id) ?? id);
        out.push(
          Decoration.replace({ widget: new FootnoteNumberWidget(label) }).range(node.from, node.to),
        );
        return false;
      }

      case 'HTMLTag': {
        const raw = doc.sliceString(node.from, node.to);
        if (isLineBreakTag(raw)) {
          if (!isSpanRevealed(state, node.from, node.to)) {
            out.push(LINE_BREAK.range(node.from, node.to));
          }
          return false;
        }
        const tag = htmlTagOf(raw);
        if (!tag) return false;
        // A stray closing tag or an empty one has nothing to show, as in the reader.
        if (tag.closing || tag.empty) {
          hidePiece(closers.get(node.from) ?? node.from, node.to, node.from, node.to);
          return false;
        }
        const line = doc.lineAt(node.from);
        const span = htmlSpanEnd(tag, line.text, line.from, node.to);
        if (span.closed) closers.set(span.textEnd, node.from);
        hidePiece(node.from, span.end, node.from, node.to);
        const mark = htmlMark(tag);
        if (mark && node.to < span.textEnd) out.push(mark.range(node.to, span.textEnd));
        return false;
      }

      case 'Link': {
        const marks = node.node.getChildren('LinkMark');
        const hasDestination = node.node.getChild('URL') !== null;
        // "[!note]" and "[word]" are brackets until they lead somewhere, as in the reader.
        if (hasDestination || node.node.getChild('LinkLabel')) {
          out.push(LINK.range(node.from, node.to));
        }
        const open = marks[0];
        const close = marks[1];
        if (hasDestination && open && close) {
          hidePiece(node.from, node.to, open.from, open.to);
          hidePiece(node.from, node.to, close.from, node.to);
        }
        return;
      }

      case 'Autolink': {
        for (const mark of node.node.getChildren('LinkMark')) {
          hidePiece(node.from, node.to, mark.from, mark.to);
        }
        return;
      }

      case 'URL': {
        const parent = node.node.parent?.name;
        if (parent !== 'Link' && parent !== 'Image') out.push(LINK.range(node.from, node.to));
        return false;
      }

      case 'WikiLink': {
        const inner = doc.sliceString(node.from + 2, node.to - 2);
        const ref = parseRef(inner);
        const missing = env?.listed && !env.resolve(ref.target);
        out.push((missing ? WIKI_MISSING : WIKI).range(node.from, node.to));
        if (!isSpanRevealed(state, node.from, node.to)) {
          const body = node.from + 2;
          const bar = inner.search(/\\?\|/);
          const hash = inner.indexOf('#');
          if (bar !== -1) {
            hide(node.from, body + inner.indexOf('|') + 1);
          } else if (hash === 0) {
            hide(node.from, body + 1);
          } else {
            hide(node.from, body);
            if (hash > 0) out.push(PLACE.range(body + hash, body + hash + 1));
          }
          hide(node.to - 2, node.to);
        }
        return false;
      }

      case 'WikiEmbed': {
        if (!oneLine(node.from, node.to)) return false;
        const ref = parseRef(doc.sliceString(node.from + 3, node.to - 2));
        const widget = embedWidget(env, ref);
        if (isEmbedRevealed(state, node.from, node.to)) {
          out.push(Decoration.widget({ widget, side: 1 }).range(node.to));
        } else {
          out.push(Decoration.replace({ widget }).range(node.from, node.to));
        }
        return false;
      }

      case 'Image': {
        if (!oneLine(node.from, node.to)) return false;
        const parsed = parseInline(doc.sliceString(node.from, node.to))[0];
        let widget: WidgetType;
        if (parsed?.type === 'image') {
          widget = webImageWidget(parsed.src, parsed.alt, parsed.width, parsed.height);
        } else if (parsed?.type === 'embed') {
          widget = embedWidget(env, parsed.ref);
        } else {
          return false;
        }
        if (isEmbedRevealed(state, node.from, node.to)) {
          out.push(Decoration.widget({ widget, side: 1 }).range(node.to));
        } else {
          out.push(Decoration.replace({ widget }).range(node.from, node.to));
        }
        return false;
      }

      case 'Tag':
        out.push(TAG.range(node.from, node.to));
        return false;

      case 'Blockquote':
        quoteDepth++;
        eachLine(node.from, node.to, (lineFrom) => {
          const style = styleOf(lineFrom);
          style.classes.add('cm-vQuote');
          style.quoteDepth = quoteDepth;
        });
        return;

      case 'QuoteMark': {
        const end = pastSpace(node.to);
        if (!isMarkerRevealed(state, node.from, end)) hide(node.from, end);
        return false;
      }

      case 'ListItem': {
        listDepth++;
        const item = node.node;
        const ordered = item.parent?.name === 'OrderedList';
        const mark = item.getChild('ListMark');
        const task = item.getChild('Task');
        const marker = task?.getChild('TaskMarker') ?? null;
        const first = doc.lineAt(node.from).from;
        eachLine(node.from, node.to, (lineFrom, lineTo) => {
          if (lineFrom === lineTo) return;
          // Text run on with no indent is part of the item only to the parser, and doesn't look it.
          if (lineFrom !== first && /^[^\s>]/.test(doc.sliceString(lineFrom, lineTo))) return;
          const style = styleOf(lineFrom);
          style.listDepth = listDepth;
          style.listed = true;
          // An inner item overwrites its outer item's lines, as it comes later.
          style.classes.delete('cm-vCont');
          if (lineFrom !== first) style.classes.add('cm-vCont');
        });
        if (first >= from) {
          const style = styleOf(first);
          if (marker) {
            style.classes.add('cm-vTaskLine');
            if (isDoneMark(doc.sliceString(marker.from, marker.to).charAt(1))) {
              style.classes.add('cm-vTaskDone');
            }
          } else {
            style.classes.add(ordered ? 'cm-vOrdered' : 'cm-vBulleted');
          }
          if (mark) {
            if (marker) {
              const end = pastSpace(marker.to);
              if (!isMarkerRevealed(state, mark.from, end)) {
                if (oneLine(mark.from, end)) {
                  const box = checkbox(doc.sliceString(marker.from, marker.to).charAt(1));
                  out.push(box.range(mark.from, end));
                }
              } else if (ordered) {
                out.push(ORDERED_MARK.range(mark.from, mark.to));
              }
            } else if (ordered) {
              out.push(ORDERED_MARK.range(mark.from, mark.to));
            } else if (!isMarkerRevealed(state, mark.from, pastSpace(mark.to))) {
              out.push(BULLET.range(mark.from, pastSpace(mark.to)));
            }
          }
        }
        return;
      }

      case 'HorizontalRule': {
        if (!isRevealed(state, node.from, node.to)) {
          styleOf(doc.lineAt(node.from).from).classes.add('cm-vRule');
          hide(node.from, node.to);
        }
        return false;
      }

      case 'FencedCode': {
        const firstLine = doc.lineAt(node.from);
        const lastLine = doc.lineAt(node.to);
        // A match in the code itself is already there to see, with no need for the fences.
        const shown = isFinding(state)
          ? isRevealed(state, firstLine.from, firstLine.to) ||
            isRevealed(state, lastLine.from, lastLine.to)
          : isRevealed(state, node.from, node.to);
        const marks = node.node.getChildren('CodeMark');
        const closed = marks.length > 1 && lastLine.number > firstLine.number;
        eachLine(node.from, node.to, (lineFrom) => {
          const style = styleOf(lineFrom);
          style.classes.add('cm-vCode');
          if (lineFrom === firstLine.from) style.classes.add('cm-vCodeOpen');
          if (lineFrom === lastLine.from) style.classes.add('cm-vCodeClose');
        });
        for (const mark of node.node.getChildren('QuoteMark')) {
          const end = pastSpace(mark.to);
          if (!isMarkerRevealed(state, mark.from, end)) hide(mark.from, end);
        }
        if (!shown) {
          if (firstLine.from >= from) {
            const info = node.node.getChild('CodeInfo');
            const language = info ? doc.sliceString(info.from, info.to) : '';
            const widget = new CodeBarWidget(language);
            styleOf(firstLine.from).classes.add('cm-vCodeBarLine');
            out.push(Decoration.replace({ widget }).range(firstLine.from, firstLine.to));
          }
          // Keeps the closing line's height, so nothing jumps when it's revealed.
          if (closed && lastLine.to <= to) {
            styleOf(lastLine.from).classes.add('cm-vCodeEnd');
            hide(lastLine.from, lastLine.to);
          }
        }
        return false;
      }

      case 'CodeBlock':
        eachLine(node.from, node.to, (lineFrom) => {
          const style = styleOf(lineFrom);
          style.classes.add('cm-vCode').add('cm-vCodeIndented');
          if (lineFrom === doc.lineAt(node.from).from) style.classes.add('cm-vCodeOpen');
          if (lineFrom === doc.lineAt(node.to).from) style.classes.add('cm-vCodeClose');
        });
        return false;

      case 'Table': {
        const replaced =
          node.node.parent?.name === 'Document' && !isRevealed(state, node.from, node.to);
        // Top-level tables are drawn by the block field; any other stays as aligned text.
        if (!replaced) {
          eachLine(node.from, node.to, (lineFrom) => {
            styleOf(lineFrom).classes.add('cm-vTableSource');
          });
        }
        return false;
      }

      default:
        return;
    }
  };

  const leave = (node: SyntaxNodeRef) => {
    if (node.name === 'ListItem') listDepth--;
    else if (node.name === 'Blockquote') quoteDepth--;
  };

  if (to >= start) {
    syntaxTree(state).iterate({
      from: Math.max(from, start),
      to,
      enter,
      leave,
    });
  }

  // The first text in a note starts the page, with no heading gap above it.
  let top = start <= doc.length ? doc.lineAt(start) : null;
  while (top?.text.trim() === '' && top.number < doc.lines) top = doc.line(top.number + 1);
  if (top) {
    const style = lines.get(top.from);
    style?.classes.add('cm-vFirst');
    // Only says what the note's name says, right above it, so it doesn't read as a second title.
    const heading = /^#\s+(.*?)(?:\s+#+)?\s*$/.exec(top.text);
    if (heading && env && repeatsTitle(heading[1] ?? '', env.rel)) {
      style?.classes.add('cm-vTitleEcho');
    }
  }

  // One blank line is the gap between blocks, the size the reader leaves. More than one
  // is something the writer asked for, and stays as written.
  const blank = (number: number) =>
    number >= 1 && number <= doc.lines && doc.line(number).text.trim() === '';
  let at = doc.lineAt(from).number;
  const lastDrawn = doc.lineAt(to).number;
  for (; at <= lastDrawn; at++) {
    const line = doc.line(at);
    if (line.from < start || !blank(at) || lines.has(line.from)) continue;
    if (at === 1 || at === doc.lines || blank(at - 1) || blank(at + 1)) continue;
    const above = doc.line(at - 1);
    const tight = lines.get(above.from)?.classes.has('cm-vh') || front?.to === above.to;
    styleOf(line.from).classes.add(tight ? 'cm-vGapTight' : 'cm-vGap');
  }

  for (const [lineFrom, style] of lines) {
    if (style.listed && !style.classes.has('cm-vCode')) {
      const line = doc.lineAt(lineFrom);
      const indent = /^[ \t]*/.exec(line.text)?.[0].length ?? 0;
      hide(lineFrom, lineFrom + indent);
    }
    const css = [
      style.listDepth && `--d:${style.listDepth}`,
      style.quoteDepth && `--q:${style.quoteDepth}`,
    ]
      .filter(Boolean)
      .join(';');
    out.push(
      Decoration.line({
        class: [...style.classes].join(' ') || undefined,
        attributes: css ? { style: css } : undefined,
      }).range(lineFrom),
    );
  }

  return Decoration.set(out, true);
}

/** Live preview over what's on screen; only those lines pay for it as you type. */
export const livePreview = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(readonly view: EditorView) {
      this.decorations = this.build();
    }
    build() {
      const { from, to } = this.view.viewport;
      return buildLiveDecorations(this.view.state, from, to);
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.viewportChanged ||
        syntaxTree(update.startState) !== syntaxTree(update.state) ||
        update.startState.field(revealField) !== update.state.field(revealField) ||
        update.transactions.some((tr) => tr.effects.some((effect) => effect.is(refreshPreview)))
      ) {
        this.decorations = this.build();
      }
    }
    destroy() {
      releaseImages(this.view);
      releaseMedia(this.view);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);
