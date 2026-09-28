import { useEffect } from 'react';

import { usePreferences } from '../../shared/preferences';
import type { MontageStore } from '../../shared/store/store';
import { startAutosave } from './autosave';

/** Auto saves the window's project as the preferences say. */
export function useAutosave(store: MontageStore): void {
  const enabled = usePreferences((p) => p.autosave);
  const minutes = usePreferences((p) => p.autosaveMinutes);
  useEffect(() => (enabled ? startAutosave(store, minutes) : undefined), [store, enabled, minutes]);
}
