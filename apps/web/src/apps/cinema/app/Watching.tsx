import { useCallback, useMemo } from 'react';

import { useWindow } from '@/shell/window/WindowContext';
import { useDirectory } from '@/system/fs';
import { draggedPaths } from '@/system/fs/dnd';
import { dirname } from '@/system/fs/paths';
import { typeOfEntry } from '@/system/fs/types';

import { Player, type SubtitleHooks } from '../features/player/Player';
import type { PlayerAction } from '../features/player/keys';
import { SubtitleLayer } from '../features/subtitles/SubtitleLayer';
import { SubtitleMenu } from '../features/subtitles/SubtitleMenu';
import { delayLabel, isSubtitleFile } from '../features/subtitles/tracks';
import { useSubtitles } from '../features/subtitles/useSubtitles';
import { filmOfFile, filmOfPath, posterPath, type FilmSource } from '../shared/film';
import { usePrefs } from '../shared/prefs';
import { usePicture } from '../shared/usePicture';

interface Props {
  film: FilmSource;
  onPlay: (film: FilmSource) => void;
  onBack: () => void;
}

const SUBTITLE_SIZE = { min: 0.5, max: 2.5 };

/** A player with its subtitles and the videos around it. */
export function Watching({ film, onPlay, onBack }: Props) {
  const win = useWindow();
  const subtitles = useSubtitles(film);
  const poster = usePicture(film.path ? posterPath(film.path) : null);
  const { entries } = useDirectory(film.path ? dirname(film.path) : null);

  const { previous, next } = useMemo(() => {
    if (!film.path) return { previous: undefined, next: undefined };
    const videos = entries
      .filter((entry) => typeOfEntry(entry).category === 'video')
      .sort((a, b) => a.name.localeCompare(b.name));
    const at = videos.findIndex((entry) => entry.path === film.path);
    if (at < 0) return { previous: undefined, next: undefined };
    const before = videos[at - 1];
    const after = videos[at + 1];
    return {
      previous: before ? filmOfPath(before.path) : undefined,
      next: after ? filmOfPath(after.path) : undefined,
    };
  }, [entries, film.path]);

  const { addFile, addPath, cues, delay, active, second, secondCues, cycle, setDelay } = subtitles;

  const onDropFiles = useCallback(
    (data: DataTransfer) => {
      const paths = draggedPaths(data) ?? [];
      for (const path of paths) {
        const entry = { name: path.split('/').pop() ?? path };
        if (isSubtitleFile(entry.name)) addPath(path);
        else onPlay(filmOfPath(path));
      }
      if (paths.length > 0) return;
      for (const file of Array.from(data.files)) {
        if (isSubtitleFile(file.name)) void addFile(file);
        else if (file.type.startsWith('video/') || /\.(mkv|mp4|m4v|mov|webm)$/i.test(file.name)) {
          onPlay(filmOfFile(file));
        }
      }
    },
    [addFile, addPath, onPlay],
  );

  const hooks: SubtitleHooks = {
    on: active !== null,
    layer: (video, view) => (
      <SubtitleLayer
        video={video}
        cues={cues}
        delay={delay}
        language={active?.language ?? null}
        second={second ? { cues: secondCues, language: second.language } : null}
        view={view}
      />
    ),
    menu: <SubtitleMenu subtitles={subtitles} windowId={win.id} />,
    key: (action: PlayerAction) => {
      if (action.kind === 'subtitles') return cycle();
      if (action.kind === 'subtitleDelay') {
        const after = delay + action.by;
        setDelay(after);
        return `Subtitles: ${delayLabel(after)}`;
      }
      if (action.kind === 'subtitleSize') {
        const prefs = usePrefs.getState();
        const after = Math.min(
          SUBTITLE_SIZE.max,
          Math.max(SUBTITLE_SIZE.min, prefs.subtitleSize + action.by),
        );
        prefs.update({ subtitleSize: after });
        return `Subtitle size ${Math.round(after * 100)}%`;
      }
      return null;
    },
  };

  return (
    <Player
      film={film}
      subtitles={hooks}
      poster={poster}
      previous={previous}
      next={next}
      onPlay={onPlay}
      onBack={onBack}
      onDropFiles={onDropFiles}
    />
  );
}
