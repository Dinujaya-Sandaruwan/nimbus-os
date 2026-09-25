import { useSettingsStore } from '@/stores/settings';

import styles from './BrightnessLayer.module.css';

/** Dims the whole screen according to the brightness setting. */
export function BrightnessLayer() {
  const brightness = useSettingsStore((s) => s.brightness);
  if (brightness >= 0.999) return null;
  return <div aria-hidden className={styles.layer} style={{ opacity: (1 - brightness) * 0.75 }} />;
}
