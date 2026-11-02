import { useMemo } from 'react';

import { styleSheet, themeCss } from '../model/css';
import type { Styles, Theme } from '../model/types';

interface Props {
  scope: string;
  styles: Styles;
  theme: Theme;
}

/**
 * The document's styles and theme as a stylesheet scoped to `.scope`.
 * Rebuilt only when the styles or theme change, not on every keystroke.
 */
export function DocumentStyles({ scope, styles, theme }: Props) {
  const css = useMemo(
    () => `${themeCss(theme, `.${scope}`)}\n${styleSheet(styles, `.${scope}`)}`,
    [scope, styles, theme],
  );
  return <style>{css}</style>;
}
