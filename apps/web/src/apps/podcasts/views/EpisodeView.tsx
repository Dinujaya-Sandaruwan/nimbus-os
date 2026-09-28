import { Bookmark, BookmarkCheck, MoreHorizontal } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';
import { seek, usePlayerStore } from '@/stores/player';

import { Artwork } from '../components/Artwork';
import { episodeMenu, type EpisodeMenuOptions } from '../components/episode-menu';
import { DownloadButton, PlayPill } from '../components/EpisodeRow';
import { episodeLabel, formatDate, formatLength, formatTime } from '../components/format';
import { openLink } from '../components/links';
import { Notes } from '../components/Notes';
import { BackButton } from '../components/Page';
import {
  bestTranscript,
  chapterAt,
  cueAt,
  loadChapters,
  loadTranscript,
  type Chapter,
  type Cue,
} from '../feeds/extras';
import { readNotes } from '../feeds/notes';
import { useAsync } from '../hooks/use-feed';
import { playEpisode, usePlayback } from '../library/playback';
import { toggleSaved, useLibrary, type EpisodeRef } from '../library/store';
import type { Navigation } from '../navigation';
import styles from '../Pages.module.css';

type Tab = 'notes' | 'chapters' | 'transcript';

/** Plays the episode from `seconds`, starting it if it isn't the one playing. */
function playFrom(item: EpisodeRef, seconds: number): void {
  if (usePlayback.getState().current?.key === item.key) seek(seconds);
  else void playEpisode(item, seconds);
}

/** The playing position, or null while another episode plays. */
function usePosition(key: string): number | null {
  const current = usePlayback((s) => s.current?.key === key);
  const time = usePlayerStore((s) => s.time);
  return current ? time : null;
}

function Chapters({ item, chapters }: { item: EpisodeRef; chapters: Chapter[] }) {
  const position = usePosition(item.key);
  const current = position === null ? undefined : chapterAt(chapters, position);
  return (
    <div className={styles.chapters}>
      {chapters.map((chapter) => (
        <button
          key={`${chapter.start}:${chapter.title}`}
          type="button"
          className={styles.chapter}
          aria-current={chapter === current}
          onClick={() => playFrom(item, chapter.start)}
          onContextMenu={(event) => {
            if (!chapter.url) return;
            const url = chapter.url;
            event.preventDefault();
            openContextMenu(event, [{ label: 'Open Chapter Link', onSelect: () => openLink(url) }]);
          }}
        >
          <time>{formatTime(chapter.start)}</time>
          {chapter.image && <Artwork src={chapter.image} name={chapter.title} size={36} />}
          <span>{chapter.title}</span>
        </button>
      ))}
    </div>
  );
}

function Transcript({ item, cues }: { item: EpisodeRef; cues: Cue[] }) {
  const position = usePosition(item.key);
  const index = position === null ? -1 : cueAt(cues, position);
  const list = useRef<HTMLDivElement>(null);
  // Keeps the words being spoken in view while playing.
  useEffect(() => {
    if (index < 0) return;
    const cue = list.current?.children[index];
    cue?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [index]);
  return (
    <div className={styles.transcript} ref={list}>
      {cues.map((cue, i) => (
        <div
          key={`${cue.start}:${i}`}
          className={styles.cue}
          aria-current={i === index}
          title={`Play from ${formatTime(cue.start)}`}
          onClick={() => {
            // Selecting text to copy shouldn't jump the audio.
            if (!window.getSelection()?.toString()) playFrom(item, cue.start);
          }}
        >
          <time>{formatTime(cue.start)}</time>
          <div>
            {cue.speaker && <strong>{cue.speaker}</strong>}
            {cue.text}
          </div>
        </div>
      ))}
    </div>
  );
}

/** An episode's page: its notes, chapters and transcript. */
export function EpisodeView({
  nav,
  menu,
  item,
}: {
  nav: Navigation;
  menu: EpisodeMenuOptions;
  item: EpisodeRef;
}) {
  const { episode, show } = item;
  const saved = useLibrary((s) => s.saved.includes(item.key));
  const notes = useMemo(() => readNotes(episode.description), [episode.description]);
  const transcript = useMemo(() => bestTranscript(episode.transcripts), [episode.transcripts]);
  const chapters = useAsync(episode.chapters ?? null, (signal, url) => loadChapters(url, signal));
  const cues = useAsync(transcript?.url ?? null, (signal) =>
    transcript ? loadTranscript(transcript, signal) : Promise.resolve([]),
  );
  const tabs: { id: Tab; label: string }[] = [
    { id: 'notes', label: 'Show Notes' },
    ...(episode.chapters ? [{ id: 'chapters' as const, label: 'Chapters' }] : []),
    ...(transcript ? [{ id: 'transcript' as const, label: 'Transcript' }] : []),
  ];
  const [tab, setTab] = useState<Tab>('notes');
  const meta = [
    formatDate(episode.published),
    formatLength(episode.duration),
    episodeLabel(episode),
    episode.explicit ? 'Explicit' : '',
  ].filter(Boolean);

  let body: React.ReactNode;
  if (tab === 'chapters') {
    body = chapters.error ? (
      <p className={styles.message}>Couldn’t load the chapters: {chapters.error}</p>
    ) : chapters.value ? (
      <Chapters item={item} chapters={chapters.value} />
    ) : (
      <p className={styles.message}>Loading chapters…</p>
    );
  } else if (tab === 'transcript') {
    body = cues.error ? (
      <p className={styles.message}>Couldn’t load the transcript: {cues.error}</p>
    ) : cues.value ? (
      <Transcript item={item} cues={cues.value} />
    ) : (
      <p className={styles.message}>Loading transcript…</p>
    );
  } else {
    body = notes.length ? (
      <Notes notes={notes} onSeek={(seconds) => playFrom(item, seconds)} className={styles.about} />
    ) : (
      <p className={styles.message}>This episode has no show notes.</p>
    );
  }

  return (
    <>
      <BackButton onBack={nav.canGoBack ? nav.back : undefined} />
      <div className={styles.hero}>
        <Artwork src={episode.artwork ?? show.artwork} name={show.title} size={168} />
        <div className={styles.heroText}>
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => nav.go({ view: 'show', feedUrl: show.feedUrl })}
          >
            {show.title}
          </button>
          <h1>{episode.title}</h1>
          <span>{meta.join(' · ')}</span>
          <div className={styles.headerButtons}>
            <PlayPill item={item} />
            <DownloadButton item={item} />
            <button
              type="button"
              className={styles.iconButton}
              data-done={saved || undefined}
              title={saved ? 'Unsave' : 'Save for Later'}
              aria-label={saved ? 'Unsave' : 'Save for Later'}
              onClick={() => toggleSaved(item)}
            >
              {saved ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}
            </button>
            <button
              type="button"
              className={styles.iconButton}
              title="More"
              aria-label="More"
              onClick={(event) =>
                openContextMenu(
                  event,
                  episodeMenu(item, menu.onOpenShow ? { onOpenShow: menu.onOpenShow } : {}),
                )
              }
            >
              <MoreHorizontal size={17} />
            </button>
          </div>
        </div>
      </div>
      {tabs.length > 1 && (
        <div className={styles.tabbar} role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      {body}
    </>
  );
}
