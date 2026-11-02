/**
 * The theme on the document root, for canvases that read their colours from
 * CSS and so must repaint when it changes. It watches the attribute rather
 * than the setting because children's effects run before the desktop's own
 * effect writes it, when CSS would still give the old colours.
 */
import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => {
    observer.disconnect();
  };
}

const read = () => document.documentElement.dataset.theme;

export function useDocumentTheme(): string | undefined {
  return useSyncExternalStore(subscribe, read);
}
