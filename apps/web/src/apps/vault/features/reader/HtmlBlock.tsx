import { ExternalLink } from 'lucide-react';
import { createElement, useMemo, type ReactNode } from 'react';

import { openLinkInApp } from '@/system/open';

import { sanitizeHtml, type HtmlNode } from '../../shared/markdown/html';

import { Inlines } from './Inlines';
import styles from './Reader.module.css';

/** The note's own look for the tags that have one here. */
const LOOK: Record<string, string | undefined> = {
  a: styles.external,
  blockquote: styles.quote,
  code: styles.inlineCode,
  h1: styles.h1,
  h2: styles.h2,
  h3: styles.h3,
  h4: styles.h4,
  h5: styles.h5,
  h6: styles.h6,
  hr: styles.rule,
  kbd: styles.kbd,
  li: styles.item,
  mark: styles.mark,
  ol: styles.list,
  p: styles.paragraph,
  pre: styles.htmlPre,
  table: styles.table,
  ul: styles.list,
};

function hostOf(src: string): string {
  try {
    return new URL(src).host;
  } catch {
    return src;
  }
}

function HtmlItem({ node }: { node: HtmlNode }): ReactNode {
  switch (node.kind) {
    case 'text':
      return node.text;
    case 'image':
      return <Inlines nodes={[{ type: 'image', ...node }]} />;
    case 'frame':
      return (
        <a
          className={styles.htmlFrame}
          href={node.src}
          target="_blank"
          rel="noreferrer noopener"
          onClick={openLinkInApp}
        >
          <ExternalLink size={14} aria-hidden />
          <span>
            Embedded page from <strong>{hostOf(node.src)}</strong>
          </span>
        </a>
      );
    case 'element': {
      // Only what the sanitiser named gets through to the element, nothing by spreading.
      const props = {
        className: LOOK[node.tag],
        style: node.style,
        title: node.title,
        colSpan: node.colSpan,
        rowSpan: node.rowSpan,
        start: node.start,
        open: node.open,
        ...(node.href && {
          href: node.href,
          target: '_blank',
          rel: 'noreferrer noopener',
          onClick: openLinkInApp,
        }),
      };
      // br and hr can't be given children, even an empty list.
      return node.children.length
        ? createElement(node.tag, props, <Nodes nodes={node.children} />)
        : createElement(node.tag, props);
    }
  }
}

function Nodes({ nodes }: { nodes: HtmlNode[] }) {
  return nodes.map((node, index) => <HtmlItem key={index} node={node} />);
}

/** A run of raw HTML from a note, through the allowlist and out as ordinary React elements. */
export function HtmlBlock({ raw, line }: { raw: string; line: number }) {
  const nodes = useMemo(() => sanitizeHtml(raw), [raw]);
  if (!nodes.length) return null;
  return (
    <div data-line={line} className={styles.html}>
      <Nodes nodes={nodes} />
    </div>
  );
}
