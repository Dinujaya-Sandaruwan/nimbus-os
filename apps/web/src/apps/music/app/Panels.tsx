/** The side panels with their tabs: Up Next, Lyrics when the song has them, and Sound. */
import { X } from 'lucide-react';

import { QueuePanel } from '../features/queue/QueuePanel';
import { LyricsPanel } from '../features/lyrics/LyricsPanel';
import type { Lyrics } from '../features/lyrics/lrc';
import { SoundPanel } from '../features/sound/SoundPanel';
import { setPanel, useNavStore, type Panel } from '../shared/nav';

import styles from './Panels.module.css';

export function Panels({ lyrics, closable }: { lyrics: Lyrics | null; closable?: boolean }) {
  const panel = useNavStore((s) => s.panel);
  // Asking for the lyrics of a song without any lands back on the queue.
  const active: Panel = !panel || (panel === 'lyrics' && !lyrics) ? 'queue' : panel;
  const tab = (id: Panel, label: string) => (
    <button type="button" role="tab" aria-selected={active === id} onClick={() => setPanel(id)}>
      {label}
    </button>
  );
  return (
    <div className={styles.panels}>
      <div className={styles.tabs} role="tablist">
        {tab('queue', 'Up Next')}
        {lyrics && tab('lyrics', 'Lyrics')}
        {tab('sound', 'Sound')}
        {closable && (
          <button
            type="button"
            className={styles.close}
            aria-label="Close panel"
            title="Close"
            onClick={() => setPanel(null)}
          >
            <X size={14} />
          </button>
        )}
      </div>
      <div className={styles.body} role="tabpanel">
        {active === 'queue' && <QueuePanel />}
        {active === 'lyrics' && lyrics && <LyricsPanel lyrics={lyrics} />}
        {active === 'sound' && <SoundPanel />}
      </div>
    </div>
  );
}
