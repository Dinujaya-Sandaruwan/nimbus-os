import { ArrowLeft, Pause, Play } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useKeyboardOnFront, useWindow } from '@/shell/window/WindowContext';

import type { FilmSource } from '../../shared/film';
import type { SubtitleView } from '../../shared/subtitleView';
import { usePrefs } from '../../shared/prefs';
import { chapterAt, clock, worthResuming } from '../../shared/time';

import { Controls, type PanelId } from './Controls';
import { Finished, UpNextCard } from './EndCard';
import {
  audioTracksOf,
  chooseAudioTrack,
  loadFilm,
  startFilm,
  setRate,
  setTime,
  unloadFilm,
  type AudioTrackInfo,
} from './media';
import {
  actionForKey,
  stepLoop,
  stepSeekRun,
  stepSpeed,
  wheelVolumeStep,
  type LoopRange,
  type PlayerAction,
} from './keys';
import { PictureAway, PictureWindow } from './PictureWindow';
import {
  lookForNextFilm,
  lookStyle,
  pictureHeight,
  PLAIN_LOOK,
  type PictureLook,
} from './pictureLook';
import { StatsOverlay } from './Panels';
import styles from './Player.module.css';
import { FailureNotice, ResumeNote } from './PlayerNotices';
import { PlayerPanel } from './PlayerPanel';
import { saveFrame } from './screenshot';
import { SeekBar } from './SeekBar';
import { releaseAudio, useAudioBoost } from './useAudioBoost';
import { useBakedBars } from './useBakedBars';
import { useFilmSource } from './useFilmSource';
import { useFullScreen } from './useFullScreen';
import { useMediaSession } from './useMediaSession';
import { useSavedPlace } from './useSavedPlace';
import { useSleepTimer } from './useSleepTimer';
import { useUpNext } from './useUpNext';
import { canFloat, usePictureWindow } from './usePictureWindow';
import { useVideoState } from './useVideoState';

const HIDE_AFTER_MS = 2600;
const FRAME = 1 / 24;
/** Below this a panel overlays what's beside it. The stylesheets have the same width. */
const NARROW_PX = 720;
/** Room for the controls, kept whether they're up or not so that subtitles don't move with them. */
const CONTROLS_CLEARANCE = 84;
/** In the floating window: above its bar, or near the edge while that's away. */
const PICTURE_BAR_CLEARANCE = 72;
const PICTURE_EDGE_CLEARANCE = 10;

export interface SubtitleHooks {
  layer: (video: HTMLVideoElement | null, view: SubtitleView) => ReactNode;
  menu: ReactNode;
  on: boolean;
  /** Runs one of the subtitle keys and returns what to tell the viewer. */
  key: (action: PlayerAction) => string | null;
}

interface Props {
  film: FilmSource;
  subtitles: SubtitleHooks;
  poster: string | null;
  next?: FilmSource | undefined;
  previous?: FilmSource | undefined;
  onPlay: (film: FilmSource) => void;
  onBack: () => void;
  onDropFiles: (data: DataTransfer) => void;
}

/** A film playing, and everything to control it. */
export function Player({
  film,
  subtitles,
  poster,
  next,
  previous,
  onPlay,
  onBack,
  onDropFiles,
}: Props) {
  const win = useWindow();
  const root = useRef<HTMLDivElement>(null);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const loaded = useFilmSource(film);
  const state = useVideoState(video);
  const meta = loaded?.meta ?? null;
  const chapters = meta?.chapters ?? [];

  const volume = usePrefs((prefs) => prefs.volume);
  const muted = usePrefs((prefs) => prefs.muted);
  const speed = usePrefs((prefs) => prefs.speed);
  const fit = usePrefs((prefs) => prefs.fit);
  const update = usePrefs((prefs) => prefs.update);
  const soundPreset = usePrefs((prefs) => prefs.soundPreset);
  const [audioDelay, setAudioDelay] = useState(0);
  useAudioBoost(video, volume, muted, soundPreset, audioDelay);

  const [panel, setPanel] = useState<PanelId | null>(null);
  const [shown, setShown] = useState(true);
  const [scrubbing, setScrubbing] = useState(false);
  const [peeking, setPeeking] = useState(false);
  const [osd, setOsd] = useState<{ text: string; key: number } | null>(null);
  const [flash, setFlash] = useState<{ playing: boolean; key: number } | null>(null);
  const [loop, setLoop] = useState<LoopRange>({ a: null, b: null });
  const [stats, setStats] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resumed, setResumed] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const [audioTracks, setAudioTracks] = useState<AudioTrackInfo[]>([]);
  const [look, setLook] = useState<PictureLook>(PLAIN_LOOK);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seekRun = useRef({ total: 0, at: 0 });

  const say = useCallback((text: string) => {
    setOsd((before) => ({ text, key: (before?.key ?? 0) + 1 }));
  }, []);

  useEffect(() => {
    if (!osd) return undefined;
    const timer = setTimeout(() => setOsd(null), 1400);
    return () => clearTimeout(timer);
  }, [osd]);

  useEffect(() => {
    win.setTitle(film.title);
  }, [win, film.title]);

  // Going full screen is the browser's own: the page fills the display, not just the window.
  const screen = useFullScreen(root, say);
  const fullscreen = screen.browser;
  const toggleFullscreen = screen.toggle;

  // Controls and pointer step aside while a film plays.
  const wake = useCallback(() => {
    setShown(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setShown(false), HIDE_AFTER_MS);
  }, []);

  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    },
    [],
  );

  // A film started from the library has no pointer over it yet, so playing starts the wait too.
  useEffect(() => {
    if (!state.playing) return;
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setShown(false), HIDE_AFTER_MS);
  }, [state.playing]);

  const controlsShowing =
    shown || !state.playing || panel !== null || scrubbing || state.errorCode !== null;

  const toggle = useCallback(() => {
    if (!video) return;
    if (video.paused || video.ended) {
      void video.play().catch(() => undefined);
      setFlash((before) => ({ playing: true, key: (before?.key ?? 0) + 1 }));
    } else {
      video.pause();
      setFlash((before) => ({ playing: false, key: (before?.key ?? 0) + 1 }));
    }
  }, [video]);

  // Load, resume, and let go of the network when the film changes.
  useEffect(() => {
    if (!video || !loaded?.url) return undefined;
    loadFilm(video, loaded.url, usePrefs.getState().speed);
    let started = false;

    const onLoadStart = () => {
      setLoop({ a: null, b: null });
      setResumed(null);
      setLook(lookForNextFilm);
      setAudioDelay(0);
      // What it showed was about the last film, which may have chapters where this one has none.
      setPanel(null);
    };

    const onMeta = () => {
      if (started) return;
      started = true;
      const place = usePrefs.getState().places[film.id];
      if (place && worthResuming(place.time, video.duration)) {
        setTime(video, place.time);
        setResumed(place.time);
      }
      startFilm(video, () => say('Back in this window to start the film'));
      setAudioTracks(audioTracksOf(video));
    };
    video.addEventListener('loadstart', onLoadStart);
    video.addEventListener('loadedmetadata', onMeta);
    return () => {
      video.removeEventListener('loadstart', onLoadStart);
      video.removeEventListener('loadedmetadata', onMeta);
      unloadFilm(video);
    };
  }, [video, loaded?.url, film.id, say]);

  useEffect(() => {
    if (resumed === null) return undefined;
    const timer = setTimeout(() => setResumed(null), 7000);
    return () => clearTimeout(timer);
  }, [resumed]);

  // Going somewhere else makes the note old news. The seek that resumed the film isn't one of them.
  useEffect(() => {
    if (!video || resumed === null) return undefined;
    const onSeeking = () => {
      if (Math.abs(video.currentTime - resumed) > 1) setResumed(null);
    };
    video.addEventListener('seeking', onSeeking);
    return () => video.removeEventListener('seeking', onSeeking);
  }, [video, resumed]);

  useSavedPlace(video, film.id);
  const bakedBars = useBakedBars(video, state.playing, film.id);

  useEffect(() => {
    if (!video) return undefined;
    const release = video;
    return () => releaseAudio(release);
  }, [video]);

  // A-B loop.
  useEffect(() => {
    if (!video || loop.a === null || loop.b === null) return;
    if (state.time >= loop.b || state.time < loop.a - 1) setTime(video, loop.a);
  }, [video, loop, state.time]);

  const { sleep, left: sleepLeft, chooseSleep } = useSleepTimer(video, say);

  const leave = () => {
    screen.leave();
    onBack();
  };

  // Its card would count down unseen under an open panel.
  const closePanel = useCallback(() => setPanel(null), []);
  // In a narrow window a panel covers the details, so asking for them makes way for them.
  const toggleStats = useCallback(() => {
    setStats((was) => !was);
    if ((root.current?.clientWidth ?? NARROW_PX + 1) <= NARROW_PX) closePanel();
  }, [closePanel]);
  const { countdown, stopCountdown } = useUpNext({
    video,
    next,
    stopAtEnd: sleep === 'end',
    onPlay,
    onStart: closePanel,
  });

  const playNext = useMemo(() => (next ? () => onPlay(next) : undefined), [next, onPlay]);
  const playPrevious = useMemo(
    () => (previous ? () => onPlay(previous) : undefined),
    [previous, onPlay],
  );
  useMediaSession({ video, title: film.title, poster, onNext: playNext, onPrevious: playPrevious });

  const seekBy = useCallback(
    (by: number) => {
      if (!video) return;
      const end = Number.isFinite(video.duration) ? video.duration : Infinity;
      setTime(video, Math.min(end, Math.max(0, video.currentTime + by)));
      seekRun.current = stepSeekRun(seekRun.current, by, performance.now());
      say(`${by > 0 ? 'Forward' : 'Back'} ${Math.abs(seekRun.current.total)} s`);
    },
    [video, say],
  );

  const setVolume = useCallback(
    (value: number) => {
      const clamped = Math.min(2, Math.max(0, value));
      update({ volume: clamped, muted: false });
      say(`Volume ${Math.round(clamped * 100)}%`);
    },
    [update, say],
  );

  const setSpeed = useCallback(
    (asked: number) => {
      // The slider's steps add up in binary, and 1.1500000000000001× reads badly.
      const value = Math.round(asked * 100) / 100;
      if (video) setRate(video, value);
      update({ speed: value });
      say(value === 1 ? 'Normal speed' : `${value}× speed`);
    },
    [video, update, say],
  );

  const toggleLoop = useCallback(() => {
    if (!video) return;
    const after = stepLoop(loop, video.currentTime);
    setLoop(after);
    if (after.a === null) say('Loop cleared');
    else if (after.b === null) say(`Loop from ${clock(after.a)}`);
    else say(`Looping ${clock(after.a)} to ${clock(after.b)}`);
  }, [video, loop, say]);

  const screenshot = useCallback(async () => {
    if (!video || saving) return;
    setSaving(true);
    say('Saving picture…');
    try {
      const name = await saveFrame(video, film.title);
      say(`Saved to Pictures: ${name}`);
    } catch (error) {
      say(error instanceof Error ? error.message : 'The picture could not be saved');
    } finally {
      setSaving(false);
    }
  }, [video, saving, film.title, say]);

  const picture = usePictureWindow(video, root, film.title, say);
  const togglePip = picture.toggle;

  const cycleFit = useCallback(() => {
    if (look.aspect !== 'auto') {
      say(`Picture: held at ${look.aspect}`);
      return;
    }
    const order = ['fit', 'fill', 'stretch'] as const;
    const after = order[(order.indexOf(fit) + 1) % order.length] ?? 'fit';
    update({ fit: after });
    say(`Picture: ${after}`);
  }, [fit, look.aspect, update, say]);

  const openPanel = useCallback((id: PanelId) => {
    setPanel((was) => (was === id ? null : id));
  }, []);

  const run = (action: PlayerAction) => {
    if (!video) return;
    switch (action.kind) {
      case 'toggle':
        toggle();
        break;
      case 'seek':
        seekBy(action.by);
        break;
      case 'percent':
        if (state.duration > 0) {
          setTime(video, (state.duration * action.to) / 100);
          say(`${action.to}%`);
        }
        break;
      case 'volume':
        setVolume(volume + action.by);
        break;
      case 'mute':
        update({ muted: !muted });
        say(muted ? 'Sound on' : 'Muted');
        break;
      case 'fullscreen':
        toggleFullscreen();
        break;
      case 'speed':
        setSpeed(stepSpeed(speed, action.by));
        break;
      case 'speedReset':
        setSpeed(1);
        break;
      case 'frame':
        video.pause();
        setTime(video, Math.max(0, video.currentTime + action.by * FRAME));
        break;
      case 'next':
        if (next) onPlay(next);
        else say('No next video');
        break;
      case 'previous':
        if (previous) onPlay(previous);
        else say('No previous video');
        break;
      case 'chapter': {
        const current = chapterAt(chapters, video.currentTime);
        const at = current ? chapters.indexOf(current) : -1;
        const target = chapters[at + action.by];
        if (target) {
          setTime(video, target.start);
          say(target.title);
        }
        break;
      }
      case 'loop':
        toggleLoop();
        break;
      case 'fit':
        cycleFit();
        break;
      case 'pip':
        togglePip();
        break;
      case 'screenshot':
        void screenshot();
        break;
      case 'stats':
        toggleStats();
        break;
      case 'help':
        openPanel('help');
        break;
      case 'subtitles':
      case 'subtitleDelay':
      case 'subtitleSize': {
        const said = subtitles.key(action);
        if (said) say(said);
        break;
      }
    }
  };

  const takeKey = (event: React.KeyboardEvent) => {
    const target = event.target as HTMLElement;
    if (target instanceof HTMLInputElement && target.type !== 'range') return;
    if (event.key === 'Escape') {
      if (panel) {
        setPanel(null);
        event.preventDefault();
        event.stopPropagation();
      } else if (screen.active && !screen.browser) {
        screen.leave();
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    const action = actionForKey(event);
    if (!action) return;
    // Space on a focused button presses it, as it should; arrows on the volume slider too.
    if (event.key === ' ' && target instanceof HTMLButtonElement) return;
    if (target instanceof HTMLInputElement && event.key.startsWith('Arrow')) return;
    event.preventDefault();
    event.stopPropagation();
    run(action);
    wake();
  };

  // The floating window's keys, except those that make no sense away from the main window.
  const keyInPicture = (event: KeyboardEvent) => {
    const action = actionForKey(event);
    if (!action || action.kind === 'fullscreen') return;
    if (event.key === ' ' && (event.target as Element).tagName === 'BUTTON') return;
    event.preventDefault();
    run(action);
  };

  useKeyboardOnFront(root, () => root.current?.focus());

  // A closing panel takes the focus with it, and the keys would then reach nothing at all.
  const panelOpen = panel !== null;
  const front = win.focused;
  useEffect(() => {
    if (!panelOpen && front && !root.current?.contains(document.activeElement)) {
      root.current?.focus({ preventScroll: true });
    }
  }, [panelOpen, front]);

  const clickPicture = () => {
    if (panel) setPanel(null);
    else toggle();
  };

  const objectFit = fit === 'fill' ? 'cover' : fit === 'stretch' ? 'fill' : 'contain';
  const pictureHeightIn = (box: { width: number; height: number }) =>
    pictureHeight(
      box,
      { width: video?.videoWidth ?? 0, height: video?.videoHeight ?? 0 },
      look,
      objectFit,
      bakedBars,
    );
  const chapter = chapterAt(chapters, state.time);
  const problem = loaded?.problem ?? null;
  const failed = problem !== null || state.errorCode !== null;
  const hevc = meta?.codec.toLowerCase() === 'hevc';
  const preparing = !loaded;
  const showResume = !picture.host && !state.ended && countdown === null;

  return (
    <div
      ref={root}
      className={styles.player}
      data-fullscreen={fullscreen || undefined}
      data-idle={!controlsShowing || undefined}
      data-chrome-idle={!controlsShowing || undefined}
      data-dragging={dragging || undefined}
      data-panel={panel ?? undefined}
      data-resume={(showResume && resumed !== null) || undefined}
      tabIndex={-1}
      onKeyDown={takeKey}
      onWheel={(event) => {
        // The panels scroll their own contents with it.
        if (event.target instanceof Element && event.target.closest('aside')) return;
        setVolume(volume + wheelVolumeStep(event.deltaY, event.deltaMode));
      }}
      // A picture given another shape leaves bars of the player showing: they act as the picture.
      onClick={(event) => {
        if (event.target === event.currentTarget) clickPicture();
      }}
      onDoubleClick={(event) => {
        if (event.target === event.currentTarget) toggleFullscreen();
      }}
      onPointerMove={wake}
      onPointerDown={wake}
      onPointerUp={(event) => {
        // A button the pointer pressed mustn't keep the focus: Space would press it again rather
        // than pause. Tabbing to a button still leaves it there, for those who steer by keyboard.
        const typing = (event.target as Element).closest(
          'input:not([type="range"]), textarea, select',
        );
        if (!typing) root.current?.focus({ preventScroll: true });
      }}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        onDropFiles(event.dataTransfer);
      }}
    >
      <video
        ref={setVideo}
        className={styles.video}
        style={lookStyle(look, objectFit)}
        playsInline
        poster={poster ?? undefined}
        onClick={clickPicture}
        onDoubleClick={toggleFullscreen}
      />

      {picture.host && <PictureAway onBringBack={togglePip} />}
      {picture.host && video && (
        <PictureWindow
          host={picture.host}
          video={video}
          playing={state.playing}
          time={state.time}
          duration={state.duration}
          onToggle={toggle}
          onSeekBy={seekBy}
          onKey={keyInPicture}
          subtitles={(raised) =>
            !failed &&
            !state.ended &&
            subtitles.layer(video, {
              // The window is small, so lines only make room for its bar while it's up.
              clearance: raised ? PICTURE_BAR_CLEARANCE : PICTURE_EDGE_CLEARANCE,
              pictureHeight: pictureHeightIn,
              beside: false,
              peeking: false,
              sample: false,
            })
          }
        />
      )}

      {!picture.host &&
        !failed &&
        !state.ended &&
        subtitles.layer(video, {
          clearance: CONTROLS_CLEARANCE,
          pictureHeight: pictureHeightIn,
          beside: panel !== null,
          peeking,
          sample: panel === 'subtitles',
        })}

      {(preparing || (state.waiting && !failed && !state.ended)) && (
        <div className={styles.waiting} aria-label="Loading">
          <span className={styles.ring} />
        </div>
      )}

      {flash && (
        <div key={`flash-${flash.key}`} className={styles.flash} aria-hidden>
          {flash.playing ? (
            <Play size={40} fill="currentColor" />
          ) : (
            <Pause size={40} fill="currentColor" />
          )}
        </div>
      )}

      {osd && (
        <div key={`osd-${osd.key}`} className={styles.osd} role="status">
          {osd.text}
        </div>
      )}

      {stats && (
        <StatsOverlay
          film={film}
          video={video}
          meta={meta}
          bufferedTo={state.bufferedTo}
          time={state.time}
        />
      )}

      {showResume && resumed !== null && (
        <ResumeNote
          at={resumed}
          onStartOver={() => {
            if (video) setTime(video, 0);
            usePrefs.getState().forgetPlace(film.id);
            setResumed(null);
          }}
        />
      )}

      {countdown !== null && next && (
        <UpNextCard
          next={next}
          seconds={countdown}
          onPlay={() => onPlay(next)}
          onCancel={stopCountdown}
        />
      )}

      {state.ended && countdown === null && !failed && (
        <Finished
          title={film.title}
          poster={poster}
          next={next}
          onReplay={toggle}
          onNext={() => playNext?.()}
          onBack={leave}
        />
      )}

      {failed && (
        <FailureNotice
          problem={problem}
          hevc={hevc}
          onBack={onBack}
          onRetry={() => video?.load()}
        />
      )}

      {dragging && <div className={styles.dropHint}>Drop a subtitle file or a video</div>}

      <div className={styles.top} onPointerDown={fullscreen ? undefined : win.startDrag}>
        <button
          type="button"
          className={styles.back}
          aria-label="Back to all videos"
          title="Back to all videos"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={leave}
        >
          <ArrowLeft size={18} />
        </button>
        <div className={styles.heading}>
          <strong>{film.title}</strong>
          {chapter && <span>{chapter.title}</span>}
        </div>
      </div>

      {panel && (
        <PlayerPanel
          panel={panel}
          subtitleMenu={subtitles.menu}
          settings={{
            speed,
            onSpeed: setSpeed,
            look,
            onLook: setLook,
            loop,
            onLoop: toggleLoop,
            sleep,
            sleepLeft,
            onSleep: chooseSleep,
            saving,
            onScreenshot: () => void screenshot(),
            onStats: toggleStats,
            onHelp: () => setPanel('help'),
            narrow: {
              volume,
              onVolume: setVolume,
              onPrevious: playPrevious,
              onNext: playNext,
              hasChapters: chapters.length > 1,
              onChapters: () => setPanel('chapters'),
              canFloat: canFloat(),
              onFloat: () => {
                setPanel(null);
                togglePip();
              },
            },
            audioDelay,
            onAudioDelay: setAudioDelay,
            audioTracks,
            onAudioTrack: (id) => {
              if (video) chooseAudioTrack(video, id);
              setAudioTracks((known) =>
                known.map((track) => ({ ...track, enabled: track.id === id })),
              );
            },
          }}
          chapters={chapters}
          time={state.time}
          onPickChapter={(start) => {
            if (video) setTime(video, start);
          }}
          onClose={closePanel}
        />
      )}

      <div className={styles.bottom}>
        <SeekBar
          video={video}
          path={film.path}
          meta={meta}
          time={state.time}
          duration={state.duration}
          bufferedTo={state.bufferedTo}
          loop={loop}
          onScrub={setScrubbing}
          onPeek={setPeeking}
        />
        <Controls
          playing={state.playing}
          ended={state.ended}
          time={state.time}
          duration={state.duration}
          volume={volume}
          muted={muted}
          fullscreen={screen.active}
          panel={panel}
          sleep={sleep}
          sleepLeft={sleepLeft}
          subtitlesOn={subtitles.on}
          hasChapters={chapters.length > 1}
          canPip={canFloat()}
          onToggle={toggle}
          onSeekBy={seekBy}
          onPrevious={playPrevious}
          onNext={playNext}
          onVolume={setVolume}
          onMute={() => update({ muted: !muted })}
          onPanel={openPanel}
          onPip={togglePip}
          onFullscreen={toggleFullscreen}
        />
      </div>
    </div>
  );
}
