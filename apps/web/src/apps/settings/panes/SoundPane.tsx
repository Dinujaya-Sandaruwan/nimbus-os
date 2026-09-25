import { Volume2 } from 'lucide-react';

import { Slider } from '@/components/controls/Slider';
import { useSettingsStore } from '@/stores/settings';
import { ALERT_SOUNDS, playSound } from '@/system/sounds';

import { Group, Row, Switch } from '../controls';
import styles from '../Settings.module.css';

export function SoundPane() {
  const settings = useSettingsStore();
  return (
    <>
      <Group title="Output">
        <Row label="Volume">
          <Slider
            label="Output volume"
            value={settings.muted ? 0 : settings.volume}
            onChange={(volume) => settings.update({ volume, muted: volume === 0 })}
            onCommit={() => playSound('volume', { preview: true })}
          />
        </Row>
        <Row label="Mute">
          <Switch
            label="Mute"
            checked={settings.muted}
            onChange={(muted) => settings.update({ muted })}
          />
        </Row>
      </Group>
      <Group title="Alert Sound" footer="Played for notifications. Click a sound to hear it.">
        <div role="radiogroup" aria-label="Alert sound">
          {ALERT_SOUNDS.map((sound) => (
            <button
              key={sound.id}
              type="button"
              role="radio"
              aria-checked={settings.alertSound === sound.id}
              className={styles.choiceRow}
              onClick={() => {
                settings.update({ alertSound: sound.id });
                playSound(sound.id);
              }}
            >
              <Volume2 size={14} />
              {sound.label}
            </button>
          ))}
        </div>
      </Group>
      <Group>
        <Row
          label="Play sound effects"
          description="Emptying the Trash, changing the volume and similar actions."
        >
          <Switch
            label="Play sound effects"
            checked={settings.soundEffects}
            onChange={(soundEffects) => settings.update({ soundEffects })}
          />
        </Row>
      </Group>
    </>
  );
}
