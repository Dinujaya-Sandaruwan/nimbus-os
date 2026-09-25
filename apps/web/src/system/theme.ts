import { useEffect, useSyncExternalStore } from 'react';

import { ACCENTS, useSettingsStore } from '@/stores/settings';

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)');

function subscribeToSystemTheme(onChange: () => void) {
  const query = darkQuery();
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** Whether the operating system of the host prefers a dark appearance. */
export function useSystemPrefersDark(): boolean {
  return useSyncExternalStore(
    subscribeToSystemTheme,
    () => darkQuery().matches,
    () => false,
  );
}

/** Whether the desktop is currently shown in dark mode. */
export function useIsDark(): boolean {
  const appearance = useSettingsStore((s) => s.appearance);
  const systemDark = useSystemPrefersDark();
  return appearance === 'dark' || (appearance === 'auto' && systemDark);
}

/**
 * Applies appearance, accent colour and accessibility preferences to the
 * document root, where the CSS design tokens pick them up.
 */
export function useThemeController(): void {
  const dark = useIsDark();
  const accent = useSettingsStore((s) => s.accent);
  const reduceTransparency = useSettingsStore((s) => s.reduceTransparency);
  const reduceMotion = useSettingsStore((s) => s.reduceMotion);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [dark]);

  useEffect(() => {
    const style = document.documentElement.style;
    const hue = ACCENTS[accent];
    if (hue < 0) {
      style.setProperty('--accent-h', '220');
      style.setProperty('--accent-s', '8%');
      style.setProperty('--accent-l', dark ? '62%' : '46%');
    } else {
      style.setProperty('--accent-h', String(hue));
      style.setProperty('--accent-s', accent === 'yellow' ? '96%' : '88%');
      style.setProperty('--accent-l', accent === 'yellow' ? '50%' : dark ? '62%' : '55%');
    }
  }, [accent, dark]);

  useEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute('data-reduce-transparency', reduceTransparency);
    root.toggleAttribute('data-reduce-motion', reduceMotion);
  }, [reduceTransparency, reduceMotion]);
}
