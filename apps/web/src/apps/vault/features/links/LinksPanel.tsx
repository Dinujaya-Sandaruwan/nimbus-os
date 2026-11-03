import { ArrowRight, FilePlus2 } from 'lucide-react';
import { useMemo, type ComponentProps, type MouseEvent, type ReactNode } from 'react';

import type { VaultIndex } from '../../shared/data/VaultIndex';
import type { LinkGraph } from '../../shared/links';
import type { NoteHeading, NoteFacts } from '../../shared/markdown/facts';
import { usePreviewHover } from '../../shared/preview';
import { fileName, folderOf, noteTitle } from '../../shared/resolve';
import type { VaultNavigator } from '../../shared/types';
import { Spinner } from '../../shared/ui';
import { usePending } from '../../shared/ui/usePending';

import styles from './LinksPanel.module.css';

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
}

const TAB_NAMES: [LinksTab, string][] = [
  ['backlinks', 'Backlinks'],
  ['outgoing', 'Links'],
  ['outline', 'Outline'],
];

const newTabFrom = (event: MouseEvent) => event.metaKey || event.ctrlKey;

/** What's connected to the note in front, and how it's laid out. */
export function LinksPanel({
  tab,
  onTabChange,
  rel,
  graph,
  facts,
  index,
  nav,
  reading,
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
          <p className={styles.empty}>Open a note to see what connects to it.</p>
        ) : tab === 'backlinks' ? (
          <Backlinks rel={rel} graph={graph} index={index} nav={nav} reading={reading} />
        ) : tab === 'outgoing' ? (
          <Outgoing rel={rel} graph={graph} nav={nav} reading={reading} />
        ) : (
          <Outline rel={rel} headings={facts?.headings ?? []} nav={nav} reading={reading} />
        )}
      </div>
    </div>
  );
}

/** A row naming a note, which previews it when the pointer rests there. */
function NoteRow({ rel, ...props }: { rel: string } & ComponentProps<'button'>) {
  const hover = usePreviewHover(rel, { side: 'beside' });
  return <button type="button" className={styles.note} {...hover} {...props} />;
}

function Stillreading({ children }: { children: ReactNode }) {
  return (
    <p className={styles.reading}>
      <Spinner size={12} />
      {children}
    </p>
  );
}

function Backlinks({
  rel,
  graph,
  index,
  nav,
  reading,
}: {
  rel: string;
  graph: LinkGraph;
  index: Pick<VaultIndex, 'textOf'>;
  nav: VaultNavigator;
  reading: boolean;
}) {
  const links = graph.backlinks.get(rel);
  const grouped = useMemo(() => {
    const byNote = new Map<string, number[]>();
    for (const { from, link } of links ?? []) {
      const lines = byNote.get(from);
      if (lines) lines.push(link.line);
      else byNote.set(from, [link.line]);
    }
    return [...byNote.entries()].sort(([a], [b]) => noteTitle(a).localeCompare(noteTitle(b)));
  }, [links]);

  return (
    <>
      {reading && <Stillreading>Still reading notes, so more may appear.</Stillreading>}
      {!grouped.length && !reading && <p className={styles.empty}>No notes link here yet.</p>}
      <ul className={styles.list}>
        {grouped.map(([from, lines]) => {
          const text = index.textOf(from);
          const rows = text === null ? [] : text.split('\n');
          return (
            <li key={from}>
              <NoteRow
                rel={from}
                onClick={(event) =>
                  void nav.open(from, { newTab: newTabFrom(event), line: lines[0] })
                }
              >
                {noteTitle(from)}
                {lines.length > 1 && <span className={styles.count}>{lines.length}</span>}
              </NoteRow>
              {lines.slice(0, 3).map((line, at) => {
                const context = rows[line]?.trim();
                return context ? (
                  <button
                    type="button"
                    key={`${line}:${at}`}
                    className={styles.context}
                    onClick={(event) => void nav.open(from, { newTab: newTabFrom(event), line })}
                  >
                    {context}
                  </button>
                ) : null;
              })}
            </li>
          );
        })}
      </ul>
    </>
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
}: {
  rel: string;
  headings: NoteHeading[];
  nav: VaultNavigator;
  reading: boolean;
}) {
  if (!headings.length) {
    return reading ? (
      <Stillreading>Reading this note…</Stillreading>
    ) : (
      <p className={styles.empty}>This note has no headings.</p>
    );
  }
  const shallowest = Math.min(...headings.map((heading) => heading.level));
  return (
    <ul className={styles.list}>
      {headings.map((heading) => (
        <li key={heading.line}>
          <button
            type="button"
            className={styles.outline}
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
