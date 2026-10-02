/**
 * What the Source and Program monitors share: the picture, the timecode
 * and marked duration, view choices, the mini ruler and the transport.
 * Each monitor adds its own edit buttons and title.
 */
import {
  ArrowLeftToLine,
  ArrowRightToLine,
  Bookmark,
  Fullscreen,
  Layers2,
  Play,
  Repeat,
  Scan,
  Square,
  StepBack,
  StepForward,
  Wrench,
} from 'lucide-react';
import { useCallback, useMemo, type ReactNode } from 'react';

import { openContextMenu } from '@/shell/menu/context-menu';

import { deckFor, playerFor } from '../../shared/playback/player';
import type { Sequence } from '../../shared/model/types';
import { useMontage, useMontageStore, type MonitorId } from '../../shared/store/store';
import { formatTimecode, parseTimecode } from '../../shared/time';
import * as act from './actions';
import { registerMonitorPanel, toggleFullScreen } from './fullscreen';
import { RESOLUTIONS, resolutionLabel, zoomLabel } from './geometry';
import { MiniRuler } from './MiniRuler';
import { monitorSettingsEntries, updateMonitor, zoomEntries } from './settings';
import styles from './Monitor.module.css';
import { Viewer } from './Viewer';

/** The playhead's timecode; typing one (or +/- frames) moves it. */
function Timecode({
  monitor,
  sequence,
  frame,
}: {
  monitor: MonitorId;
  sequence: Sequence;
  frame: number;
}) {
  const store = useMontageStore();
  const shown = formatTimecode(frame, sequence.rate);
  return (
    <input
      key={shown}
      className={styles.timecode}
      defaultValue={shown}
      aria-label="Playhead position"
      spellCheck={false}
      onFocus={(event) => {
        event.currentTarget.select();
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.currentTarget.value = shown;
          event.currentTarget.blur();
        }
        if (event.key !== 'Enter') return;
        const next = parseTimecode(event.currentTarget.value, sequence.rate, frame);
        if (next !== null) act.seek(store, monitor, next);
        else event.currentTarget.value = shown;
        event.currentTarget.blur();
      }}
    />
  );
}

function Bar({ monitor, sequence }: { monitor: MonitorId; sequence: Sequence | null }) {
  const store = useMontageStore();
  const frame = useMontage((s) => deckFor(s, monitor)?.frame ?? 0);
  const length = useMontage((s) => {
    const deck = deckFor(s, monitor);
    return deck ? act.markedLength(deck) : 0;
  });
  const settings = useMontage((s) => s.monitors[monitor]);
  return (
    <div className={styles.bar}>
      <div>{sequence && <Timecode monitor={monitor} sequence={sequence} frame={frame} />}</div>
      <div className={styles.views}>
        <button
          type="button"
          className={styles.choice}
          title="Select Zoom Level"
          onClick={(event) => {
            openContextMenu(event, zoomEntries(store, monitor));
          }}
        >
          {zoomLabel(settings.zoom)} ▾
        </button>
        <button
          type="button"
          className={styles.choice}
          title="Select Playback Resolution"
          onClick={(event) => {
            openContextMenu(
              event,
              RESOLUTIONS.map(({ label, value }) => ({
                label,
                checked: settings.resolution === value,
                onSelect: () => {
                  updateMonitor(store, monitor, { resolution: value });
                },
              })),
            );
          }}
        >
          {resolutionLabel(settings.resolution)} ▾
        </button>
        <button
          type="button"
          className={styles.choice}
          aria-label="Settings"
          title="Settings"
          onClick={(event) => {
            openContextMenu(event, monitorSettingsEntries(store, monitor));
          }}
        >
          <Wrench size={12} />
        </button>
      </div>
      <div className={styles.duration} title="In to Out duration">
        {sequence ? formatTimecode(length, sequence.rate) : ''}
      </div>
    </div>
  );
}

function Ruler({ monitor }: { monitor: MonitorId }) {
  const store = useMontageStore();
  const frame = useMontage((s) => deckFor(s, monitor)?.frame ?? 0);
  const inPoint = useMontage((s) => deckFor(s, monitor)?.inPoint ?? null);
  const outPoint = useMontage((s) => deckFor(s, monitor)?.outPoint ?? null);
  const length = useMontage((s) => {
    const deck = deckFor(s, monitor);
    return deck ? act.deckLength(deck) : 1;
  });
  const project = useMontage((s) => s.project);
  const itemId = useMontage((s) => s.source.itemId);
  const activeId = useMontage((s) => s.activeSequenceId);
  const markers = useMemo(
    () => act.deckMarkers(project, monitor, itemId, activeId),
    [project, monitor, itemId, activeId],
  );
  return (
    <MiniRuler
      length={length}
      frame={frame}
      inPoint={inPoint}
      outPoint={outPoint}
      markers={markers}
      onSeek={(at) => {
        act.seek(store, monitor, at);
      }}
    />
  );
}

function Button({
  label,
  onClick,
  pressed,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={styles.button}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export { Button as MonitorButton };

function Transport({
  monitor,
  edits,
  ready,
}: {
  monitor: MonitorId;
  edits: ReactNode;
  ready: boolean;
}) {
  const store = useMontageStore();
  const playing = useMontage((s) => s.playback?.monitor === monitor);
  const settings = useMontage((s) => s.monitors[monitor]);
  const proxies = useMontage((s) => s.proxies);
  return (
    <div className={styles.transport}>
      <div className={styles.group}>
        <Button
          label="Add Marker (M)"
          disabled={!ready}
          onClick={() => {
            act.addMarker(store, monitor);
          }}
        >
          <Bookmark size={14} />
        </Button>
        <Button
          label="Mark In (I)"
          disabled={!ready}
          onClick={() => {
            act.markIn(store, monitor);
          }}
        >
          {'{'}
        </Button>
        <Button
          label="Mark Out (O)"
          disabled={!ready}
          onClick={() => {
            act.markOut(store, monitor);
          }}
        >
          {'}'}
        </Button>
      </div>
      <div className={styles.group}>
        <Button
          label="Go to In (Shift+I)"
          disabled={!ready}
          onClick={() => {
            act.goToMark(store, monitor, 'in');
          }}
        >
          <ArrowLeftToLine size={14} />
        </Button>
        <Button
          label="Step Back 1 Frame (Left)"
          disabled={!ready}
          onClick={() => {
            act.step(store, monitor, -1);
          }}
        >
          <StepBack size={14} />
        </Button>
        <Button
          label={playing ? 'Stop (Space)' : 'Play (Space)'}
          disabled={!ready}
          onClick={() => {
            playerFor(store).toggle(monitor);
          }}
        >
          {playing ? (
            <Square size={13} fill="currentColor" />
          ) : (
            <Play size={15} fill="currentColor" />
          )}
        </Button>
        <Button
          label="Step Forward 1 Frame (Right)"
          disabled={!ready}
          onClick={() => {
            act.step(store, monitor, 1);
          }}
        >
          <StepForward size={14} />
        </Button>
        <Button
          label="Go to Out (Shift+O)"
          disabled={!ready}
          onClick={() => {
            act.goToMark(store, monitor, 'out');
          }}
        >
          <ArrowRightToLine size={14} />
        </Button>
      </div>
      <div className={styles.group}>
        {edits}
        <Button
          label="Loop"
          pressed={settings.loop}
          onClick={() => {
            updateMonitor(store, monitor, { loop: !settings.loop });
          }}
        >
          <Repeat size={14} />
        </Button>
        <Button
          label="Safe Margins"
          pressed={settings.safeMargins}
          onClick={() => {
            updateMonitor(store, monitor, { safeMargins: !settings.safeMargins });
          }}
        >
          <Scan size={14} />
        </Button>
        <Button
          label="Toggle Proxies"
          pressed={proxies}
          onClick={() => {
            store.getState().set({ proxies: !proxies });
          }}
        >
          <Layers2 size={14} />
        </Button>
        <Button
          label="Toggle Full Screen (Ctrl+`)"
          disabled={!ready}
          onClick={() => {
            toggleFullScreen(store, monitor);
          }}
        >
          <Fullscreen size={14} />
        </Button>
      </div>
    </div>
  );
}

interface Props {
  monitor: MonitorId;
  sequence: Sequence | null;
  title?: string;
  empty: ReactNode;
  /** Edit buttons after the transport, e.g. Insert and Overwrite. */
  edits: ReactNode;
  onKeyDown?: (event: React.KeyboardEvent) => void;
  overlay?: ReactNode;
  /** A picture shown to the left of the monitor's own, e.g. the Multi-Camera view. */
  beside?: ReactNode;
}

export function Monitor({
  monitor,
  sequence,
  title,
  empty,
  edits,
  onKeyDown,
  overlay,
  beside,
}: Props) {
  const store = useMontageStore();
  const frame = useMontage((s) => deckFor(s, monitor)?.frame ?? 0);
  const panel = useCallback(
    (element: HTMLDivElement | null) => {
      registerMonitorPanel(store, monitor, element);
    },
    [store, monitor],
  );
  return (
    <div className={styles.panel} ref={panel} tabIndex={-1} onKeyDown={onKeyDown}>
      {title !== undefined && <div className={styles.title}>{title}</div>}
      <div className={styles.views}>
        {beside}
        <Viewer monitor={monitor} sequence={sequence} frame={frame} empty={empty}>
          {overlay}
        </Viewer>
      </div>
      <Bar monitor={monitor} sequence={sequence} />
      <Ruler monitor={monitor} />
      <Transport monitor={monitor} edits={edits} ready={sequence !== null} />
    </div>
  );
}
