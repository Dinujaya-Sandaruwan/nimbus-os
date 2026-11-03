/** The floating controls while a book is being read aloud. */
import { Pause, Play, Square } from 'lucide-react';
import { useEffect, useState } from 'react';

import styles from '../../shared/panels.module.css';
import { usePrefs } from '../../shared/prefs';
import { IconButton } from '../../shared/ui';

import type { useReadAloud } from './useReadAloud';

const RATES = [0.8, 1, 1.2, 1.5, 1.8, 2];

export function ReadAloudPlayer({ aloud }: { aloud: ReturnType<typeof useReadAloud> }) {
  const rate = usePrefs((state) => state.speechRate);
  const voice = usePrefs((state) => state.speechVoice);
  const set = usePrefs((state) => state.set);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const load = () => {
      setVoices(speechSynthesis.getVoices());
    };
    load();
    speechSynthesis.addEventListener('voiceschanged', load);
    return () => {
      speechSynthesis.removeEventListener('voiceschanged', load);
    };
  }, []);
  return (
    <div className={styles.player} role="group" aria-label="Read aloud">
      <IconButton label={aloud.paused ? 'Resume' : 'Pause'} onClick={aloud.togglePause}>
        {aloud.paused ? <Play size={14} /> : <Pause size={14} />}
      </IconButton>
      <IconButton label="Stop reading" onClick={aloud.stop}>
        <Square size={13} />
      </IconButton>
      <select
        aria-label="Speed"
        value={rate}
        onChange={(event) => {
          set({ speechRate: Number(event.target.value) });
          aloud.restart();
        }}
      >
        {RATES.map((value) => (
          <option key={value} value={value}>
            {value}x
          </option>
        ))}
      </select>
      {voices.length > 0 && (
        <select
          aria-label="Voice"
          value={voice ?? ''}
          onChange={(event) => {
            set({ speechVoice: event.target.value || null });
            aloud.restart();
          }}
        >
          <option value="">Default voice</option>
          {voices.map((item) => (
            <option key={item.voiceURI} value={item.voiceURI}>
              {item.name}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
