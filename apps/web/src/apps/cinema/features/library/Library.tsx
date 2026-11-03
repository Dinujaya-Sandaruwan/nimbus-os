import { Check, Clapperboard, FolderOpen, Play, Search, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useWindow } from '@/shell/window/WindowContext';
import { showOpenDialog } from '@/stores/file-dialogs';
import { fs, useDirectory, type FileEntry } from '@/system/fs';
import { typeOfEntry } from '@/system/fs/types';

import {
  backdropPath,
  filmOfFile,
  filmOfPath,
  posterPath,
  readMeta,
  type FilmMeta,
  type FilmSource,
} from '../../shared/film';
import { usePrefs, type LibrarySort } from '../../shared/prefs';
import { clock, runtime, worthResuming } from '../../shared/time';
import { usePicture } from '../../shared/usePicture';

import styles from './Library.module.css';
import { matchesSearch, sortFilms } from './sorting';

interface Facts {
  meta: FilmMeta | null;
  languages: string[];
}

const SORTS: { id: LibrarySort; label: string }[] = [
  { id: 'name', label: 'Name' },
  { id: 'recent', label: 'Recent' },
  { id: 'length', label: 'Length' },
];

const LANGUAGE_BADGES: Record<string, string> = { en: 'English', si: 'සිංහල' };

function yearOf(title: string): string | null {
  return /\((\d{4})\)\s*$/.exec(title)?.[1] ?? null;
}

function nameOf(title: string): string {
  return title.replace(/\s*\(\d{4}\)\s*$/, '');
}

function sizeBadge(meta: FilmMeta | null): string | null {
  if (!meta) return null;
  if (meta.width >= 3200) return '4K';
  if (meta.width >= 1800) return '1080p';
  if (meta.width >= 1200) return '720p';
  return 'SD';
}

function useFacts(
  films: FileEntry[],
  languagesOf: (path: string) => Promise<string[]>,
): Map<string, Facts> {
  const [facts, setFacts] = useState(new Map<string, Facts>());
  useEffect(() => {
    const run = { cancelled: false };
    void (async () => {
      for (const film of films) {
        const [meta, languages] = await Promise.all([
          readMeta(film.path),
          languagesOf(film.path).catch(() => []),
        ]);
        if (run.cancelled) return;
        setFacts((known) => new Map(known).set(film.path, { meta, languages }));
      }
    })();
    return () => {
      run.cancelled = true;
    };
  }, [films, languagesOf]);
  return facts;
}

interface CardProps {
  entry: FileEntry;
  facts: Facts | undefined;
  onPlay: () => void;
}

function Card({ entry, facts, onPlay }: CardProps) {
  const film = useMemo(() => filmOfPath(entry.path), [entry.path]);
  const poster = usePicture(posterPath(entry.path));
  const watched = usePrefs((state) => state.watched[entry.path] !== undefined);
  const place = usePrefs((state) => state.places[entry.path]);
  const meta = facts?.meta ?? null;
  const title = meta?.title ?? film.title;
  const year = yearOf(title);
  const progress =
    place && worthResuming(place.time, place.duration) ? (place.time / place.duration) * 100 : null;

  return (
    <button type="button" className={styles.card} onClick={onPlay}>
      <span className={styles.poster}>
        {poster ? (
          <img src={poster} alt="" draggable={false} />
        ) : (
          <span className={styles.blank}>
            <Clapperboard size={34} />
          </span>
        )}
        <span className={styles.playOver}>
          <Play size={26} fill="currentColor" />
        </span>
        {watched && (
          <span className={styles.watched} role="img" aria-label="Watched" title="Watched">
            <Check size={13} strokeWidth={3} />
          </span>
        )}
        {progress !== null && (
          <span className={styles.progress}>
            <i style={{ width: `${progress}%` }} />
          </span>
        )}
      </span>
      <span className={styles.cardText}>
        <strong title={title}>{nameOf(title)}</strong>
        <span className={styles.facts}>
          {[year, meta && runtime(meta.duration)].filter(Boolean).join(' · ')}
        </span>
        <span className={styles.badges}>
          {sizeBadge(meta) && <em>{sizeBadge(meta)}</em>}
          {facts?.languages.map(
            (language) =>
              LANGUAGE_BADGES[language] && (
                <em key={language} lang={language}>
                  {LANGUAGE_BADGES[language]}
                </em>
              ),
          )}
        </span>
      </span>
    </button>
  );
}

interface HeroProps {
  entry: FileEntry;
  facts: Facts | undefined;
  onPlay: () => void;
}

/** The film to carry on with, or else the first one, large. */
function Hero({ entry, facts, onPlay }: HeroProps) {
  const backdrop = usePicture(backdropPath(entry.path));
  const place = usePrefs((state) => state.places[entry.path]);
  const meta = facts?.meta ?? null;
  const title = meta?.title ?? filmOfPath(entry.path).title;
  const year = yearOf(title);
  const carryingOn = place ? worthResuming(place.time, place.duration) : false;

  return (
    <section className={styles.hero}>
      {backdrop && <img src={backdrop} alt="" draggable={false} />}
      <div className={styles.heroText}>
        {carryingOn && <span className={styles.kicker}>Continue watching</span>}
        <h1>{nameOf(title)}</h1>
        <p>{[year, meta && runtime(meta.duration), sizeBadge(meta)].filter(Boolean).join(' · ')}</p>
        <button type="button" className={styles.heroPlay} onClick={onPlay}>
          <Play size={16} fill="currentColor" />
          {carryingOn && place ? `Resume from ${clock(place.time)}` : 'Play'}
        </button>
        {carryingOn && place && (
          <span className={styles.heroProgress}>
            <i style={{ width: `${(place.time / place.duration) * 100}%` }} />
          </span>
        )}
      </div>
    </section>
  );
}

interface Props {
  onPlay: (film: FilmSource) => void;
  /** Which languages a film has subtitles in. */
  languagesOf: (path: string) => Promise<string[]>;
}

/** Everything in the Videos folder, ready to play. */
export function Library({ onPlay, languagesOf }: Props) {
  const win = useWindow();
  const folder = useMemo(() => `${fs.home()}/Videos`, []);
  const { entries, loading, error } = useDirectory(folder);
  const places = usePrefs((state) => state.places);
  const watched = usePrefs((state) => state.watched);
  const sort = usePrefs((state) => state.librarySort);
  const update = usePrefs((state) => state.update);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');

  const films = useMemo(
    () =>
      entries
        .filter((entry) => typeOfEntry(entry).category === 'video')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [entries],
  );
  const facts = useFacts(films, languagesOf);

  // Lengths arrive one film at a time. The cards wait for them all, rather than shuffle meanwhile.
  const measuring = sort === 'length' && films.some((film) => !facts.has(film.path));

  const shown = useMemo(() => {
    const found = films.filter((film) =>
      matchesSearch(`${film.name} ${facts.get(film.path)?.meta?.title ?? ''}`, query),
    );
    return sortFilms(found, measuring ? 'name' : sort, {
      durationOf: (path) => facts.get(path)?.meta?.duration ?? places[path]?.duration ?? null,
      seenAt: (path) => Math.max(places[path]?.at ?? 0, watched[path] ?? 0),
    });
  }, [films, facts, query, sort, measuring, places, watched]);

  const lead = useMemo(() => {
    const started = films
      .filter((film) => {
        const place = places[film.path];
        return place && worthResuming(place.time, place.duration);
      })
      .sort((a, b) => (places[b.path]?.at ?? 0) - (places[a.path]?.at ?? 0));
    // A film that came with a backdrop leads over a home video until something's been started.
    return (
      started[0] ??
      films.find((film) => {
        const meta = facts.get(film.path)?.meta;
        return meta && meta.duration > 1800;
      }) ??
      films[0]
    );
  }, [films, places, facts]);

  useEffect(() => {
    win.setTitle('Cinema');
  }, [win]);

  const openFile = async () => {
    const path = await showOpenDialog({
      windowId: win.id,
      title: 'Open Video',
      directory: folder,
      accept: (entry) => typeOfEntry(entry).category === 'video',
    });
    if (path) onPlay(filmOfPath(path));
  };

  return (
    <div className={styles.library}>
      <header className={styles.bar} onPointerDown={win.startDrag}>
        <h2>Cinema</h2>
        <div onPointerDown={(event) => event.stopPropagation()}>
          <button type="button" onClick={() => void openFile()}>
            <FolderOpen size={14} /> Open File
          </button>
          <button type="button" onClick={() => input.current?.click()}>
            <Upload size={14} /> From Computer
          </button>
          <input
            ref={input}
            type="file"
            hidden
            accept="video/*,.mkv,.mov,.m4v,.webm"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) onPlay(filmOfFile(file));
              event.target.value = '';
            }}
          />
        </div>
      </header>

      <div className={styles.scroll}>
        {lead && (
          <Hero
            entry={lead}
            facts={facts.get(lead.path)}
            onPlay={() => onPlay(filmOfPath(lead.path))}
          />
        )}

        {loading && films.length === 0 && (
          <div className={`${styles.grid} ${styles.skeletons}`} aria-label="Loading your videos">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className={styles.skeleton}>
                <span />
                <div>
                  <i />
                  <i />
                </div>
              </div>
            ))}
          </div>
        )}

        {!loading && films.length === 0 && (
          <div className={styles.empty}>
            <Clapperboard size={38} />
            <h3>{error ? 'Your Videos folder could not be read' : 'No videos yet'}</h3>
            <p>
              {error
                ? 'Try opening one from your computer instead.'
                : 'Put videos in your Videos folder and they appear here, or play one straight from your computer.'}
            </p>
          </div>
        )}

        {films.length > 0 && (
          <>
            <div className={styles.tools}>
              <h3 className={styles.heading}>All videos</h3>
              <label className={styles.search}>
                <Search size={13} />
                <input
                  type="search"
                  aria-label="Search videos"
                  placeholder="Search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape' && query) {
                      event.stopPropagation();
                      setQuery('');
                    }
                  }}
                />
              </label>
              <div className={styles.sort} role="group" aria-label="Sort videos">
                {SORTS.map(({ id, label }) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={sort === id}
                    aria-busy={id === 'length' && measuring}
                    onClick={() => update({ librarySort: id })}
                  >
                    {label}
                    {id === 'length' && measuring && <span className={styles.spinner} />}
                  </button>
                ))}
              </div>
            </div>
            <div className={styles.grid} data-searching={query.trim() !== '' || undefined}>
              {shown.map((entry) => (
                <Card
                  key={entry.path}
                  entry={entry}
                  facts={facts.get(entry.path)}
                  onPlay={() => onPlay(filmOfPath(entry.path))}
                />
              ))}
            </div>
            {shown.length === 0 && (
              <p className={styles.noMatch}>Nothing here matches &ldquo;{query}&rdquo;</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
