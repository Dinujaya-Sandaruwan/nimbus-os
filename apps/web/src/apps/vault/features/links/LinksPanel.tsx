import { ArrowRight, FilePlus2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useSyncExternalStore, type MouseEvent } from 'react';

import type { VaultIndex } from '../../shared/data/VaultIndex';
import type { LinkGraph } from '../../shared/links';
import type { NoteHeading, NoteFacts } from '../../shared/markdown/facts';
import { fileName, folderOf, noteTitle } from '../../shared/resolve';
import type { TopLine } from '../../shared/topLine';
import type { VaultNavigator } from '../../shared/types';
import { Spinner } from '../../shared/ui';
import { usePending } from '../../shared/ui/usePending';

import { Backlinks } from './Backlinks';
import type { MentionPlace } from './linkMention';
import styles from './LinksPanel.module.css';
import { NoteRow, Stillreading } from './rows';

const EMPTY: readonly NoteHeading[] = [];

const newTabFrom = (event: MouseEvent) => event.metaKey || event.ctrlKey;

export type LinksTab = 'backlinks' | 'outgoing' | 'outline';

interface LinksPanelProps {
  tab: LinksTab;
  onTabChange: (tab: LinksTab) => void;
  rel: string | null;
  graph: LinkGraph;
  facts: NoteFacts | undefined;
  index: Pick<VaultIndex, 'textOf'>;
  nav: VaultNavigator;
  /** Still reading notes: anything not found so far may be found yet. */
  reading: boolean;
  notes: readonly string[];
  /** Where the note's being read, for the outline to follow. */
  topLine: TopLine;
  onLinkMention: (place: MentionPlace) => Promise<void>;
  /** The graph's in front rather than a note, so there's nothing to list for now. */
  showingGraph?: boolean;
}

const TAB_NAMES: [LinksTab, string][] = [
  ['backlinks', 'Backlinks'],
  ['outgoing', 'Links'],
  ['outline', 'Outline'],
];

/** What's connected to the note in front, and how it's laid out. */
export function LinksPanel({
  tab,
  onTabChange,
  rel,
  showingGraph = false,
  graph,
  facts,
  index,
  nav,
  reading,
  notes,
  topLine,
  onLinkMention,
}: LinksPanelProps) {
  return (
    <div className={styles.panel}>
      <div className={styles.tabs} role="tablist" aria-label="About this note">
        {TAB_NAMES.map(([id, name]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`${styles.tab} ${tab === id ? styles.current : ''}`}
            onClick={() => onTabChange(id)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className={styles.body}>
        {rel === null ? (
          <p className={styles.empty}>
            {showingGraph
              ? 'Showing the graph. Open a note to see what connects to it.'
              : 'Open a note to see what connects to it.'}
          </p>
        ) : tab === 'backlinks' ? (
          <Backlinks
            rel={rel}
            graph={graph}
            facts={facts}
            notes={notes}
            index={index}
            nav={nav}
            reading={reading}
            onLinkMention={onLinkMention}
          />
        ) : tab === 'outgoing' ? (
          <Outgoing rel={rel} graph={graph} nav={nav} reading={reading} />
        ) : (
          <Outline
            rel={rel}
            headings={facts?.headings ?? EMPTY}
            nav={nav}
            reading={reading}
            topLine={topLine}
          />
        )}
      </div>
    </div>
  );
}

function Outgoing({
  rel,
  graph,
  nav,
  reading,
}: {
  rel: string;
  graph: LinkGraph;
  nav: VaultNavigator;
  reading: boolean;
}) {
  const links = graph.outgoing.get(rel);
  const { found, missing } = useMemo(() => {
    const seen = new Set<string>();
    const resolved: string[] = [];
    const unresolved: string[] = [];
    for (const { link, to } of links ?? []) {
      const key = to ?? `?${link.target.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (to) resolved.push(to);
      else if (link.target) unresolved.push(link.target);
    }
    return { found: resolved, missing: unresolved };
  }, [links]);

  return (
    <>
      {reading && !found.length && !missing.length && (
        <Stillreading>Reading this note’s links…</Stillreading>
      )}
      {!found.length && !missing.length && !reading && (
        <p className={styles.empty}>This note doesn’t link anywhere yet.</p>
      )}
      <ul className={styles.list}>
        {found.map((to) => (
          <li key={to}>
            <NoteRow rel={to} onClick={(event) => void nav.open(to, { newTab: newTabFrom(event) })}>
              <ArrowRight size={12} className={styles.icon} />
              {to.endsWith('.md') ? noteTitle(to) : fileName(to)}
              {folderOf(to) && <span className={styles.folder}>{folderOf(to)}</span>}
            </NoteRow>
          </li>
        ))}
      </ul>
      {missing.length > 0 && (
        <>
          <h3 className={styles.heading}>Not created yet</h3>
          <ul className={styles.list}>
            {missing.map((target) => (
              <li key={target}>
                <MissingLink target={target} rel={rel} nav={nav} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function MissingLink({ target, rel, nav }: { target: string; rel: string; nav: VaultNavigator }) {
  const { pending, run } = usePending();
  return (
    <button
      type="button"
      className={`${styles.note} ${styles.missing}`}
      aria-busy={pending}
      title={`Create “${target}”`}
      onClick={() => run(() => nav.follow(target, rel))}
    >
      {pending ? <Spinner size={12} /> : <FilePlus2 size={12} className={styles.icon} />}
      {target}
    </button>
  );
}

function Outline({
  rel,
  headings,
  nav,
  reading,
  topLine,
}: {
  rel: string;
  headings: readonly NoteHeading[];
  nav: VaultNavigator;
  reading: boolean;
  topLine: TopLine;
}) {
  // Only the heading it comes to, so a scroll within a section renders nothing.
  const here = useSyncExternalStore(topLine.subscribe, () =>
    headings.reduce((found, { line }) => (line <= topLine.line ? line : found), -1),
  );
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [here]);

  if (!headings.length) {
    return reading ? (
      <Stillreading>Reading this note…</Stillreading>
    ) : (
      <p className={styles.empty}>This note has no headings.</p>
    );
  }
  const shallowest = Math.min(...headings.map((heading) => heading.level));
  return (
    <ul ref={list} className={styles.list}>
      {headings.map((heading) => (
        <li key={heading.line}>
          <button
            type="button"
            className={`${styles.outline} ${heading.line === here ? styles.here : ''}`}
            aria-current={heading.line === here ? 'location' : undefined}
            style={{ paddingLeft: 8 + (heading.level - shallowest) * 12 }}
            onClick={() => void nav.open(rel, { line: heading.line })}
          >
            {heading.text}
          </button>
        </li>
      ))}
    </ul>
  );
}
