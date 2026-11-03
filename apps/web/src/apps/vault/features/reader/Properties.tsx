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

import type { Frontmatter, PropertyValue } from '../../shared/markdown/frontmatter';
import { parseInline, safeHref, type Inline } from '../../shared/markdown/inline';

import { useReaderEnv } from './env';
import { Inlines } from './Inlines';
import { ListField, ValueField } from './PropertyFields';
import { isAliasKey, isTagKey, itemsOf, kindOf } from './propertyKind';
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

/** What's in a property, to look at and, given `onChange`, to change. */
function PropertyBody({
  property,
  onChange,
}: {
  property: Property;
  onChange: ((value: PropertyValue) => void) | undefined;
}) {
  const env = useReaderEnv();
  const { key, value } = property;
  const items = itemsOf(property);
  const kind = kindOf(property);

  const item = (text: string) =>
    isTagKey(key) ? (
      <button
        type="button"
        className={styles.tag}
        onClick={() => env.nav.search(`tag:${text.replace(/^#/, '')}`)}
      >
        #{text.replace(/^#/, '')}
      </button>
    ) : (
      <Value text={text} />
    );

  if (kind === 'checkbox') {
    return (
      <input
        type="checkbox"
        className={styles.checkbox}
        checked={typeof value === 'string' && value.toLowerCase() === 'true'}
        aria-label={key}
        disabled={!onChange}
        onChange={(event) => onChange?.(event.currentTarget.checked ? 'true' : 'false')}
      />
    );
  }
  if (kind === 'list' && onChange) {
    return (
      <ListField
        label={key}
        propertyKey={key}
        items={items}
        onCommit={onChange}
        renderItem={item}
      />
    );
  }
  if (kind === 'text' || kind === 'number' || kind === 'date') {
    if (onChange) {
      return (
        <ValueField
          label={key}
          kind={kind}
          value={typeof value === 'string' ? value : ''}
          onCommit={(text) => onChange(text || null)}
        >
          {items.length ? (
            <Value text={items[0] ?? ''} />
          ) : (
            <span className={own.propertyEmpty}>Empty</span>
          )}
        </ValueField>
      );
    }
  }
  return (
    <>
      {items.length === 0 && <span className={own.propertyEmpty}>Empty</span>}
      {items.map((text, at) =>
        isTagKey(key) ? (
          <span key={at}>{item(text)}</span>
        ) : (
          <span key={at} className={items.length > 1 ? own.chip : undefined}>
            {item(text)}
          </span>
        ),
      )}
    </>
  );
}

/**
 * The note's frontmatter, as a panel of names and values above the text. Given `onChange`,
 * its values can be changed; maps and blocks of text are only ever shown.
 */
export function Properties({
  frontmatter,
  onChange,
}: {
  frontmatter: Frontmatter;
  onChange?: (index: number, value: PropertyValue) => void;
}) {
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
          const { key } = property;
          const Icon = iconFor(property);
          return (
            <div key={`${key}:${index}`} className={own.property}>
              <dt title={key}>
                <Icon size={13} aria-hidden />
                <span>{key}</span>
              </dt>
              <dd>
                <PropertyBody
                  property={property}
                  onChange={onChange && ((value) => onChange(index, value))}
                />
              </dd>
            </div>
          );
        })}
      </dl>
    </details>
  );
}
