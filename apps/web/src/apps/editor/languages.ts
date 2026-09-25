/** Picks a Monaco language for a file from its name. */

export interface LanguageInfo {
  id: string;
  extensions?: string[];
  filenames?: string[];
  aliases?: string[];
}

const SPECIAL_NAMES: Record<string, string> = {
  dockerfile: 'dockerfile',
  makefile: 'plaintext',
  '.bashrc': 'shell',
  '.profile': 'shell',
  '.ashrc': 'shell',
  apkbuild: 'shell',
};

export function languageForFile(name: string, languages: LanguageInfo[]): string {
  const lower = name.toLowerCase();
  const special = SPECIAL_NAMES[lower];
  if (special) return special;
  for (const language of languages) {
    if (language.filenames?.some((f) => f.toLowerCase() === lower)) return language.id;
  }
  const dot = lower.lastIndexOf('.');
  if (dot > 0) {
    const extension = lower.slice(dot);
    for (const language of languages) {
      if (language.extensions?.includes(extension)) return language.id;
    }
  }
  return 'plaintext';
}

export function languageName(id: string, languages: LanguageInfo[]): string {
  if (id === 'plaintext') return 'Plain Text';
  return languages.find((l) => l.id === id)?.aliases?.[0] ?? id;
}
