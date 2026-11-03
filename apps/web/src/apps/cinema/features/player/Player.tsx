import { AlertTriangle, ArrowLeft, Pause, Play, RotateCw, X } from 'lucide-react';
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
  type LoopRange,
  type PlayerAction,
} from './keys';
import { PictureAway, PictureWindow } from './PictureWindow';
import { lookForNextFilm, lookStyle, PLAIN_LOOK, type PictureLook } from './pictureLook';
import { ChaptersPanel, HelpPanel, SettingsPanel, StatsOverlay, type SleepChoice } from './Panels';
import panelStyles from './Panels.module.css';
import styles from './Player.module.css';
import { saveFrame } from './screenshot';
import { SeekBar } from './SeekBar';
import { releaseAudio, useAudioBoost } from './useAudioBoost';
import { useFilmSource } from './useFilmSource';
import { useFullScreen } from './useFullScreen';
import { useMediaSession } from './useMediaSession';
import { canFloat, usePictureWindow } from './usePictureWindow';
import { useVideoState } from './useVideoState';

const HIDE_AFTER_MS = 2600;
const FRAME = 1 / 24;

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
  const [sleep, setSleep] = useState<SleepChoice>(null);
  const [resumed, setResumed] = useState<number | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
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
      setCountdown(null);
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
      void video.play().catch(() => undefined);
      setAudioTracks(audioTracksOf(video));
    };
    video.addEventListener('loadstart', onLoadStart);
    video.addEventListener('loadedmetadata', onMeta);
    return () => {
      video.removeEventListener('loadstart', onLoadStart);
      video.removeEventListener('loadedmetadata', onMeta);
      unloadFilm(video);
    };
  }, [video, loaded?.url, film.id]);

  useEffect(() => {
    if (resumed === null) return undefined;
    const timer = setTimeout(() => setResumed(null), 7000);
    return () => clearTimeout(timer);
  }, [resumed]);

  // Remember where the film got to, and forget it once it's over.
  useEffect(() => {
    if (!video) return undefined;
    const save = () => {
      const { currentTime: time, duration } = video;
      if (!Number.isFinite(duration) || duration <= 0 || time <= 0) return;
      const prefs = usePrefs.getState();
      if (time >= duration * 0.95) {
        prefs.forgetPlace(film.id);
        prefs.markWatched(film.id);
      } else {
        prefs.savePlace(film.id, { time, duration, at: Date.now() });
      }
    };
    const timer = setInterval(() => {
      if (!video.paused) save();
    }, 5000);
    video.addEventListener('pause', save);
    return () => {
      clearInterval(timer);
      video.removeEventListener('pause', save);
      save();
    };
  }, [video, film.id]);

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

  // Sleep timer: counts minutes while the window's open, or stops at the film's end.
  useEffect(() => {
    if (typeof sleep !== 'number' || !video) return undefined;
    const timer = setTimeout(
      () => {
        video.pause();
        setSleep(null);
        say('Stopped by the timer');
      },
      sleep * 60 * 1000,
    );
    return () => clearTimeout(timer);
  }, [sleep, video, say]);

  const stopAtEnd = sleep === 'end';

  const leave = () => {
    screen.leave();
    onBack();
  };

  // Up next, counted down on screen so that it can be stopped.
  useEffect(() => {
    if (!video || !next || stopAtEnd) return undefined;
    const onEnded = () => {
      setCountdown(8);
      // It sits above the card, which would then count down to the next film unseen.
      setPanel(null);
    };
    video.addEventListener('ended', onEnded);
    return () => video.removeEventListener('ended', onEnded);
  }, [video, next, stopAtEnd]);

  useEffect(() => {
    if (countdown === null || !next) return undefined;
    const timer = setTimeout(() => {
      if (countdown > 1) {
        setCountdown(countdown - 1);
      } else {
        setCountdown(null);
        onPlay(next);
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [countdown, next, onPlay]);

  // Going back to watch more means the viewer isn't done with this one yet.
  useEffect(() => {
    if (!video) return undefined;
    const stop = () => setCountdown(null);
    video.addEventListener('play', stop);
    video.addEventListener('seeking', stop);
    return () => {
      video.removeEventListener('play', stop);
      video.removeEventListener('seeking', stop);
    };
  }, [video]);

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
        break;
      case 'previous':
        if (previous) onPlay(previous);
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
        setStats((was) => !was);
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
  const chapter = chapterAt(chapters, state.time);
  const problem = loaded?.problem ?? null;
  const failed = problem !== null || state.errorCode !== null;
  const hevc = meta?.codec.toLowerCase() === 'hevc';
  const preparing = !loaded;

  return (
    <div
      ref={root}
      className={styles.player}
      data-fullscreen={fullscreen || undefined}
      data-idle={!controlsShowing || undefined}
      data-chrome-idle={!controlsShowing || undefined}
      data-dragging={dragging || undefined}
      tabIndex={-1}
      onKeyDown={takeKey}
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
            subtitles.layer(video, { raised, beside: false, peeking: false, sample: false })
          }
        />
      )}

      {!picture.host &&
        !failed &&
        !state.ended &&
        subtitles.layer(video, {
          raised: controlsShowing,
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

      {resumed !== null && (
        <div className={styles.resume}>
          Resumed at {clock(resumed)}
          <button
            type="button"
            onClick={() => {
              if (video) setTime(video, 0);
              usePrefs.getState().forgetPlace(film.id);
              setResumed(null);
            }}
          >
            Start over
          </button>
        </div>
      )}

      {countdown !== null && next && (
        <UpNextCard
          next={next}
          seconds={countdown}
          onPlay={() => onPlay(next)}
          onCancel={() => setCountdown(null)}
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
        <div className={styles.failure} role="alert">
          <AlertTriangle size={30} />
          <h2>This video can't play here</h2>
          <p>
            {problem ??
              (hevc
                ? 'It is in HEVC, which this browser can only play on a computer with HEVC hardware. Chrome on a recent Mac or Windows PC usually can.'
                : 'This browser does not support its picture or sound format. MP4 with H.264 and AAC plays everywhere.')}
          </p>
          <div>
            <button type="button" onClick={onBack}>
              <ArrowLeft size={14} /> Back
            </button>
            {!problem && (
              <button type="button" onClick={() => video?.load()}>
                <RotateCw size={14} /> Try Again
              </button>
            )}
          </div>
        </div>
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
        <aside className={panelStyles.panel} aria-label="Player options">
          <button
            type="button"
            className={panelStyles.panelClose}
            aria-label="Close"
            onClick={() => setPanel(null)}
          >
            <X size={15} />
          </button>
          {panel === 'subtitles' && subtitles.menu}
          {panel === 'settings' && (
            <SettingsPanel
              speed={speed}
              onSpeed={setSpeed}
              look={look}
              onLook={setLook}
              loop={loop}
              onLoop={toggleLoop}
              sleep={sleep}
              onSleep={(choice) => {
                setSleep(choice);
                say(choice === null ? 'Timer off' : 'Timer set');
              }}
              saving={saving}
              onScreenshot={() => void screenshot()}
              onStats={() => setStats((was) => !was)}
              onHelp={() => setPanel('help')}
              audioDelay={audioDelay}
              onAudioDelay={setAudioDelay}
              audioTracks={audioTracks}
              onAudioTrack={(id) => {
                if (video) chooseAudioTrack(video, id);
                setAudioTracks((known) =>
                  known.map((track) => ({ ...track, enabled: track.id === id })),
                );
              }}
            />
          )}
          {panel === 'chapters' && (
            <ChaptersPanel
              chapters={chapters}
              time={state.time}
              onPick={(start) => {
                if (video) setTime(video, start);
              }}
            />
          )}
          {panel === 'help' && <HelpPanel />}
        </aside>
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
