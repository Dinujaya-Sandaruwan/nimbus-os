import { Clock, Globe, Star, Trash2, TriangleAlert, X } from 'lucide-react';
import { useState } from 'react';

import { hostOf } from '@/lib/address';
import { topSites, useBrowsingStore, type Visit } from '@/stores/browsing';

import styles from './Web.module.css';

/** A site's icon, or its first letter when it has none. */
export function Favicon({
  url,
  icon,
  size = 16,
}: {
  url: string;
  icon?: string | null;
  size?: number;
}) {
  const host = hostOf(url);
  const source = icon ?? (/^https?:/.test(url) ? `${new URL(url).origin}/favicon.ico` : null);
  const [failed, setFailed] = useState<string | null>(null);
  if (!source || failed === source) {
    return (
      <span className={styles.letter} style={{ width: size, height: size, fontSize: size * 0.6 }}>
        {/^https?:/.test(url) ? (host[0] ?? '?').toUpperCase() : <Globe size={size * 0.7} />}
      </span>
    );
  }
  return (
    <img
      className={styles.favicon}
      src={source}
      alt=""
      width={size}
      height={size}
      referrerPolicy="no-referrer"
      draggable={false}
      onError={() => setFailed(source)}
    />
  );
}

function Tile({
  url,
  title,
  onOpen,
}: {
  url: string;
  title: string;
  onOpen: (url: string) => void;
}) {
  return (
    <button type="button" className={styles.tile} title={url} onClick={() => onOpen(url)}>
      <span className={styles.tileIcon}>
        <Favicon url={url} size={28} />
      </span>
      <span className={styles.tileTitle}>{title}</span>
    </button>
  );
}

export function StartPage({ direct, onOpen }: { direct: boolean; onOpen: (url: string) => void }) {
  const bookmarks = useBrowsingStore((s) => s.bookmarks);
  const history = useBrowsingStore((s) => s.history);
  const frequent = topSites(history, 8);
  return (
    <div className={styles.page}>
      <div className={styles.pageInner}>
        {direct && (
          <p className={styles.notice}>
            <TriangleAlert size={14} /> The network relay isn’t available, so pages open directly.
            Many sites don’t allow that and will stay blank.
          </p>
        )}
        <h2>
          <Star size={16} /> Favorites
        </h2>
        {bookmarks.length ? (
          <div className={styles.tiles}>
            {bookmarks.map((b) => (
              <Tile key={b.url} url={b.url} title={b.title} onOpen={onOpen} />
            ))}
          </div>
        ) : (
          <p className={styles.muted}>Pages you bookmark with the star appear here.</p>
        )}
        {frequent.length > 0 && (
          <>
            <h2>
              <Clock size={16} /> Frequently Visited
            </h2>
            <div className={styles.tiles}>
              {frequent.map((v) => (
                <Tile key={v.url} url={v.url} title={v.title || hostOf(v.url)} onOpen={onOpen} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function dayLabel(time: number, now: Date): string {
  const day = new Date(time);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (time >= start) return 'Today';
  if (time >= start - 86_400_000) return 'Yesterday';
  return day.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
}

export function HistoryPage({ onOpen }: { onOpen: (url: string) => void }) {
  const history = useBrowsingStore((s) => s.history);
  const removeVisit = useBrowsingStore((s) => s.removeVisit);
  const clearHistory = useBrowsingStore((s) => s.clearHistory);
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const shown = needle
    ? history.filter((v) => `${v.title} ${v.url}`.toLowerCase().includes(needle))
    : history;
  const now = new Date();
  const groups: { label: string; visits: Visit[] }[] = [];
  for (const visit of shown) {
    const label = dayLabel(visit.time, now);
    const group = groups.at(-1);
    if (group?.label === label) group.visits.push(visit);
    else groups.push({ label, visits: [visit] });
  }

  return (
    <div className={styles.page}>
      <div className={styles.pageInner}>
        <div className={styles.historyHeader}>
          <h1>History</h1>
          <input
            type="search"
            placeholder="Search history"
            aria-label="Search history"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button type="button" onClick={clearHistory} disabled={!history.length}>
            <Trash2 size={13} /> Clear History
          </button>
        </div>
        {groups.length === 0 && (
          <p className={styles.muted}>
            {history.length ? 'No matching pages.' : 'Pages you visit appear here.'}
          </p>
        )}
        {groups.map((group) => (
          <section key={group.label}>
            <h2>{group.label}</h2>
            <ul className={styles.historyList}>
              {group.visits.map((visit) => (
                <li key={visit.url}>
                  <time>
                    {new Date(visit.time).toLocaleTimeString(undefined, {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </time>
                  <Favicon url={visit.url} />
                  <button
                    type="button"
                    className={styles.historyLink}
                    onClick={() => onOpen(visit.url)}
                  >
                    <span>{visit.title || hostOf(visit.url)}</span>
                    <small>{hostOf(visit.url)}</small>
                  </button>
                  <button
                    type="button"
                    className={styles.historyRemove}
                    aria-label={`Remove ${visit.title || visit.url} from history`}
                    onClick={() => removeVisit(visit.url)}
                  >
                    <X size={13} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

export function ErrorView({
  title,
  message,
  url,
  onRetry,
}: {
  title: string;
  message: string;
  url: string;
  onRetry: () => void;
}) {
  return (
    <div className={styles.errorView}>
      <TriangleAlert size={40} strokeWidth={1.5} />
      <h2>{title}</h2>
      <p>{message}</p>
      <div className={styles.errorButtons}>
        <button type="button" data-primary onClick={onRetry}>
          Try Again
        </button>
        {/^https?:/.test(url) && (
          <button type="button" onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}>
            Open in a Browser Tab
          </button>
        )}
      </div>
    </div>
  );
}
