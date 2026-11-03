import {
  AlignLeft,
  Binary,
  Calendar,
  CheckSquare,
  ChevronRight,
  CornerUpRight,
  List,
  Tags,
  type LucideIcon,
} from 'lucide-react';
import { useState, type SyntheticEvent } from 'react';

import type { Frontmatter } from '../../shared/markdown/frontmatter';
import { parseInline, safeHref, type Inline } from '../../shared/markdown/inline';

import { useReaderEnv } from './env';
import { Inlines } from './Inlines';
import own from './Properties.module.css';
import styles from './Reader.module.css';

type Property = Frontmatter['properties'][number];

const FOLDED_KEY = 'vault:properties-folded';

function readFolded(): boolean {
  try {
    return localStorage.getItem(FOLDED_KEY) === '1';
  } catch {
    return false;
  }
}

const isTagKey = (key: string) => /^tags?$/i.test(key);
const isAliasKey = (key: string) => /^alias(es)?$/i.test(key);
const isBoolean = (text: string) => /^(true|false)$/i.test(text);

/** The little picture beside a property, chosen as Obsidian does from what it holds. */
function iconFor({ key, value }: Property): LucideIcon {
  if (isTagKey(key)) return Tags;
  if (isAliasKey(key)) return CornerUpRight;
  if (Array.isArray(value)) return List;
  if (value === null) return AlignLeft;
  if (isBoolean(value)) return CheckSquare;
  if (/^\d{4}-\d{2}-\d{2}/.test(value)) return Calendar;
  if (/^-?\d+(\.\d+)?$/.test(value)) return Binary;
  return AlignLeft;
}

/** Links in a value work as they do in the text; anything else is shown as written. */
function valueNodes(text: string): Inline[] | null {
  if (text.includes('[[')) return parseInline(text);
  const href = /^https?:\/\/\S+$/i.test(text) ? safeHref(text) : null;
  return href ? [{ type: 'link', href, children: [{ type: 'text', text }] }] : null;
}

function Value({ text }: { text: string }) {
  const nodes = valueNodes(text);
  return nodes ? <Inlines nodes={nodes} /> : <>{text}</>;
}

/** The note's frontmatter, as a panel of names and values above the text. */
export function Properties({ frontmatter }: { frontmatter: Frontmatter }) {
  const env = useReaderEnv();
  const [folded, setFolded] = useState(readFolded);
  if (!frontmatter.properties.length) return null;

  // Folded once, it stays folded from note to note, since it's a matter of taste.
  const toggled = (event: SyntheticEvent<HTMLDetailsElement>) => {
    const next = !event.currentTarget.open;
    setFolded(next);
    try {
      localStorage.setItem(FOLDED_KEY, next ? '1' : '0');
    } catch {
      // Just forgotten next time.
    }
  };

  return (
    <details className={own.propertiesPanel} open={!folded} onToggle={toggled}>
      <summary className={own.propertiesTitle}>
        <ChevronRight size={13} className={own.propertiesChevron} aria-hidden />
        Properties
      </summary>
      <dl className={own.properties} aria-label="Properties">
        {frontmatter.properties.map((property, index) => {
          const { key, value } = property;
          const items = value === null ? [] : typeof value === 'string' ? [value] : value;
          const Icon = iconFor(property);
          return (
            <div key={`${key}:${index}`} className={own.property}>
              <dt title={key}>
                <Icon size={13} aria-hidden />
                <span>{key}</span>
              </dt>
              <dd>
                {items.length === 0 && <span className={own.propertyEmpty}>Empty</span>}
                {items.map((item, at) =>
                  isTagKey(key) ? (
                    <button
                      key={at}
                      type="button"
                      className={styles.tag}
                      onClick={() => env.nav.search(`tag:${item.replace(/^#/, '')}`)}
                    >
                      #{item.replace(/^#/, '')}
                    </button>
                  ) : isBoolean(item) && items.length === 1 ? (
                    <input
                      key={at}
                      type="checkbox"
                      className={styles.checkbox}
                      checked={item.toLowerCase() === 'true'}
                      aria-label={key}
                      disabled
                      readOnly
                    />
                  ) : (
                    <span key={at} className={items.length > 1 ? own.chip : undefined}>
                      <Value text={item} />
                    </span>
                  ),
                )}
              </dd>
            </div>
          );
        })}
      </dl>
    </details>
  );
}
