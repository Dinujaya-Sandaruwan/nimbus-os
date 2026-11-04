import { useSyncExternalStore } from 'react';

function subscribe(changed: () => void) {
  const watcher = new MutationObserver(changed);
  watcher.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  return () => watcher.disconnect();
}

const isDark = () => document.documentElement.dataset.theme === 'dark';

/** Whether the desktop is dark just now, for what has to be drawn in its colours. */
export function useDarkTheme(): boolean {
  return useSyncExternalStore(subscribe, isDark);
}
