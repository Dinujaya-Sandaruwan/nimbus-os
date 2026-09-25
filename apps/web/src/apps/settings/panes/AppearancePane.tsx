import { Check } from 'lucide-react';

import { ACCENTS, useSettingsStore, type Accent, type Appearance } from '@/stores/settings';

import { Group, Row, Switch } from '../controls';
import styles from '../Settings.module.css';

const APPEARANCES: { value: Appearance; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'auto', label: 'Auto' },
];

function accentColor(accent: Accent): string {
  const hue = ACCENTS[accent];
  return hue < 0
    ? 'hsl(220 8% 52%)'
    : `hsl(${hue} ${accent === 'yellow' ? 96 : 88}% ${accent === 'yellow' ? 50 : 55}%)`;
}

export function AppearancePane() {
  const settings = useSettingsStore();
  return (
    <>
      <Group title="Appearance">
        <div className={styles.appearanceTiles} role="radiogroup" aria-label="Appearance">
          {APPEARANCES.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={settings.appearance === option.value}
              className={styles.appearanceTile}
              onClick={() => settings.update({ appearance: option.value })}
            >
              <span className={styles.appearancePreview} data-look={option.value}>
                <span />
                <span />
              </span>
              {option.label}
            </button>
          ))}
        </div>
      </Group>
      <Group>
        <Row label="Accent colour" description="Used for buttons, selections and highlights.">
          <div className={styles.swatches} role="radiogroup" aria-label="Accent colour">
            {(Object.keys(ACCENTS) as Accent[]).map((accent) => (
              <button
                key={accent}
                type="button"
                role="radio"
                aria-checked={settings.accent === accent}
                aria-label={accent.charAt(0).toUpperCase() + accent.slice(1)}
                title={accent}
                className={styles.swatch}
                style={{ background: accentColor(accent) }}
                onClick={() => settings.update({ accent })}
              >
                {settings.accent === accent && <Check size={12} strokeWidth={3} />}
              </button>
            ))}
          </div>
        </Row>
      </Group>
      <Group title="Accessibility">
        <Row label="Reduce transparency" description="Solid backgrounds instead of frosted glass.">
          <Switch
            label="Reduce transparency"
            checked={settings.reduceTransparency}
            onChange={(reduceTransparency) => settings.update({ reduceTransparency })}
          />
        </Row>
        <Row label="Reduce motion" description="Fewer and gentler animations.">
          <Switch
            label="Reduce motion"
            checked={settings.reduceMotion}
            onChange={(reduceMotion) => settings.update({ reduceMotion })}
          />
        </Row>
      </Group>
    </>
  );
}
