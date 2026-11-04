import { Settings2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import {
  DEFAULT_GRAPH_SETTINGS,
  GRAPH_SETTING_CONTROLS,
  isDefaultGraphSettings,
  type GraphSettings as Settings,
} from './settings';
import styles from './GraphView.module.css';

interface GraphSettingsProps {
  settings: Settings;
  onChange: (settings: Settings) => void;
}

/** A gear beside the graph's other controls, and the sliders it opens. Changes show as they're made. */
export function GraphSettings({ settings, onChange }: GraphSettingsProps) {
  const [open, setOpen] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => {
      if (!holder.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  return (
    <div
      ref={holder}
      className={styles.settingsHolder}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return;
        event.stopPropagation();
        setOpen(false);
        button.current?.focus();
      }}
    >
      <button
        ref={button}
        type="button"
        className={styles.fit}
        aria-label="Graph settings"
        title="Graph settings"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((was) => !was)}
      >
        <Settings2 size={13} />
      </button>
      {open && (
        <div className={styles.settings} role="dialog" aria-label="Graph settings" data-over-graph>
          {GRAPH_SETTING_CONTROLS.map(({ key, label, hint, min, max, step, shown }) => (
            <label key={key} className={styles.setting}>
              <span className={styles.settingName}>{label}</span>
              <span className={styles.settingValue}>{shown(settings[key])}</span>
              <span className={styles.settingHint}>{hint}</span>
              <input
                className={styles.settingSlider}
                type="range"
                min={min}
                max={max}
                step={step}
                value={settings[key]}
                onChange={(event) => onChange({ ...settings, [key]: Number(event.target.value) })}
              />
            </label>
          ))}
          <button
            type="button"
            className={styles.settingsReset}
            disabled={isDefaultGraphSettings(settings)}
            onClick={() => onChange(DEFAULT_GRAPH_SETTINGS)}
          >
            Back to usual
          </button>
        </div>
      )}
    </div>
  );
}
