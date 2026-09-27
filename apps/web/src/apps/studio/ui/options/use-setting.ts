/**
 * One group of tool settings from the store, and a setter that patches it.
 */
import { useStudio } from '../../state/store';
import type { Settings } from '../../state/tools';

export function useSetting<K extends keyof Settings>(key: K) {
  const value = useStudio((s) => s.settings[key]);
  const setSettings = useStudio((s) => s.setSettings);
  return [value, (patch: Partial<Settings[K]>) => setSettings(key, patch)] as const;
}
