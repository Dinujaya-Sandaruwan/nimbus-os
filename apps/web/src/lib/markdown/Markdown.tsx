import { Fragment, useMemo, type ReactNode } from 'react';

import styles from './Markdown.module.css';
import { parseMarkdown, type Inline } from './parse';

function renderInline(nodes: Inline[]): ReactNode[] {
  return nodes.map((node, index) => {
    switch (node.type) {
      case 'text':
        return <Fragment key={index}>{node.text}</Fragment>;
      case 'strong':
        return <strong key={index}>{renderInline(node.children)}</strong>;
      case 'em':
        return <em key={index}>{renderInline(node.children)}</em>;
      case 'strike':
        return <s key={index}>{renderInline(node.children)}</s>;
      case 'code':
        return <code key={index}>{node.text}</code>;
      case 'link':
        return (
          <a key={index} href={node.href} target="_blank" rel="noreferrer noopener">
            {renderInline(node.children)}
          </a>
        );
    }
  });
}

interface MarkdownProps {
  source: string;
  /** Called with the source line of a checkbox that was clicked. */
  onToggle?: (line: number) => void;
  /** Handles plain clicks on links; otherwise they open in a new browser tab. */
  onOpenLink?: (href: string) => void;
}

/** Renders Markdown as React elements; no HTML is ever injected. */
export function Markdown({ source, onToggle, onOpenLink }: MarkdownProps) {
  const blocks = useMemo(() => parseMarkdown(source), [source]);
  return (
    <div
      className={styles.markdown}
      onClick={(event) => {
        const link = (event.target as HTMLElement).closest('a[href]');
        if (!onOpenLink || !(link instanceof HTMLAnchorElement)) return;
        if (
          event.button !== 0 ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey
        ) {
          return;
        }
        event.preventDefault();
        onOpenLink(link.href);
      }}
    >
      {blocks.map((block, index) => {
        switch (block.type) {
          case 'heading': {
            const Tag = `h${block.level}` as const;
            return <Tag key={index}>{renderInline(block.children)}</Tag>;
          }
          case 'paragraph':
            return <p key={index}>{renderInline(block.children)}</p>;
          case 'quote':
            return <blockquote key={index}>{renderInline(block.children)}</blockquote>;
          case 'code':
            return (
              <pre key={index} data-language={block.language || undefined}>
                <code>{block.text}</code>
              </pre>
            );
          case 'rule':
            return <hr key={index} />;
          case 'list': {
            const items = block.items.map((item) => (
              <li key={item.line} data-checked={item.checked ?? undefined}>
                {item.checked !== null && (
                  <input
                    type="checkbox"
                    checked={item.checked}
                    disabled={!onToggle}
                    onChange={() => onToggle?.(item.line)}
                    aria-label="Done"
                  />
                )}
                <span>{renderInline(item.children)}</span>
              </li>
            ));
            return block.ordered ? (
              <ol key={index} start={block.start}>
                {items}
              </ol>
            ) : (
              <ul key={index} data-tasks={block.items.some((i) => i.checked !== null) || undefined}>
                {items}
              </ul>
            );
          }
        }
      })}
    </div>
  );
}
