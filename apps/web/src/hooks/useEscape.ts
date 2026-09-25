import { useEffect } from 'react';

import { useLatest } from './useLatest';

/**
 * Calls `onEscape` when Escape is pressed anywhere, before other handlers
 * see the key. Used by transient overlays such as previews and dialogs.
 */
export function useEscape(onEscape: () => void, enabled = true): void {
  const latest = useLatest(onEscape);

  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      latest.current();
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
    };
  }, [enabled, latest]);
}
