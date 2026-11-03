import { X } from 'lucide-react';
import type { ReactNode } from 'react';

import type { Chapter } from '../../shared/film';

import type { PanelId } from './Controls';
import { ChaptersPanel, HelpPanel, SettingsPanel, type SettingsProps } from './Panels';
import styles from './Panels.module.css';

const TITLES: Record<PanelId, string> = {
  subtitles: 'Subtitles',
  settings: 'Settings',
  chapters: 'Chapters',
  help: 'Keyboard keys',
};

interface Props {
  panel: PanelId;
  subtitleMenu: ReactNode;
  settings: SettingsProps;
  chapters: Chapter[];
  time: number;
  onPickChapter: (start: number) => void;
  onClose: () => void;
}

/** Whichever panel is open, at the right of the picture. Its title and Close never scroll away. */
export function PlayerPanel({
  panel,
  subtitleMenu,
  settings,
  chapters,
  time,
  onPickChapter,
  onClose,
}: Props) {
  return (
    <aside className={styles.panel} aria-label="Player options">
      <header className={styles.panelHeader}>
        <h2>{TITLES[panel]}</h2>
        <button type="button" className={styles.panelClose} aria-label="Close" onClick={onClose}>
          <X size={15} />
        </button>
      </header>
      {/* Keyed, so that each panel starts at its top rather than where the last one was left. */}
      <div key={panel} className={styles.panelScroll}>
        {panel === 'subtitles' && subtitleMenu}
        {panel === 'settings' && <SettingsPanel {...settings} />}
        {panel === 'chapters' && (
          <ChaptersPanel chapters={chapters} time={time} onPick={onPickChapter} />
        )}
        {panel === 'help' && <HelpPanel />}
      </div>
    </aside>
  );
}
