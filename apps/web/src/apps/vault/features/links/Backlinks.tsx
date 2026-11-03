import { useMemo, type MouseEvent } from 'react';

import type { VaultIndex } from '../../shared/data/VaultIndex';
import type { LinkGraph } from '../../shared/links';
import { noteTitle } from '../../shared/resolve';
import type { VaultNavigator } from '../../shared/types';

import styles from './LinksPanel.module.css';
import { NoteRow, Stillreading } from './rows';

const newTabFrom = (event: MouseEvent) => event.metaKey || event.ctrlKey;

export function Backlinks({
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
