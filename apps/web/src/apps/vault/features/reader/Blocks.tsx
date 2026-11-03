import {
  AlertTriangle,
  Bug,
  Check,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Copy,
  FileText,
  Flame,
  HelpCircle,
  Info,
  List,
  Pencil,
  Quote,
  Sparkles,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { memo, useState, type ReactNode } from 'react';

import { headingKey, type Block, type ListItem } from '../../shared/markdown/blocks';
import { plainText, type Inline } from '../../shared/markdown/inline';

import { useReaderEnv } from './env';
import { Inlines } from './Inlines';
import styles from './Reader.module.css';

const hasEmbed = (nodes: Inline[]) => nodes.some((node) => node.type === 'embed');

/** Blocks with stable input skip drawing again, which matters in a long note. */
export const BlockList = memo(function BlockList({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((block, index) => (
        <BlockView key={`${block.type}:${block.line}:${index}`} block={block} />
      ))}
    </>
  );
});

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case 'heading': {
      const Tag = `h${block.level}` as const;
      return (
        <Tag
          data-line={block.line}
          data-heading={headingKey(plainText(block.children))}
          className={styles[`h${block.level}`]}
        >
          <Inlines nodes={block.children} />
        </Tag>
      );
    }
    case 'paragraph':
      // A note embedded in the text holds blocks of its own, which a <p> can't.
      return hasEmbed(block.children) ? (
        <div data-line={block.line} className={styles.paragraph}>
          <Inlines nodes={block.children} />
        </div>
      ) : (
        <p data-line={block.line} className={styles.paragraph}>
          <Inlines nodes={block.children} />
        </p>
      );
    case 'list': {
      const Tag = block.ordered ? 'ol' : 'ul';
      const contains = block.items.some((item) => item.checked !== null);
      return (
        <Tag
          data-line={block.line}
          className={`${styles.list} ${contains ? styles.taskList : ''}`}
          start={block.ordered && block.start !== 1 ? block.start : undefined}
        >
          {block.items.map((item) => (
            <ItemView key={item.line} item={item} />
          ))}
        </Tag>
      );
    }
    case 'quote':
      return (
        <blockquote data-line={block.line} className={styles.quote}>
          <BlockList blocks={block.blocks} />
        </blockquote>
      );
    case 'callout':
      return <CalloutView block={block} />;
    case 'code':
      return <CodeBlock language={block.language} text={block.text} line={block.line} />;
    case 'math':
      return (
        <pre data-line={block.line} className={styles.mathBlock}>
          <code>{block.text}</code>
        </pre>
      );
    case 'table':
      return (
        <div data-line={block.line} className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                {block.head.map((cell, column) => (
                  <th key={column} style={{ textAlign: block.align[column] ?? undefined }}>
                    <Inlines nodes={cell} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, column) => (
                    <td key={column} style={{ textAlign: block.align[column] ?? undefined }}>
                      <Inlines nodes={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case 'rule':
      return <hr data-line={block.line} className={styles.rule} />;
  }
}

function ItemView({ item }: { item: ListItem }) {
  const env = useReaderEnv();
  if (item.checked === null) {
    return (
      <li data-line={item.line} className={styles.item}>
        <BlockList blocks={item.blocks} />
      </li>
    );
  }
  const special = item.mark !== ' ' && item.mark?.toLowerCase() !== 'x';
  return (
    <li
      data-line={item.line}
      data-task={item.mark ?? undefined}
      className={`${styles.task} ${item.checked && !special ? styles.taskDone : ''}`}
    >
      <input
        type="checkbox"
        className={styles.checkbox}
        checked={item.checked}
        disabled={!env.onToggleTask}
        aria-label={item.checked ? 'Mark as not done' : 'Mark as done'}
        onChange={() => env.onToggleTask?.(item.line)}
      />
      <div className={styles.taskBody}>
        <BlockList blocks={item.blocks} />
      </div>
    </li>
  );
}

interface CalloutStyle {
  icon: LucideIcon;
  tone: string;
  title: string;
}

const CALLOUT_GROUPS: [string[], CalloutStyle][] = [
  [['note'], { icon: Pencil, tone: 'blue', title: 'Note' }],
  [['abstract', 'summary', 'tldr'], { icon: ClipboardList, tone: 'teal', title: 'Summary' }],
  [['info'], { icon: Info, tone: 'blue', title: 'Info' }],
  [['todo'], { icon: CheckCircle2, tone: 'blue', title: 'Todo' }],
  [['tip', 'hint', 'important'], { icon: Flame, tone: 'teal', title: 'Tip' }],
  [['success', 'check', 'done'], { icon: Check, tone: 'green', title: 'Success' }],
  [['question', 'help', 'faq'], { icon: HelpCircle, tone: 'yellow', title: 'Question' }],
  [['warning', 'caution', 'attention'], { icon: AlertTriangle, tone: 'orange', title: 'Warning' }],
  [['failure', 'fail', 'missing'], { icon: XCircle, tone: 'red', title: 'Failure' }],
  [['danger', 'error'], { icon: Flame, tone: 'red', title: 'Danger' }],
  [['bug'], { icon: Bug, tone: 'red', title: 'Bug' }],
  [['example'], { icon: List, tone: 'purple', title: 'Example' }],
  [['quote', 'cite'], { icon: Quote, tone: 'grey', title: 'Quote' }],
];

const CALLOUTS = new Map(
  CALLOUT_GROUPS.flatMap(([names, style]) => names.map((name) => [name, style] as const)),
);

function CalloutView({ block }: { block: Block & { type: 'callout' } }) {
  const style = CALLOUTS.get(block.kind) ?? {
    icon: block.kind === 'custom' ? Sparkles : FileText,
    tone: 'blue',
    title: block.kind.charAt(0).toUpperCase() + block.kind.slice(1),
  };
  const Icon = style.icon;
  const title: ReactNode = block.title ? <Inlines nodes={block.title} /> : style.title;
  const className = `${styles.callout} ${styles[`tone-${style.tone}`] ?? ''}`;
  if (block.fold) {
    return (
      <details data-line={block.line} className={className} open={block.fold === '+'}>
        <summary className={styles.calloutTitle}>
          <Icon size={15} />
          <span className={styles.calloutLabel}>{title}</span>
          <ChevronRight size={14} className={styles.calloutChevron} />
        </summary>
        <div className={styles.calloutBody}>
          <BlockList blocks={block.blocks} />
        </div>
      </details>
    );
  }
  return (
    <div data-line={block.line} className={className}>
      <div className={styles.calloutTitle}>
        <Icon size={15} />
        <span className={styles.calloutLabel}>{title}</span>
      </div>
      {block.blocks.length > 0 && (
        <div className={styles.calloutBody}>
          <BlockList blocks={block.blocks} />
        </div>
      )}
    </div>
  );
}

function CodeBlock({ language, text, line }: { language: string; text: string; line: number }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    });
  };
  return (
    <div data-line={line} className={styles.code}>
      <div className={styles.codeBar}>
        <span>{language}</span>
        <button type="button" className={styles.copy} onClick={copy} aria-label="Copy code">
          {copied ? <Check size={13} /> : <Copy size={13} />}
        </button>
      </div>
      <pre>
        <code>{text}</code>
      </pre>
    </div>
  );
}
