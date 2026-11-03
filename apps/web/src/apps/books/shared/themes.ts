/** The reading themes, which colour both the page and the chrome around it. */
export type ThemePref = 'light' | 'sepia' | 'dark' | 'black' | 'system';
export type ThemeName = Exclude<ThemePref, 'system'>;

export interface ReaderTheme {
  name: ThemeName;
  label: string;
  dark: boolean;
  /** The page. */
  background: string;
  /** Body text. */
  text: string;
  /** Links within the book. */
  link: string;
  /** Selected text in the book. */
  selection: string;
  /** Translucent bar behind the chrome. */
  chrome: string;
  chromeBorder: string;
  /** Hover and secondary surfaces in the chrome. */
  panel: string;
  secondary: string;
  tertiary: string;
  separator: string;
  hover: string;
  active: string;
  /** How much highlight colours are drawn over the page. */
  highlightAlpha: number;
}

export const THEMES: Record<ThemeName, ReaderTheme> = {
  light: {
    name: 'light',
    label: 'Light',
    dark: false,
    background: '#fdfdfc',
    text: '#1f1f21',
    link: '#2a62c9',
    selection: 'rgba(66, 133, 244, 0.28)',
    chrome: 'rgba(253, 253, 252, 0.82)',
    chromeBorder: 'rgba(0, 0, 0, 0.08)',
    panel: '#f6f6f4',
    secondary: 'rgba(31, 31, 33, 0.66)',
    tertiary: 'rgba(31, 31, 33, 0.44)',
    separator: 'rgba(0, 0, 0, 0.09)',
    hover: 'rgba(0, 0, 0, 0.05)',
    active: 'rgba(0, 0, 0, 0.09)',
    highlightAlpha: 0.42,
  },
  sepia: {
    name: 'sepia',
    label: 'Sepia',
    dark: false,
    background: '#f6eedd',
    text: '#3b2f22',
    link: '#8f4d16',
    selection: 'rgba(160, 110, 40, 0.3)',
    chrome: 'rgba(246, 238, 221, 0.84)',
    chromeBorder: 'rgba(80, 55, 20, 0.12)',
    panel: '#efe5cf',
    secondary: 'rgba(59, 47, 34, 0.7)',
    tertiary: 'rgba(59, 47, 34, 0.48)',
    separator: 'rgba(80, 55, 20, 0.14)',
    hover: 'rgba(80, 55, 20, 0.07)',
    active: 'rgba(80, 55, 20, 0.13)',
    highlightAlpha: 0.42,
  },
  dark: {
    name: 'dark',
    label: 'Dark',
    dark: true,
    background: '#1e1e20',
    text: '#d7d6d2',
    link: '#8ab4f8',
    selection: 'rgba(138, 180, 248, 0.32)',
    chrome: 'rgba(30, 30, 32, 0.82)',
    chromeBorder: 'rgba(255, 255, 255, 0.08)',
    panel: '#262628',
    secondary: 'rgba(215, 214, 210, 0.68)',
    tertiary: 'rgba(215, 214, 210, 0.44)',
    separator: 'rgba(255, 255, 255, 0.09)',
    hover: 'rgba(255, 255, 255, 0.07)',
    active: 'rgba(255, 255, 255, 0.12)',
    highlightAlpha: 0.32,
  },
  black: {
    name: 'black',
    label: 'Black',
    dark: true,
    background: '#000000',
    text: '#c9c8c4',
    link: '#8ab4f8',
    selection: 'rgba(138, 180, 248, 0.36)',
    chrome: 'rgba(0, 0, 0, 0.8)',
    chromeBorder: 'rgba(255, 255, 255, 0.1)',
    panel: '#121213',
    secondary: 'rgba(201, 200, 196, 0.68)',
    tertiary: 'rgba(201, 200, 196, 0.42)',
    separator: 'rgba(255, 255, 255, 0.1)',
    hover: 'rgba(255, 255, 255, 0.08)',
    active: 'rgba(255, 255, 255, 0.14)',
    highlightAlpha: 0.3,
  },
};

export const THEME_CHOICES: { value: ThemePref; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'sepia', label: 'Sepia' },
  { value: 'dark', label: 'Dark' },
  { value: 'black', label: 'Black' },
  { value: 'system', label: 'Auto' },
];

export function resolveTheme(pref: ThemePref, systemDark: boolean): ReaderTheme {
  if (pref === 'system') return systemDark ? THEMES.dark : THEMES.light;
  return THEMES[pref];
}

export const HIGHLIGHT_HEX: Record<string, string> = {
  yellow: '#f6c90e',
  green: '#5fc75f',
  blue: '#56a8f5',
  pink: '#f27aa8',
  purple: '#a98af0',
};

/** The tokens the chrome draws with, overriding the desktop's within the reader. */
export function themeTokens(theme: ReaderTheme): Record<string, string> {
  return {
    '--reader-bg': theme.background,
    '--reader-text': theme.text,
    '--text-primary': theme.text,
    '--text-secondary': theme.secondary,
    '--text-tertiary': theme.tertiary,
    '--separator': theme.separator,
    '--hover': theme.hover,
    '--active': theme.active,
    '--surface': theme.background,
    '--surface-raised': theme.panel,
    '--surface-sunken': theme.panel,
    '--reader-chrome': theme.chrome,
    '--reader-chrome-border': theme.chromeBorder,
    '--reader-panel': theme.panel,
    'color-scheme': theme.dark ? 'dark' : 'light',
  };
}
