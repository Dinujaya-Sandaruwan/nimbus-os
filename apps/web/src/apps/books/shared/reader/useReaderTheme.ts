import { useIsDark } from '@/system/theme';

import { usePrefs } from '../prefs';
import { resolveTheme, type ReaderTheme } from '../themes';

export function useReaderTheme(): ReaderTheme {
  const pref = usePrefs((state) => state.theme);
  const dark = useIsDark();
  return resolveTheme(pref, dark);
}
