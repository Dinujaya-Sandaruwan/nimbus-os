import { ChevronRight, Link2 } from 'lucide-react';
import { useMemo, useState, type MouseEvent } from 'react';

import type { VaultIndex } from '../../shared/data/VaultIndex';
import type { LinkGraph } from '../../shared/links';
import type { NoteFacts } from '../../shared/markdown/facts';
import { noteTitle } from '../../shared/resolve';
import type { VaultNavigator } from '../../shared/types';
import { Spinner } from '../../shared/ui';
import { usePending } from '../../shared/ui/usePending';

import { excerpt, findMentions, linkSpans, type Mention, type Span } from './context';
import type { MentionPlace } from './linkMention';
import styles from './LinksPanel.module.css';
import { NoteRow, Stillreading } from './rows';

const newTabFrom = (event: MouseEvent) => event.metaKey || event.ctrlKey;

/** A busy note can link here dozens of times: the count says so, and these are enough to judge by. */
const SNIPPETS_PER_NOTE = 5;

function Snippet({ row, spans }: { row: string; spans: readonly Span[] }) {
  const { text, spans: shown } = excerpt(row, spans);
  const pieces: React.ReactNode[] = [];
  let done = 0;
  for (const { from, to } of shown) {
    if (from > done) pieces.push(text.slice(done, from));
    pieces.push(
      <mark key={from} className={styles.hit}>
        {text.slice(from, to)}
      </mark>,
    );
    done = to;
  }
  pieces.push(text.slice(done));
  return <>{pieces}</>;
}

interface BacklinksProps {
  rel: string;
  graph: LinkGraph;
  facts: NoteFacts | undefined;
  notes: readonly string[];
  index: Pick<VaultIndex, 'textOf'>;
  nav: VaultNavigator;
  reading: boolean;
  onLinkMention: (place: MentionPlace) => Promise<void>;
}

/** The notes that link here, then those that only say its name. */
export function Backlinks(props: BacklinksProps) {
  const { rel, graph, index, nav, reading } = props;
  const [linkedOpen, setLinkedOpen] = useState(true);
  const [unlinkedOpen, setUnlinkedOpen] = useState(false);
  const links = graph.backlinks.get(rel);

  const grouped = useMemo(() => {
    const byNote = new Map<string, { lines: Set<number>; targets: Set<string>; count: number }>();
    for (const { from, link } of links ?? []) {
      const note = byNote.get(from) ?? { lines: new Set(), targets: new Set(), count: 0 };
      note.lines.add(link.line);
      note.targets.add(link.target);
      note.count++;
      byNote.set(from, note);
    }
    return [...byNote.entries()].sort(([a], [b]) => noteTitle(a).localeCompare(noteTitle(b)));
  }, [links]);

  return (
    <>
      {reading && <Stillreading>Still reading notes, so more may appear.</Stillreading>}
      <Section
        title="Linked mentions"
        count={grouped.length}
        open={linkedOpen}
        onToggle={() => setLinkedOpen(!linkedOpen)}
      >
        {!grouped.length && !reading && <p className={styles.empty}>No notes link here yet.</p>}
        <ul className={styles.list}>
          {grouped.map(([from, { lines, targets, count }]) => {
            const text = index.textOf(from);
            const rows = text === null ? [] : text.split('\n');
            const places = [...lines];
            return (
              <li key={from}>
                <NoteRow
                  rel={from}
                  onClick={(event) =>
                    void nav.open(from, { newTab: newTabFrom(event), line: places[0] })
                  }
                >
                  {noteTitle(from)}
                  {count > 1 && <span className={styles.count}>{count}</span>}
                </NoteRow>
                {places.slice(0, SNIPPETS_PER_NOTE).map((line) => {
                  const row = rows[line];
                  return row?.trim() ? (
                    <button
                      type="button"
                      key={line}
                      className={styles.context}
                      onClick={(event) => void nav.open(from, { newTab: newTabFrom(event), line })}
                    >
                      <Snippet row={row} spans={linkSpans(row, targets)} />
                    </button>
                  ) : null;
                })}
              </li>
            );
          })}
        </ul>
      </Section>
      <Section
        title="Unlinked mentions"
        open={unlinkedOpen}
        onToggle={() => setUnlinkedOpen(!unlinkedOpen)}
      >
        {unlinkedOpen && <UnlinkedMentions {...props} />}
      </Section>
    </>
  );
}

function Section({
  title,
  count,
  open,
  onToggle,
  children,
}: {
  title: string;
  count?: number;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  return (
    <section>
      <button type="button" className={styles.section} aria-expanded={open} onClick={onToggle}>
        <ChevronRight size={12} className={open ? styles.chevronOpen : styles.chevron} />
        {title}
        {count !== undefined && count > 0 && <span className={styles.count}>{count}</span>}
      </button>
      {open && children}
    </section>
  );
}

/** Only worked out once opened, as it means looking through every note in the vault. */
function UnlinkedMentions({
  rel,
  graph,
  facts,
  notes,
  index,
  nav,
  reading,
  onLinkMention,
}: BacklinksProps) {
  const aliases = facts?.aliases;
  const grouped = useMemo(() => {
    const names = [noteTitle(rel), ...(aliases ?? [])];
    const found: [string, Mention[]][] = [];
    for (const from of notes) {
      if (from === rel) continue;
      const text = index.textOf(from);
      const mentions = text === null ? [] : findMentions(text, names);
      if (mentions.length) found.push([from, mentions]);
    }
    return found.sort(([a], [b]) => noteTitle(a).localeCompare(noteTitle(b)));
    // The graph is rebuilt whenever a note changes, which is when this could differ.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rel, aliases, notes, index, graph]);

  if (!grouped.length) {
    return reading ? null : (
      <p className={styles.empty}>No other notes mention this one by name.</p>
    );
  }
  return (
    <ul className={styles.list}>
      {grouped.map(([from, mentions]) => (
        <li key={from}>
          <NoteRow
            rel={from}
            onClick={(event) =>
              void nav.open(from, { newTab: newTabFrom(event), line: mentions[0]?.line })
            }
          >
            {noteTitle(from)}
            {mentions.length > 1 && <span className={styles.count}>{mentions.length}</span>}
          </NoteRow>
          {mentions.slice(0, SNIPPETS_PER_NOTE).map((mention) => (
            <MentionRow
              key={`${mention.line}:${mention.from}`}
              from={from}
              mention={mention}
              nav={nav}
              onLink={onLinkMention}
            />
          ))}
        </li>
      ))}
    </ul>
  );
}

function MentionRow({
  from,
  mention,
  nav,
  onLink,
}: {
  from: string;
  mention: Mention;
  nav: VaultNavigator;
  onLink: (place: MentionPlace) => Promise<void>;
}) {
  const { pending, run } = usePending();
  const { line, row, from: start, to: end } = mention;
  return (
    <div className={styles.mention}>
      <button
        type="button"
        className={styles.context}
        onClick={(event) => void nav.open(from, { newTab: newTabFrom(event), line })}
      >
        <Snippet row={row} spans={[{ from: start, to: end }]} />
      </button>
      <button
        type="button"
        className={styles.linkIt}
        aria-busy={pending}
        title="Turn this into a link"
        onClick={() =>
          run(() => onLink({ from, line, start, end, written: row.slice(start, end) }))
        }
      >
        {pending ? <Spinner size={11} /> : <Link2 size={11} />}
        Link
      </button>
    </div>
  );
}
