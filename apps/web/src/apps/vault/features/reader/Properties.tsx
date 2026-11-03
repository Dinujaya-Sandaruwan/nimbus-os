import type { Frontmatter } from '../../shared/markdown/frontmatter';
import { parseInline } from '../../shared/markdown/inline';

import { useReaderEnv } from './env';
import { Inlines } from './Inlines';
import styles from './Reader.module.css';

const isTagKey = (key: string) => /^tags?$/i.test(key);

/** The note's frontmatter, as a panel of names and values above the text. */
export function Properties({ frontmatter }: { frontmatter: Frontmatter }) {
  const env = useReaderEnv();
  if (!frontmatter.properties.length) return null;
  return (
    <dl className={styles.properties} aria-label="Properties">
      {frontmatter.properties.map(({ key, value }, index) => {
        const items = value === null ? [] : typeof value === 'string' ? [value] : value;
        return (
          <div key={`${key}:${index}`} className={styles.property}>
            <dt>{key}</dt>
            <dd>
              {items.length === 0 && <span className={styles.propertyEmpty}>Empty</span>}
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
                ) : (
                  <span key={at} className={items.length > 1 ? styles.chip : undefined}>
                    {item.includes('[[') ? <Inlines nodes={parseInline(item)} /> : item}
                  </span>
                ),
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
