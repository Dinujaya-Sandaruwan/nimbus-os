import { AnimatePresence, motion } from 'framer-motion';
import {
  BellOff,
  Moon,
  Sun,
  SunDim,
  Volume1,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Accessibility,
  HardDriveDownload,
  Music2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { useState, useRef, type ReactNode } from 'react';

import { Slider } from '@/components/controls/Slider';
import { networkLabel, useNetworkStore } from '@/stores/network';
import { currentTrack, next, previous, togglePlay, usePlayerStore } from '@/stores/player';
import { useSettingsStore } from '@/stores/settings';
import { lastSavedState, saveMachine } from '@/system/persistence';
import { playSound } from '@/system/sounds';
import { useIsDark } from '@/system/theme';

import { usePanels } from '../panels';
import { usePanelDismiss } from '../usePanelDismiss';

import styles from './ControlCenter.module.css';

export function ControlCenter() {
  const open = usePanels((s) => s.open === 'control');
  const ref = useRef<HTMLDivElement>(null);
  usePanelDismiss(ref, open);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={ref}
          className={styles.panel}
          role="dialog"
          aria-label="Control Center"
          initial={{ opacity: 0, y: -8, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.97, transition: { duration: 0.14 } }}
          transition={{ type: 'spring', stiffness: 500, damping: 36 }}
        >
          <Controls />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Controls() {
  const settings = useSettingsStore();
  const dark = useIsDark();
  const network = useNetworkStore((s) => s.state);
  const online = network === 'online';
  const volumeIcon =
    settings.muted || settings.volume === 0 ? (
      <VolumeX size={14} />
    ) : settings.volume < 0.5 ? (
      <Volume1 size={14} />
    ) : (
      <Volume2 size={14} />
    );

  return (
    <>
      <div className={styles.grid}>
        <Tile className={styles.network}>
          <Toggle
            active={online}
            icon={online ? <Wifi size={16} /> : <WifiOff size={16} />}
            title="Network"
            subtitle={networkLabel(network)}
          />
        </Tile>
        <Tile>
          <Toggle
            active={settings.doNotDisturb}
            icon={<BellOff size={16} />}
            title="Do Not Disturb"
            subtitle={settings.doNotDisturb ? 'On' : 'Off'}
            onClick={() => settings.update({ doNotDisturb: !settings.doNotDisturb })}
          />
        </Tile>
        <Tile>
          <Toggle
            active={dark}
            icon={dark ? <Moon size={16} /> : <Sun size={16} />}
            title="Dark Mode"
            subtitle={settings.appearance === 'auto' ? 'Automatic' : dark ? 'On' : 'Off'}
            onClick={() => settings.update({ appearance: dark ? 'light' : 'dark' })}
          />
        </Tile>
        <Tile>
          <Toggle
            active={settings.reduceMotion}
            icon={<Accessibility size={16} />}
            title="Reduce Motion"
            subtitle={settings.reduceMotion ? 'On' : 'Off'}
            onClick={() => settings.update({ reduceMotion: !settings.reduceMotion })}
          />
        </Tile>
        <Tile>
          <SaveSession />
        </Tile>
      </div>

      <NowPlaying />

      <Tile className={styles.sliderTile}>
        <div className={styles.sliderTitle}>Display</div>
        <Slider
          variant="pill"
          label="Brightness"
          icon={<SunDim size={14} />}
          min={0.3}
          value={settings.brightness}
          onChange={(brightness) => settings.update({ brightness })}
        />
      </Tile>

      <Tile className={styles.sliderTile}>
        <div className={styles.sliderTitle}>Sound</div>
        <Slider
          variant="pill"
          label="Volume"
          icon={volumeIcon}
          value={settings.muted ? 0 : settings.volume}
          onChange={(volume) => settings.update({ volume, muted: volume === 0 })}
          onCommit={() => playSound('volume')}
        />
      </Tile>
    </>
  );
}

/** Shown while Music has a song loaded. */
function NowPlaying() {
  const track = usePlayerStore((s) => currentTrack(s));
  const status = usePlayerStore((s) => s.status);
  if (!track) return null;
  const playing = status === 'playing' || status === 'loading';
  return (
    <Tile className={styles.nowPlaying}>
      <div className={styles.nowPlayingArt}>
        {track.artwork ? <img src={track.artwork} alt="" /> : <Music2 size={18} />}
      </div>
      <div className={styles.nowPlayingText}>
        <strong>{track.title}</strong>
        <span>{track.artist}</span>
      </div>
      <div className={styles.nowPlayingButtons}>
        <button type="button" aria-label="Previous" onClick={previous}>
          <SkipBack size={15} fill="currentColor" />
        </button>
        <button type="button" aria-label={playing ? 'Pause' : 'Play'} onClick={togglePlay}>
          {playing ? (
            <Pause size={18} fill="currentColor" />
          ) : (
            <Play size={18} fill="currentColor" />
          )}
        </button>
        <button type="button" aria-label="Next" onClick={next}>
          <SkipForward size={15} fill="currentColor" />
        </button>
      </div>
    </Tile>
  );
}

function SaveSession() {
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(() => lastSavedState()?.savedAt ?? null);
  const subtitle = saving
    ? 'Saving…'
    : savedAt
      ? `Saved ${new Date(savedAt).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
      : 'Not saved yet';
  return (
    <Toggle
      active={saving}
      icon={<HardDriveDownload size={16} />}
      title="Save Session"
      subtitle={subtitle}
      onClick={() => {
        setSaving(true);
        void saveMachine().then((info) => {
          setSaving(false);
          if (info) setSavedAt(info.savedAt);
        });
      }}
    />
  );
}

function Tile({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`${styles.tile} ${className ?? ''}`}>{children}</div>;
}

function Toggle({
  active,
  icon,
  title,
  subtitle,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  title: string;
  subtitle: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.toggle}
      onClick={onClick}
      aria-pressed={active}
      disabled={!onClick}
    >
      <span className={styles.toggleIcon} data-active={active || undefined}>
        {icon}
      </span>
      <span className={styles.toggleText}>
        <span className={styles.toggleTitle}>{title}</span>
        <span className={styles.toggleSubtitle}>{subtitle}</span>
      </span>
    </button>
  );
}
